import { Card } from '../../../fixtures/cards';
import { threePlayerSeats } from '../../../support/helpers';

/**
 * Who owns each card in a stack. Every card but the top one has a tab in its owner's seat colour, so
 * the tab nearest the top names who gets the stack if its top stealer is removed, and the base's names
 * who gets it once every stealer is. The page plays from p0, so p1 is the next seat (cyan) and p2 the
 * previous one (violet)
 */
const seats = threePlayerSeats(0);

const YOUR_COLOR = 'rgb(225, 48, 108)';
const NEXT_COLOR = 'rgb(77, 208, 225)';
const PREV_COLOR = 'rgb(197, 163, 255)';

const cardSelector = (card) => `${card.rank}-${card.suit}`;
const pointSlot = (card) => `.point-slot[data-card-id="${card.id}"]`;

// A card with stealers on it, bottom to top. The top one belongs to the seat whose field it's in
const stack = (base, owner, attachments) => ({ ...base, owner, attachments });

const fixture = {
  p0Hand: [ Card.TWO_OF_CLUBS, Card.SIX_OF_DIAMONDS, Card.THREE_OF_CLUBS ],
  // p1's Seven, which p2 jacked before you did
  p0Points: [ stack(Card.SEVEN_OF_HEARTS, 1, [ { ...Card.JACK_OF_CLUBS, owner: 2 }, Card.JACK_OF_SPADES ]) ],
  p0FaceCards: [],
  p1Hand: [ Card.ACE_OF_HEARTS ],
  // Your Five, which p2 jacked before p1 did
  p1Points: [ stack(Card.FIVE_OF_HEARTS, 0, [ { ...Card.JACK_OF_HEARTS, owner: 2 }, Card.JACK_OF_DIAMONDS ]) ],
  // p2's King
  p1FaceCards: [ stack(Card.KING_OF_SPADES, 2, [ Card.BLACK_JOKER ]) ],
  p2Hand: [ Card.ACE_OF_DIAMONDS ],
  p2Points: [ Card.FOUR_OF_SPADES ],
  p2FaceCards: [],
};

function assertOwner(cardEl, pNum, color, label) {
  cy.get(`${cardEl} [data-owner]`)
    .should('have.length', 1)
    .and('have.attr', 'data-owner', `${pNum}`)
    .and('have.attr', 'aria-label', label)
    .and('have.css', 'background-color', color);
}

function assertNoOwner(cardEl) {
  cy.get(cardEl).should('exist')
    .find('[data-owner]')
    .should('not.exist');
}

