import { Card } from '../../../fixtures/cards';
import { threePlayerSeats } from '../../../support/helpers';

/**
 * Picking a Four's victim on the three-player board: the Four targets a player, so each opponent's
 * strip becomes a target and clicking one plays the Four at them. The page plays from p0, whose turn
 * it is first. Each opponent holds two cards, which a Four discards as soon as it resolves
 */
const seats = threePlayerSeats(0);

const fixture = {
  p0Hand: [ Card.FOUR_OF_SPADES, Card.SEVEN_OF_HEARTS, Card.ACE_OF_CLUBS ],
  p0Points: [],
  p0FaceCards: [],
  p1Hand: [ Card.THREE_OF_CLUBS, Card.FIVE_OF_CLUBS ],
  p1Points: [ Card.SEVEN_OF_CLUBS ],
  p1FaceCards: [],
  // A Queen doesn't protect a hand from a Four
  p2Hand: [ Card.THREE_OF_DIAMONDS, Card.FIVE_OF_DIAMONDS ],
  p2Points: [],
  p2FaceCards: [ Card.QUEEN_OF_SPADES ],
};

const cardSelector = (card) => `${card.rank}-${card.suit}`;
const strip = (pNum) => `[data-opponent-seat=${pNum}]`;

function selectOneOff(card) {
  cy.get(`[data-player-hand-card=${cardSelector(card)}]`).click();
  cy.get('[data-move-choice=oneOff]').click();
}

function assertPlayerTargets(pNums) {
  [ 1, 2 ].forEach((pNum) => {
    cy.get(strip(pNum)).should(pNums.includes(pNum) ? 'have.attr' : 'not.have.attr', 'data-valid-player-target');
  });
}

// p1 declines to counter, then p2, last in line, resolves
function opponentsResolve() {
  cy.window()
    .its('cuttle.gameStore.oneOff')
    .should('not.be.null');
  cy.recoverSessionOpponent(seats[1]);
  cy.declineCounterOpponent();
  cy.recoverSessionOpponent(seats[2]);
  cy.resolveOpponent();
}

function assertHandSizes(sizes) {
  cy.window()
    .its('cuttle.gameStore.players')
    .should((players) => {
      expect(players.map(({ hand }) => hand.length)).to.deep.eq(sizes);
    });
}

