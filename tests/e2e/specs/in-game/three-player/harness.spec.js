import { Card } from '../../../fixtures/cards';
import { assertStoreMatchesFixture, threePlayerSeats } from '../../../support/helpers';

// Each seat plays its ten in turn, p0 first
const tens = [ Card.TEN_OF_SPADES, Card.TEN_OF_HEARTS, Card.TEN_OF_DIAMONDS ];

const fixture = {
  p0Hand: [ Card.TEN_OF_SPADES, Card.ACE_OF_SPADES ],
  p0Points: [],
  p0FaceCards: [],
  p1Hand: [ Card.TEN_OF_HEARTS, Card.THREE_OF_CLUBS ],
  p1Points: [],
  p1FaceCards: [],
  p2Hand: [ Card.TEN_OF_DIAMONDS, Card.SIX_OF_HEARTS ],
  p2Points: [],
  p2FaceCards: [],
};

const afterTens = {
  ...fixture,
  p0Hand: [ Card.ACE_OF_SPADES ],
  p0Points: [ Card.TEN_OF_SPADES ],
  p1Hand: [ Card.THREE_OF_CLUBS ],
  p1Points: [ Card.TEN_OF_HEARTS ],
  p2Hand: [ Card.SIX_OF_HEARTS ],
  p2Points: [ Card.TEN_OF_DIAMONDS ],
};

// Waits for the page to see the move that ends turn - 1, so the next move can't overtake it
function assertTurn(turn) {
  cy.window()
    .its('cuttle.gameStore.turn')
    .should('eq', turn);
}

// The page's own moves go through the store until the three-player board lands (4a-3)
function playPointsAsPlayer(card) {
  cy.window()
    .its('cuttle.gameStore')
    .then((store) => store.requestPlayPoints(card.id));
}

function resolveAsPlayer() {
  cy.window()
    .its('cuttle.gameStore')
    .then((store) => store.requestResolve());
}

describe('Three-player e2e harness', () => {
  [ 0, 1, 2 ].forEach((pNum) => {
    it(`Plays a three-player game from seat p${pNum}`, () => {
      const seats = threePlayerSeats(pNum);
      cy.setupThreePlayerGame(pNum);
      cy.loadGameFixture(pNum, fixture);
      assertStoreMatchesFixture(pNum, fixture);

      tens.forEach((ten, seat) => {
        if (seat === pNum) {
          playPointsAsPlayer(ten);
        } else {
          cy.recoverSessionOpponent(seats[seat]);
          cy.playPointsOpponent(ten);
        }
        assertTurn(seat + 1);
      });

      assertStoreMatchesFixture(pNum, afterTens);
    });
  });

  it('Shows the cards you have seen privately face up, but not as revealed', () => {
    const seenAndRevealed = {
      ...fixture,
      revealedCards: [ Card.THREE_OF_CLUBS ],
      p0SeenCards: [ Card.SIX_OF_HEARTS ],
    };
    cy.setupThreePlayerGame(0);
    cy.loadGameFixture(0, seenAndRevealed);
    assertStoreMatchesFixture(0, seenAndRevealed);
  });

  it('Keeps opponents\' hands hidden when the deck is empty', () => {
    const emptyDeck = { ...fixture, deck: [] };
    cy.setupThreePlayerGame(0);
    cy.loadGameFixture(0, emptyDeck);
    assertStoreMatchesFixture(0, emptyDeck);
  });

  it('Declines a counter before the last in line resolves', () => {
    const seats = threePlayerSeats(2);
    cy.setupThreePlayerGame(2);
    cy.loadGameFixture(2, afterTens);
    assertStoreMatchesFixture(2, afterTens);

    // p0 plays an ace, p1 declines to counter, and p2 (the page) resolves it
    cy.recoverSessionOpponent(seats[0]);
    cy.playOneOffOpponent(Card.ACE_OF_SPADES);
    cy.recoverSessionOpponent(seats[1]);
    cy.declineCounterOpponent();
    resolveAsPlayer();
    assertTurn(1);

    assertStoreMatchesFixture(2, {
      ...afterTens,
      p0Hand: [],
      p0Points: [],
      p1Points: [],
      p2Points: [],
      scrap: [ Card.ACE_OF_SPADES, ...tens ],
    });
  });
});