describe('Owners of stacked cards on the three-player board', () => {
  beforeEach(() => {
    cy.setupThreePlayerGame(0);
    cy.loadGameFixture(0, fixture);
  });

  it('Names the owner of every stacked card but the top one, and of no unstacked card', () => {
    assertOwner(`[data-player-point-card=${cardSelector(Card.SEVEN_OF_HEARTS)}]`, 1, NEXT_COLOR, 'Player1 owns this card');
    assertOwner(`[data-player-face-card=${cardSelector(Card.JACK_OF_CLUBS)}]`, 2, PREV_COLOR, 'Player2 owns this card');
    assertNoOwner(`[data-player-face-card=${cardSelector(Card.JACK_OF_SPADES)}]`);

    assertOwner(`[data-opponent-point-card=${cardSelector(Card.FIVE_OF_HEARTS)}]`, 0, YOUR_COLOR, 'You own this card');
    assertOwner(`[data-opponent-face-card=${cardSelector(Card.JACK_OF_HEARTS)}]`, 2, PREV_COLOR, 'Player2 owns this card');
    assertNoOwner(`[data-opponent-face-card=${cardSelector(Card.JACK_OF_DIAMONDS)}]`);

    assertOwner(`[data-opponent-face-card=${cardSelector(Card.KING_OF_SPADES)}]`, 2, PREV_COLOR, 'Player2 owns this card');
    assertNoOwner(`[data-opponent-face-card=${cardSelector(Card.BLACK_JOKER)}]`);

    assertNoOwner(`[data-opponent-point-card=${cardSelector(Card.FOUR_OF_SPADES)}]`);
  });

  it('Sends a stack to the owner named nearest its top when a Two scraps its top stealer', () => {
    cy.get(`[data-player-hand-card=${cardSelector(Card.TWO_OF_CLUBS)}]`).click();
    cy.get('[data-move-choice=targetedOneOff]').click();

    // The tab shows over the target's green, and a click on it still picks the stack
    cy.get(`[data-opponent-face-card=${cardSelector(Card.JACK_OF_DIAMONDS)}] .target-overlay`).should('exist');
    cy.get(`[data-opponent-face-card=${cardSelector(Card.JACK_OF_HEARTS)}] [data-owner=2]`).click();

    cy.window()
      .its('cuttle.gameStore.oneOff')
      .should('not.be.null');
    cy.recoverSessionOpponent(seats[1]);
    cy.declineCounterOpponent();
    cy.recoverSessionOpponent(seats[2]);
    cy.resolveOpponent();

    // p2's Jack is now on top, so only your Five still needs its owner named
    cy.get(`[data-opponent-seat=2] ${pointSlot(Card.FIVE_OF_HEARTS)} [data-owner]`)
      .should('have.length', 1)
      .and('have.attr', 'data-owner', '0');
  });

  describe('The stack menu', () => {
    const menu = '[data-cy=stack-menu]';

    // rows: [ card, ownership, owner ] from the top of the stack down
    function assertMenu(rows) {
      cy.get(menu).should('be.visible')
        .find('[data-stack-row]')
        .should('have.length', rows.length)
        .each(($row, index) => {
          const [ card, ownership, owner ] = rows[index];
          expect($row.attr('data-stack-row')).to.eq(card.id);
          expect($row.attr('data-stack-ownership')).to.eq(ownership);
          expect($row.find('.row-owner').text()).to.eq(owner);
        });
    }

    it('Lists who gets an opponent\'s stack, in order, and closes on a click elsewhere', () => {
      cy.get(`[data-opponent-face-card=${cardSelector(Card.JACK_OF_DIAMONDS)}]`).click();
      assertMenu([
        [ Card.JACK_OF_DIAMONDS, 'now', 'Player1' ],
        [ Card.JACK_OF_HEARTS, 'next', 'Player2' ],
        [ Card.FIVE_OF_HEARTS, 'allScrapped', 'You' ],
      ]);
      cy.get('#scrap').click({ force: true });
      cy.get(menu).should('not.exist');
    });

    it('Opens from a tab, and closes on a second click on the stack', () => {
      const base = `[data-player-point-card=${cardSelector(Card.SEVEN_OF_HEARTS)}]`;
      cy.get(`${base} [data-owner]`).click();
      assertMenu([
        [ Card.JACK_OF_SPADES, 'now', 'You' ],
        [ Card.JACK_OF_CLUBS, 'next', 'Player2' ],
        [ Card.SEVEN_OF_HEARTS, 'allScrapped', 'Player1' ],
      ]);
      cy.get(`${base} [data-owner]`).click();
      cy.get(menu).should('not.exist');
    });

    it('Opens from the keyboard, and gives focus back when it closes', () => {
      // Forced, so the key goes to the stack itself, as a real one would, and not the card at its centre
      cy.get(pointSlot(Card.SEVEN_OF_HEARTS)).focus()
        .trigger('keydown', { key: 'Enter', force: true });
      cy.get(`${menu} ol`).should('have.focus');
      cy.focused().trigger('keydown', { key: 'Escape', force: true });
      cy.get(menu).should('not.exist');
      cy.get(pointSlot(Card.SEVEN_OF_HEARTS)).should('have.focus');
    });

    it('Stays shut for a card nobody has stolen, and while a card is selected', () => {
      cy.get(`[data-opponent-point-card=${cardSelector(Card.FOUR_OF_SPADES)}]`).click();
      cy.get(menu).should('not.exist');
      cy.get(pointSlot(Card.FOUR_OF_SPADES)).should('not.have.attr', 'role');

      cy.get(pointSlot(Card.SEVEN_OF_HEARTS)).should('have.attr', 'role', 'button');
      cy.get(`[data-player-hand-card=${cardSelector(Card.TWO_OF_CLUBS)}]`).click();
      cy.get('[data-move-choice=targetedOneOff]').click();
      cy.get(pointSlot(Card.SEVEN_OF_HEARTS)).should('not.have.attr', 'role');
      cy.get(`[data-player-point-card=${cardSelector(Card.SEVEN_OF_HEARTS)}]`).click();
      cy.get(menu).should('not.exist');
    });
  });

  [
    [ 'desktop', 1440, 900 ],
    [ 'phone', 390, 844 ],
    [ 'small phone', 375, 667 ],
  ].forEach(([ name, width, height ]) => {
    it(`Keeps the tabs of a tall stack apart on a ${name} screen`, () => {
      cy.viewport(width, height);
      cy.loadGameFixture(0, {
        ...fixture,
        p1Points: [
          stack(Card.FIVE_OF_HEARTS, 0, [
            { ...Card.JACK_OF_HEARTS, owner: 2 },
            { ...Card.JACK_OF_DIAMONDS, owner: 0 },
            { ...Card.RED_JOKER, owner: 2 },
            Card.BLACK_JOKER,
          ]),
        ],
        p1FaceCards: [],
      });

      cy.get(`${pointSlot(Card.FIVE_OF_HEARTS)} [data-owner]`).should(($tabs) => {
        expect($tabs).to.have.length(4);
        // The base's tab first, then each buried stealer's, from the top of the card down
        const [ base, ...stealers ] = [ ...$tabs ].map((tab) => tab.getBoundingClientRect());
        stealers.forEach((tab, index) => {
          const below = stealers[index + 1] ?? base;
          expect(tab.bottom, `tab ${index} bottom`).to.be.at.most(below.top + 0.5);
        });
      });
    });
  });
});