describe('Playing a Four on the three-player board', () => {
  beforeEach(() => {
    cy.setupThreePlayerGame(0);
    cy.loadGameFixture(0, fixture);
  });

  [ 1, 2 ].forEach((pNum) => {
    it(`Fours p${pNum} by clicking their strip`, () => {
      selectOneOff(Card.FOUR_OF_SPADES);
      assertPlayerTargets([ 1, 2 ]);
      cy.get('[data-cy=cancel-target]').should('be.visible');

      cy.get(strip(pNum)).click();
      cy.window()
        .its('cuttle.gameStore')
        .should((store) => {
          expect(store.oneOff.rank).to.eq(4);
          expect(store.oneOffTargetPNum).to.eq(pNum);
        });
      assertPlayerTargets([]);

      opponentsResolve();
      // The victim discards both their cards, and the other opponent keeps theirs
      const sizes = [ 2, 2, 2 ];
      sizes[pNum] = 0;
      assertHandSizes(sizes);
      cy.window()
        .its('cuttle.gameStore.turn')
        .should('eq', 1);
    });
  });

  it('Plays the Four at the player even when their card is clicked', () => {
    selectOneOff(Card.FOUR_OF_SPADES);
    cy.get(`${strip(1)} [data-opponent-point-card=${cardSelector(Card.SEVEN_OF_CLUBS)}]`).click();

    cy.window()
      .its('cuttle.gameStore')
      .should((store) => {
        expect(store.oneOffTargetPNum).to.eq(1);
        // The point card is still there: the Four did not scuttle it
        expect(store.players[1].points).to.have.length(1);
      });
  });

  it('Sends nothing when cancelled', () => {
    selectOneOff(Card.FOUR_OF_SPADES);
    cy.get('[data-cy=cancel-target]').click();

    assertPlayerTargets([]);
    cy.get(`[data-player-hand-card=${cardSelector(Card.FOUR_OF_SPADES)}]`).should('exist');
    // A strip is no longer a target, so clicking it does nothing
    cy.get(strip(1)).click();
    cy.window()
      .its('cuttle.gameStore')
      .should((store) => {
        expect(store.oneOff).to.eq(null);
        expect(store.turn).to.eq(0);
      });
  });

  it('Plays any other one-off without picking a player', () => {
    selectOneOff(Card.ACE_OF_CLUBS);
    assertPlayerTargets([]);
    cy.window()
      .its('cuttle.gameStore.oneOff.rank')
      .should('eq', 1);
  });

  it('Fours a player from a Seven', () => {
    cy.loadGameFixture(0, { ...fixture, topCard: Card.FOUR_OF_CLUBS, secondCard: Card.SIX_OF_DIAMONDS });
    selectOneOff(Card.SEVEN_OF_HEARTS);
    opponentsResolve();

    cy.get(`[data-top-card=${cardSelector(Card.FOUR_OF_CLUBS)}]`).click();
    cy.get('[data-move-choice=oneOff]').click();
    assertPlayerTargets([ 1, 2 ]);
    cy.get(strip(2)).click();

    cy.window()
      .its('cuttle.gameStore')
      .should((store) => {
        expect(store.oneOff.rank).to.eq(4);
        expect(store.oneOffTargetPNum).to.eq(2);
      });
    opponentsResolve();
    assertHandSizes([ 2, 2, 0 ]);
  });

  it('Picks a player from the keyboard', () => {
    selectOneOff(Card.FOUR_OF_SPADES);
    cy.get(strip(1)).focus()
      .type('{enter}');

    cy.window()
      .its('cuttle.gameStore.oneOffTargetPNum')
      .should('eq', 1);
  });

  // The scoring-help button sits inside each strip
  describe('The scoring-help button inside a strip', () => {
    const scoringHelp = (pNum) => `${strip(pNum)} button[aria-label^="Open scoring goal menu"]`;

    // Cypress can't press a button's Enter or Space the way a browser does, so this checks that the
    // strip leaves the key press alone and the browser is free to activate the button
    it('Keeps Enter and Space while picking a Four\'s victim, without playing the Four', () => {
      selectOneOff(Card.FOUR_OF_SPADES);
      [ 'Enter', ' ' ].forEach((key) => {
        cy.get(scoringHelp(1)).then(($button) => {
          const keydown = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
          $button[0].dispatchEvent(keydown);
          expect(keydown.defaultPrevented, `${key} keydown prevented`).to.eq(false);
        });
      });

      cy.window()
        .its('cuttle.gameStore.oneOff')
        .should('eq', null);
      assertPlayerTargets([ 1, 2 ]);
    });

    it('Opens on a click while picking a Four\'s victim, without playing the Four', () => {
      selectOneOff(Card.FOUR_OF_SPADES);
      cy.get(scoringHelp(1)).click();
      cy.get('.score-goal-explanation').should('be.visible');

      cy.window()
        .its('cuttle.gameStore.oneOff')
        .should('eq', null);
      assertPlayerTargets([ 1, 2 ]);
    });
  });
});

/**
 * A Four's victim holding three or more cards reveals three of them, and the Four's player then
 * picks two for them to discard. Only the victim is asked to reveal: the third player, whose turn it
 * isn't either, waits with the Four's player
 */
