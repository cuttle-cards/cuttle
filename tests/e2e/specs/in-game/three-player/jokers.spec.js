import { Card } from '../../../fixtures/cards';
import { assertGameState, threePlayerSeats } from '../../../support/helpers';

// The page plays from p0, whose turn it is first
const seats = threePlayerSeats(0);

const fixture = {
  p0Hand: [ Card.RED_JOKER, Card.TWO_OF_CLUBS, Card.SEVEN_OF_HEARTS, Card.ACE_OF_CLUBS ],
  p0Points: [],
  p0FaceCards: [],
  p1Hand: [ Card.ACE_OF_HEARTS, Card.THREE_OF_CLUBS ],
  p1Points: [ Card.SEVEN_OF_CLUBS ],
  p1FaceCards: [ Card.KING_OF_HEARTS ],
  p2Hand: [ Card.ACE_OF_DIAMONDS, Card.THREE_OF_DIAMONDS ],
  p2Points: [ Card.FIVE_OF_SPADES ],
  p2FaceCards: [ Card.KING_OF_SPADES ],
};

/**
 * A card on the field with stealers stacked on it, bottom to top. At three players a stacked base
 * must name its owner; the top stealer's owner defaults to the seat whose column holds the stack
 */
const stack = (base, owner, stealers) => ({ ...base, owner, attachments: stealers });

const cardSelector = (card) => `${card.rank}-${card.suit}`;
const without = (cards, card) => cards.filter(({ id }) => id !== card.id);

function selectMove(card, move) {
  cy.get(`[data-player-hand-card=${cardSelector(card)}]`).click();
  cy.get(`[data-move-choice=${move}]`).click();
}

function targetFaceCard(pNum, card) {
  cy.get(`[data-opponent-seat=${pNum}] [data-opponent-face-card=${cardSelector(card)}]`).click();
}

function assertTargetable(pNum, selector, card, targetable) {
  cy.get(`[data-opponent-seat=${pNum}] [${selector}=${cardSelector(card)}]`)
    .find('.target-overlay')
    .should(targetable ? 'exist' : 'not.exist');
}

function assertTurn(turn) {
  cy.window()
    .its('cuttle.gameStore.turn')
    .should('eq', turn);
}

// Both opponents let the page's one-off resolve: p1 declines to counter, then p2, last in line, resolves
function opponentsResolve() {
  cy.window()
    .its('cuttle.gameStore.oneOff')
    .should('not.be.null');
  cy.recoverSessionOpponent(seats[1]);
  cy.declineCounterOpponent();
  cy.recoverSessionOpponent(seats[2]);
  cy.resolveOpponent();
}

