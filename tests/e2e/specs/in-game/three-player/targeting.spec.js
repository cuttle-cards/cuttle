import { Card } from '../../../fixtures/cards';
import { assertGameState, threePlayerSeats } from '../../../support/helpers';

// The page plays from p0, whose turn it is first
const seats = threePlayerSeats(0);

const fixture = {
  p0Hand: [ Card.JACK_OF_DIAMONDS, Card.NINE_OF_HEARTS, Card.TWO_OF_CLUBS, Card.FOUR_OF_SPADES, Card.ACE_OF_CLUBS ],
  p0Points: [],
  p0FaceCards: [],
  p1Hand: [ Card.ACE_OF_HEARTS, Card.THREE_OF_CLUBS ],
  p1Points: [ Card.SEVEN_OF_CLUBS ],
  p1FaceCards: [ Card.KING_OF_HEARTS ],
  p2Hand: [ Card.ACE_OF_DIAMONDS, Card.THREE_OF_DIAMONDS ],
  p2Points: [ Card.FIVE_OF_SPADES ],
  p2FaceCards: [ Card.KING_OF_SPADES ],
};

// p2 holds a Queen, which protects everything else on p2's board from targeted moves
const queenFixture = {
  ...fixture,
  p2FaceCards: [ Card.QUEEN_OF_SPADES, Card.KING_OF_SPADES ],
};

// What sits on each opponent's board to be targeted
const boards = {
  1: { point: Card.SEVEN_OF_CLUBS, royal: Card.KING_OF_HEARTS },
  2: { point: Card.FIVE_OF_SPADES, royal: Card.KING_OF_SPADES },
};

const cardSelector = (card) => `${card.rank}-${card.suit}`;
const without = (cards, card) => cards.filter(({ id }) => id !== card.id);

function selectMove(card, move) {
  cy.get(`[data-player-hand-card=${cardSelector(card)}]`).click();
  cy.get(`[data-move-choice=${move}]`).click();
}

function targetPointCard(pNum, card) {
  cy.get(`[data-opponent-seat=${pNum}] [data-opponent-point-card=${cardSelector(card)}]`).click();
}

