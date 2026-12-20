import { Card } from '../../../fixtures/cards';
import { threePlayerSeats } from '../../../support/helpers';

/**
 * Passing the chance to counter at three players: anyone before the last in line declines, passing
 * the chance on clockwise, and the last in line resolves. p0 always casts, since it is p0's turn
 */
const fixture = {
  p0Hand: [ Card.ACE_OF_CLUBS, Card.NINE_OF_HEARTS, Card.TWO_OF_CLUBS ],
  p0Points: [ Card.TEN_OF_HEARTS ],
  p0FaceCards: [],
  p1Hand: [ Card.TWO_OF_DIAMONDS, Card.THREE_OF_CLUBS ],
  p1Points: [ Card.SEVEN_OF_CLUBS ],
  p1FaceCards: [],
  p2Hand: [ Card.TWO_OF_HEARTS, Card.THREE_OF_DIAMONDS ],
  p2Points: [ Card.FIVE_OF_SPADES ],
  p2FaceCards: [],
};

const cardSelector = (card) => `${card.rank}-${card.suit}`;

function assertActivePlayer(pNum) {
  cy.window()
    .its('cuttle.gameStore.activePlayer.pNum')
    .should('eq', pNum);
}

function assertResolved(turn = 1) {
  cy.window()
    .its('cuttle.gameStore')
    .should((store) => {
      expect(store.oneOff).to.eq(null);
      expect(store.turn).to.eq(turn);
    });
}

function assertPointCounts(counts) {
  cy.window()
    .its('cuttle.gameStore.players')
    .should((players) => {
      expect(players.map(({ points }) => points.length)).to.deep.eq(counts);
    });
}

function opponentCasts(seats, move) {
  cy.recoverSessionOpponent(seats[0]);
  move();
}

describe('Countering at three players', () => {
  it('Declines when someone after you may still counter, then the last in line resolves', () => {
    const seats = threePlayerSeats(1);
    cy.setupThreePlayerGame(1);
    cy.loadGameFixture(1, fixture);
    opponentCasts(seats, () => cy.playOneOffOpponent(Card.ACE_OF_CLUBS));

    cy.get('#counter-dialog')
      .should('be.visible')
      .find('[data-cy=counter-stack-summary]')
      .should('contain', seats[0].username)
      .and('contain', 'as a one-off');
    cy.get('[data-cy=decline-counter-resolve]')
      .should('contain', 'Decline')
      .click();

    // p2 is asked next, and the page waits for them
    assertActivePlayer(2);
    cy.get('#waiting-for-opponent-counter-scrim').should('be.visible');
    cy.get('#counter-dialog').should('not.exist');

    cy.recoverSessionOpponent(seats[2]);
    cy.resolveOpponent();
    assertResolved();
    // The Ace scraps every point card
    assertPointCounts([ 0, 0, 0 ]);
  });

  it('Resolves as the last in line, naming whose card is targeted', () => {
    const seats = threePlayerSeats(2);
    cy.setupThreePlayerGame(2);
    cy.loadGameFixture(2, fixture);
    opponentCasts(seats, () => cy.playTargetedOneOffOpponent(Card.NINE_OF_HEARTS, Card.FIVE_OF_SPADES));

    // p1 declines, so the page is asked last
    cy.get('#waiting-for-opponent-counter-scrim').should('be.visible');
    cy.recoverSessionOpponent(seats[1]);
    cy.declineCounterOpponent();
    assertActivePlayer(2);

    cy.get('#counter-dialog')
      .should('be.visible')
      .find('[data-cy=counter-stack-summary]')
      .should('contain', seats[0].username)
      .and('contain', 'targeting your');
    cy.get('[data-cy=decline-counter-resolve]')
      .should('contain', 'Resolve')
      .click();

    assertResolved();
    // The Nine returns p2's point card to the top of the deck
    assertPointCounts([ 1, 1, 0 ]);
  });

  it('Names the player whose card is targeted when it is not yours', () => {
    const seats = threePlayerSeats(1);
    cy.setupThreePlayerGame(1);
    cy.loadGameFixture(1, fixture);
    opponentCasts(seats, () => cy.playTargetedOneOffOpponent(Card.NINE_OF_HEARTS, Card.FIVE_OF_SPADES));

    cy.get('#counter-dialog')
      .find('[data-cy=counter-stack-summary]')
      .should('contain', seats[0].username)
      .and('contain', `targeting ${seats[2].username}'s`);
  });

  it('Asks everyone again, in order, once someone counters', () => {
    const seats = threePlayerSeats(0);
    cy.setupThreePlayerGame(0);
    cy.loadGameFixture(0, fixture);
    cy.get(`[data-player-hand-card=${cardSelector(Card.ACE_OF_CLUBS)}]`).click();
    cy.get('[data-move-choice=oneOff]').click();

    // p1 declines, then p2 counters the page's Ace
    cy.recoverSessionOpponent(seats[1]);
    cy.declineCounterOpponent();
    cy.recoverSessionOpponent(seats[2]);
    cy.counterOpponent(Card.TWO_OF_HEARTS);

    // The page is asked first, then p1, who is last in line
    assertActivePlayer(0);
    cy.get('#counter-dialog')
      .should('be.visible')
      .find('[data-cy=counter-stack-summary]')
      .should('contain', seats[2].username)
      .and('contain', 'to counter your');
    cy.get('[data-cy=decline-counter-resolve]')
      .should('contain', 'Decline')
      .click();

    assertActivePlayer(1);
    cy.recoverSessionOpponent(seats[1]);
    cy.resolveOpponent();

    // One Two counters the Ace, so every point card stays
    assertResolved();
    assertPointCounts([ 1, 1, 1 ]);
  });

  it('Names whose Queen blocks the counter, and still declines', () => {
    const seats = threePlayerSeats(1);
    cy.setupThreePlayerGame(1);
    cy.loadGameFixture(1, { ...fixture, p0FaceCards: [ Card.QUEEN_OF_SPADES ] });
    opponentCasts(seats, () => cy.playOneOffOpponent(Card.ACE_OF_CLUBS));

    cy.get('#cannot-counter-dialog')
      .should('be.visible')
      .should('contain', `${seats[0].username} has a queen`);
    cy.get('[data-cy=cannot-counter-resolve]')
      .should('contain', 'Decline')
      .click();

    assertActivePlayer(2);
  });
});