describe('Jokers on the three-player board', () => {
  beforeEach(() => {
    cy.setupThreePlayerGame(0);
  });

  it('Shows each joker\'s own art', () => {
    cy.loadGameFixture(0, {
      ...fixture,
      p1FaceCards: [ stack(Card.KING_OF_HEARTS, 2, [ Card.BLACK_JOKER ]) ],
      p2FaceCards: [],
    });

    cy.get(`[data-player-hand-card=${cardSelector(Card.RED_JOKER)}] img`)
      .should('have.attr', 'src', '/img/cards/joker-red.png')
      .and('have.attr', 'alt', 'Red Joker');
    cy.get(`[data-opponent-seat=1] .royal-slot [data-opponent-face-card=${cardSelector(Card.BLACK_JOKER)}] img`)
      .should('have.attr', 'src', '/img/cards/joker-black.png');
  });

  it('Steals an opponent\'s King, which moves to your Royals with the joker on it', () => {
    cy.loadGameFixture(0, fixture);
    selectMove(Card.RED_JOKER, 'joker');

    // Both Kings can be stolen; a point card can't be jokered
    assertTargetable(1, 'data-opponent-face-card', Card.KING_OF_HEARTS, true);
    assertTargetable(2, 'data-opponent-face-card', Card.KING_OF_SPADES, true);
    assertTargetable(1, 'data-opponent-point-card', Card.SEVEN_OF_CLUBS, false);
    cy.get('#player-panel').should('contain', 'Joker');

    targetFaceCard(1, Card.KING_OF_HEARTS);
    assertTurn(1);

    assertGameState(0, {
      ...fixture,
      p0Hand: without(fixture.p0Hand, Card.RED_JOKER),
      p0FaceCards: [ stack(Card.KING_OF_HEARTS, 1, [ Card.RED_JOKER ]) ],
      p1FaceCards: [],
    });
  });

  it('Jokers the jack that stole your points, winning them back', () => {
    // p1 jacked p0's Six of Hearts. p1's 6 points stay short of their goal of 10, with one King
    const stolenSix = stack(Card.SIX_OF_HEARTS, 0, [ Card.JACK_OF_CLUBS ]);
    const jackedFixture = { ...fixture, p1Points: [ stolenSix ] };
    cy.loadGameFixture(0, jackedFixture);
    selectMove(Card.RED_JOKER, 'joker');

    assertTargetable(1, 'data-opponent-face-card', Card.JACK_OF_CLUBS, true);
    targetFaceCard(1, Card.JACK_OF_CLUBS);
    assertTurn(1);

    assertGameState(0, {
      ...jackedFixture,
      p0Hand: without(fixture.p0Hand, Card.RED_JOKER),
      p0Points: [ stack(Card.SIX_OF_HEARTS, 0, [ Card.JACK_OF_CLUBS, Card.RED_JOKER ]) ],
      p1Points: [],
    });
  });

  describe('Queens', () => {
    it('Leaves only a lone Queen open to a joker on her board, and the other board as it is', () => {
      cy.loadGameFixture(0, { ...fixture, p2FaceCards: [ Card.QUEEN_OF_SPADES, Card.KING_OF_SPADES ] });
      selectMove(Card.RED_JOKER, 'joker');

      assertTargetable(2, 'data-opponent-face-card', Card.QUEEN_OF_SPADES, true);
      assertTargetable(2, 'data-opponent-face-card', Card.KING_OF_SPADES, false);
      assertTargetable(1, 'data-opponent-face-card', Card.KING_OF_HEARTS, true);
    });

    it('Disables the joker when every Royal is behind two Queens', () => {
      cy.loadGameFixture(0, {
        ...fixture,
        p1FaceCards: [ Card.QUEEN_OF_HEARTS, Card.QUEEN_OF_DIAMONDS, Card.KING_OF_HEARTS ],
        p2FaceCards: [],
      });
      cy.get(`[data-player-hand-card=${cardSelector(Card.RED_JOKER)}]`).click();

      cy.get('[data-move-choice=joker]')
        .should('have.class', 'v-card--disabled')
        .and('contain', 'No opponent has a Royal you can steal');
    });
  });

  it('Lets a Two scrap the joker on a stolen King, which goes home', () => {
    // p1 jokered p2's King, so p1 has one King and p2 none
    const jokeredFixture = {
      ...fixture,
      p1FaceCards: [ stack(Card.KING_OF_SPADES, 2, [ Card.BLACK_JOKER ]) ],
      p2FaceCards: [],
    };
    cy.loadGameFixture(0, jokeredFixture);
    selectMove(Card.TWO_OF_CLUBS, 'targetedOneOff');

    assertTargetable(1, 'data-opponent-face-card', Card.BLACK_JOKER, true);
    targetFaceCard(1, Card.BLACK_JOKER);
    opponentsResolve();
    assertTurn(1);

    assertGameState(0, {
      ...jokeredFixture,
      p0Hand: without(fixture.p0Hand, Card.TWO_OF_CLUBS),
      p1FaceCards: [],
      p2FaceCards: [ Card.KING_OF_SPADES ],
      scrap: [ Card.TWO_OF_CLUBS, Card.BLACK_JOKER ],
    });
  });

  describe('From a Seven', () => {
    const sevenFixture = { ...fixture, p0Hand: without(fixture.p0Hand, Card.RED_JOKER) };

    it('Plays a revealed joker on a King', () => {
      cy.loadGameFixture(0, { ...sevenFixture, topCard: Card.RED_JOKER, secondCard: Card.SIX_OF_DIAMONDS });
      selectMove(Card.SEVEN_OF_HEARTS, 'oneOff');
      opponentsResolve();

      cy.get(`[data-top-card=${cardSelector(Card.RED_JOKER)}]`).click();
      cy.get('[data-move-choice=joker]').click();
      targetFaceCard(2, Card.KING_OF_SPADES);
      assertTurn(1);

      assertGameState(0, {
        ...sevenFixture,
        p0Hand: without(sevenFixture.p0Hand, Card.SEVEN_OF_HEARTS),
        p0FaceCards: [ stack(Card.KING_OF_SPADES, 2, [ Card.RED_JOKER ]) ],
        p2FaceCards: [],
        scrap: [ Card.SEVEN_OF_HEARTS ],
      });
    });

    it('Has you scrap a jack or joker when neither revealed card can steal anything', () => {
      // No Royals to joker, and the only points sit behind two Queens
      const blockedFixture = {
        ...sevenFixture,
        p1Points: [ Card.SEVEN_OF_CLUBS ],
        p1FaceCards: [ Card.QUEEN_OF_HEARTS, Card.QUEEN_OF_DIAMONDS ],
        p2Points: [],
        p2FaceCards: [],
      };
      cy.loadGameFixture(0, { ...blockedFixture, topCard: Card.JACK_OF_CLUBS, secondCard: Card.BLACK_JOKER });
      selectMove(Card.SEVEN_OF_HEARTS, 'oneOff');
      opponentsResolve();

      cy.get('#seven-double-jacks-dialog')
        .should('be.visible')
        .and('contain', 'Select a Jack or Joker to scrap')
        .find(`[data-seven-double-jacks-dialog-card=${cardSelector(Card.BLACK_JOKER)}]`)
        .click();
      cy.get('[data-cy=seven-double-jacks-resolve]').click();
      assertTurn(1);

      assertGameState(0, {
        ...blockedFixture,
        p0Hand: without(sevenFixture.p0Hand, Card.SEVEN_OF_HEARTS),
        scrap: [ Card.SEVEN_OF_HEARTS, Card.BLACK_JOKER ],
      });
    });
  });
});