describe('A Four whose victim reveals from their hand', () => {
  const revealFixture = {
    ...fixture,
    p0Hand: [ Card.FOUR_OF_SPADES, Card.ACE_OF_CLUBS ],
    p1Hand: [ Card.THREE_OF_CLUBS, Card.FIVE_OF_CLUBS, Card.EIGHT_OF_HEARTS, Card.TEN_OF_SPADES ],
  };
  const revealed = [ Card.THREE_OF_CLUBS, Card.FIVE_OF_CLUBS, Card.EIGHT_OF_HEARTS ];

  // p0 Fours p1. Nobody holds a Two, so whoever the page plays passes on countering
  function p0FoursP1(pageSeat) {
    const seatsFor = threePlayerSeats(pageSeat);
    cy.setupThreePlayerGame(pageSeat);
    cy.loadGameFixture(pageSeat, revealFixture);
    cy.recoverSessionOpponent(seatsFor[0]);
    cy.playOneOffOpponent(Card.FOUR_OF_SPADES, null, 1);
    return seatsFor;
  }

  function assertVictimDiscarded() {
    cy.window()
      .its('cuttle.gameStore')
      .should((store) => {
        expect(store.players[1].hand).to.have.length(2);
        expect(store.players[2].hand).to.have.length(2);
        expect(store.oneOff).to.eq(null);
      });
  }

  it('Has the third player wait, naming the victim, rather than reveal', () => {
    const seatsFor = p0FoursP1(2);
    cy.recoverSessionOpponent(seatsFor[1]);
    cy.declineCounterOpponent();
    // The page, as p2, is last in line
    cy.get('[data-cy=cannot-counter-resolve]').should('contain', 'Resolve')
      .click();

    cy.get('#waiting-for-opponent-reveal-four-scrim')
      .should('be.visible')
      .and('contain', seatsFor[1].username);
    cy.get('#four-reveal-dialog').should('not.exist');

    cy.recoverSessionOpponent(seatsFor[1]);
    cy.revealFourOpponent(...revealed);
    cy.get('#waiting-for-opponent-reveal-four-scrim').should('not.exist');
    cy.get('#waiting-for-opponent-choose-four-discards-scrim').should('be.visible');
    cy.get('#four-choose-discard-dialog').should('not.exist');

    cy.recoverSessionOpponent(seatsFor[0]);
    cy.discardFourOpponent(Card.THREE_OF_CLUBS, Card.FIVE_OF_CLUBS);
    assertVictimDiscarded();
  });

  it('Asks the victim to reveal', () => {
    const seatsFor = p0FoursP1(1);
    // The page, as p1, is first in line
    cy.get('[data-cy=cannot-counter-resolve]').should('contain', 'Decline')
      .click();
    cy.recoverSessionOpponent(seatsFor[2]);
    cy.resolveOpponent();

    cy.get('#waiting-for-opponent-reveal-four-scrim').should('not.exist');
    cy.get('#four-reveal-dialog')
      .should('be.visible')
      .within(() => {
        revealed.forEach((card) => cy.get(`[data-four-reveal-card=${cardSelector(card)}]`).click());
        cy.get('[data-cy=submit-four-reveal-dialog]').click();
      });
    cy.get('#four-reveal-dialog').should('not.exist');

    cy.recoverSessionOpponent(seatsFor[0]);
    cy.discardFourOpponent(Card.THREE_OF_CLUBS, Card.FIVE_OF_CLUBS);
    assertVictimDiscarded();
  });

  it('Has the Four\'s player wait for the reveal, then choose the discards', () => {
    const seatsFor = threePlayerSeats(0);
    cy.setupThreePlayerGame(0);
    cy.loadGameFixture(0, revealFixture);
    selectOneOff(Card.FOUR_OF_SPADES);
    cy.get(strip(1)).click();
    cy.recoverSessionOpponent(seatsFor[1]);
    cy.declineCounterOpponent();
    cy.recoverSessionOpponent(seatsFor[2]);
    cy.resolveOpponent();

    cy.get('#waiting-for-opponent-reveal-four-scrim')
      .should('be.visible')
      .and('contain', seatsFor[1].username);
    cy.get('#four-reveal-dialog').should('not.exist');
    cy.recoverSessionOpponent(seatsFor[1]);
    cy.revealFourOpponent(...revealed);

    cy.get('#four-choose-discard-dialog')
      .should('be.visible')
      .within(() => {
        cy.get(`[data-four-discard-card=${cardSelector(Card.THREE_OF_CLUBS)}]`).click();
        cy.get(`[data-four-discard-card=${cardSelector(Card.FIVE_OF_CLUBS)}]`).click();
        cy.get('[data-cy=submit-four-discard-dialog]').click();
      });
    assertVictimDiscarded();
  });
});
