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
});