function targetFaceCard(pNum, card) {
  cy.get(`[data-opponent-seat=${pNum}] [data-opponent-face-card=${cardSelector(card)}]`).click();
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

function assertTurn(turn) {
  cy.window()
    .its('cuttle.gameStore.turn')
    .should('eq', turn);
}

function assertTargetable(pNum, selector, card, targetable) {
  cy.get(`[data-opponent-seat=${pNum}] [${selector}=${cardSelector(card)}]`)
    .find('.target-overlay')
    .should(targetable ? 'exist' : 'not.exist');
}

describe('Targeting opponents on the three-player board', () => {
  beforeEach(() => {
    cy.setupThreePlayerGame(0);
  });

  [ 1, 2 ].forEach((pNum) => {
    const { point, royal } = boards[pNum];

    it(`Jacks a point card on p${pNum}'s board`, () => {
      cy.loadGameFixture(0, fixture);
      selectMove(Card.JACK_OF_DIAMONDS, 'jack');
      targetPointCard(pNum, point);
      assertTurn(1);

      assertGameState(0, {
        ...fixture,
        p0Hand: without(fixture.p0Hand, Card.JACK_OF_DIAMONDS),
        p0Points: [ point ],
        [`p${pNum}Points`]: [],
      });
    });

    it(`Scuttles a point card on p${pNum}'s board`, () => {
      cy.loadGameFixture(0, fixture);
      selectMove(Card.NINE_OF_HEARTS, 'scuttle');
      targetPointCard(pNum, point);
      assertTurn(1);

      assertGameState(0, {
        ...fixture,
        p0Hand: without(fixture.p0Hand, Card.NINE_OF_HEARTS),
        [`p${pNum}Points`]: [],
        scrap: [ Card.NINE_OF_HEARTS, point ],
      });
    });

    it(`Plays a Two on a royal on p${pNum}'s board`, () => {
      cy.loadGameFixture(0, fixture);
      selectMove(Card.TWO_OF_CLUBS, 'targetedOneOff');
      targetFaceCard(pNum, royal);
      opponentsResolve();
      assertTurn(1);

      assertGameState(0, {
        ...fixture,
        p0Hand: without(fixture.p0Hand, Card.TWO_OF_CLUBS),
        [`p${pNum}FaceCards`]: [],
        scrap: [ Card.TWO_OF_CLUBS, royal ],
      });
    });

    // The Nine puts its target on top of the deck
    it(`Plays a Nine on a point card on p${pNum}'s board`, () => {
      cy.loadGameFixture(0, fixture);
      selectMove(Card.NINE_OF_HEARTS, 'targetedOneOff');
      targetPointCard(pNum, point);
      opponentsResolve();
      assertTurn(1);

      assertGameState(0, {
        ...fixture,
        p0Hand: without(fixture.p0Hand, Card.NINE_OF_HEARTS),
        [`p${pNum}Points`]: [],
        scrap: [ Card.NINE_OF_HEARTS ],
      });
    });
  });

  describe('When one opponent holds a Queen', () => {
    it('Offers only the Queen on that board to a Two, and the other board\'s royal as well', () => {
      cy.loadGameFixture(0, queenFixture);
      selectMove(Card.TWO_OF_CLUBS, 'targetedOneOff');

      assertTargetable(2, 'data-opponent-face-card', Card.QUEEN_OF_SPADES, true);
      assertTargetable(2, 'data-opponent-face-card', Card.KING_OF_SPADES, false);
      assertTargetable(1, 'data-opponent-face-card', Card.KING_OF_HEARTS, true);

      targetFaceCard(2, Card.QUEEN_OF_SPADES);
      opponentsResolve();
      assertTurn(1);

      assertGameState(0, {
        ...queenFixture,
        p0Hand: without(fixture.p0Hand, Card.TWO_OF_CLUBS),
        p2FaceCards: [ Card.KING_OF_SPADES ],
        scrap: [ Card.TWO_OF_CLUBS, Card.QUEEN_OF_SPADES ],
      });
    });

    it('Lets a Nine target only the Queen on that board', () => {
      cy.loadGameFixture(0, queenFixture);
      selectMove(Card.NINE_OF_HEARTS, 'targetedOneOff');

      assertTargetable(2, 'data-opponent-face-card', Card.QUEEN_OF_SPADES, true);
      assertTargetable(2, 'data-opponent-point-card', Card.FIVE_OF_SPADES, false);
      assertTargetable(1, 'data-opponent-point-card', Card.SEVEN_OF_CLUBS, true);
    });

    it('Keeps Jacks off that board\'s points, but not the other board\'s', () => {
      cy.loadGameFixture(0, queenFixture);
      selectMove(Card.JACK_OF_DIAMONDS, 'jack');

      assertTargetable(2, 'data-opponent-point-card', Card.FIVE_OF_SPADES, false);
      assertTargetable(1, 'data-opponent-point-card', Card.SEVEN_OF_CLUBS, true);
    });

    it('Still scuttles that board\'s points', () => {
      cy.loadGameFixture(0, queenFixture);
      selectMove(Card.NINE_OF_HEARTS, 'scuttle');
      targetPointCard(2, Card.FIVE_OF_SPADES);
      assertTurn(1);

      assertGameState(0, {
        ...queenFixture,
        p0Hand: without(fixture.p0Hand, Card.NINE_OF_HEARTS),
        p2Points: [],
        scrap: [ Card.NINE_OF_HEARTS, Card.FIVE_OF_SPADES ],
      });
    });
  });

  it('Disables Fours until three-player Fours are supported', () => {
    cy.loadGameFixture(0, fixture);
    cy.get(`[data-player-hand-card=${cardSelector(Card.FOUR_OF_SPADES)}]`).click();
    cy.get('[data-move-choice=oneOff]')
      .should('have.class', 'v-card--disabled')
      .and('contain', 'Fours can\'t be played in three-player games yet');
  });
});
