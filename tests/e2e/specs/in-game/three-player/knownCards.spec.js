import { Card } from '../../../fixtures/cards';
import { myUser, opponentOne, playerOne, playerTwo } from '../../../fixtures/userFixtures';
import { threePlayerSeats } from '../../../support/helpers';

/**
 * Who knows each card in a hand. A card everyone knows shows the eye; a card only one other player
 * knows, through their Glasses, shows a disc in that player's seat colour instead. Your panel names
 * the opponents whose Glasses see your hand. The page plays from p0, so p1 is the next seat (cyan)
 * and p2 the previous one (violet)
 */
const seats = threePlayerSeats(0);

// Seat colours, relative to the viewer
const NEXT_COLOR = 'rgb(77, 208, 225)';
const PREV_COLOR = 'rgb(197, 163, 255)';

const cardSelector = (card) => `${card.rank}-${card.suit}`;
const handCard = (card) => `[data-player-hand-card=${cardSelector(card)}]`;
const strip = (pNum) => `[data-opponent-seat=${pNum}]`;

function assertKnownBy(selector, pNum, color) {
  cy.get(`${selector} [data-known-by]`)
    .should('have.attr', 'data-known-by', `${pNum}`)
    .and('have.css', 'background-color', color)
    .and('have.text', 'P');
  cy.get(`${selector} [data-revealed-icon]`).should('not.exist');
}

function assertRevealed(selector) {
  cy.get(`${selector} [data-revealed-icon]`).should('exist');
  cy.get(`${selector} [data-known-by]`).should('not.exist');
}

function assertUnmarked(selector) {
  cy.get(`${selector} [data-revealed-icon]`).should('not.exist');
  cy.get(`${selector} [data-known-by]`).should('not.exist');
}

describe('Who knows each card on the three-player board', () => {
  describe('Playing', () => {
    beforeEach(() => {
      cy.setupThreePlayerGame(0);
    });

    it('Marks your hand with the opponent whose Glasses see it, and names them in your panel', () => {
      cy.loadGameFixture(0, {
        p0Hand: [ Card.ACE_OF_CLUBS, Card.FOUR_OF_SPADES, Card.SEVEN_OF_HEARTS ],
        p0Points: [],
        p0FaceCards: [],
        p1Hand: [ Card.EIGHT_OF_DIAMONDS, Card.TWO_OF_CLUBS ],
        p1Points: [],
        p1FaceCards: [],
        p2Hand: [ Card.THREE_OF_DIAMONDS ],
        p2Points: [],
        p2FaceCards: [],
        // Everyone already knows this one
        revealedCards: [ Card.SEVEN_OF_HEARTS ],
      });
      cy.get('[data-cy=glasses-watchers]').should('not.exist');
      assertUnmarked(handCard(Card.FOUR_OF_SPADES));
      assertRevealed(handCard(Card.SEVEN_OF_HEARTS));

      // You play points, then p1 plays Glasses
      cy.get(handCard(Card.ACE_OF_CLUBS)).click();
      cy.get('[data-move-choice=points]').click();
      cy.get('[data-player-hand-card]').should('have.length', 2);
      cy.recoverSessionOpponent(seats[1]);
      cy.playFaceCardOpponent(Card.EIGHT_OF_DIAMONDS);

      assertKnownBy(handCard(Card.FOUR_OF_SPADES), 1, NEXT_COLOR);
      // The disc names who knows the card
      cy.get(`${handCard(Card.FOUR_OF_SPADES)} [data-known-by]`).trigger('mouseenter');
      cy.contains('.v-tooltip', `${playerOne.username} has seen this card`).should('be.visible');
      // The eye says more than one player knowing it
      assertRevealed(handCard(Card.SEVEN_OF_HEARTS));
      cy.get('[data-cy=glasses-watchers] [data-glasses-watcher]')
        .should('have.length', 1)
        .first()
        .should('have.attr', 'data-glasses-watcher', '1')
        .and('contain', `${playerOne.username}'s Glasses see your hand`);
      cy.get('[data-glasses-watcher=1] .watcher-disc').should('have.css', 'background-color', NEXT_COLOR);
    });

    it('Shows the eye on every card once both opponents\' Glasses see your hand', () => {
      cy.loadGameFixture(0, {
        p0Hand: [ Card.ACE_OF_CLUBS, Card.FOUR_OF_SPADES, Card.SEVEN_OF_HEARTS ],
        p0Points: [],
        p0FaceCards: [],
        p1Hand: [ Card.EIGHT_OF_DIAMONDS, Card.TWO_OF_CLUBS ],
        p1Points: [],
        p1FaceCards: [],
        p2Hand: [ Card.THREE_OF_DIAMONDS ],
        p2Points: [],
        p2FaceCards: [ Card.EIGHT_OF_SPADES ],
        // p2's Glasses already see every other hand
        p2SeenCards: [
          Card.ACE_OF_CLUBS,
          Card.FOUR_OF_SPADES,
          Card.SEVEN_OF_HEARTS,
          Card.EIGHT_OF_DIAMONDS,
          Card.TWO_OF_CLUBS,
        ],
      });
      assertKnownBy(handCard(Card.FOUR_OF_SPADES), 2, PREV_COLOR);
      cy.get('[data-cy=glasses-watchers] [data-glasses-watcher]').should('have.length', 1);

      cy.get(handCard(Card.ACE_OF_CLUBS)).click();
      cy.get('[data-move-choice=points]').click();
      cy.get('[data-player-hand-card]').should('have.length', 2);
      cy.recoverSessionOpponent(seats[1]);
      cy.playFaceCardOpponent(Card.EIGHT_OF_DIAMONDS);

      [ Card.FOUR_OF_SPADES, Card.SEVEN_OF_HEARTS ].forEach((card) => assertRevealed(handCard(card)));
      cy.get('[data-cy=glasses-watchers] [data-glasses-watcher]').should('have.length', 2);
      cy.get('[data-glasses-watcher=1]').should('contain', `${playerOne.username}'s Glasses see your hand`);
      cy.get('[data-glasses-watcher=2]').should('contain', `${playerTwo.username}'s Glasses see your hand`);
    });

    it('Marks a card an opponent saw before their Glasses left, without naming them', () => {
      cy.loadGameFixture(0, {
        p0Hand: [ Card.ACE_OF_CLUBS, Card.FOUR_OF_SPADES ],
        p0Points: [],
        p0FaceCards: [],
        p1Hand: [ Card.TWO_OF_CLUBS ],
        p1Points: [],
        p1FaceCards: [],
        p2Hand: [ Card.THREE_OF_DIAMONDS ],
        p2Points: [],
        p2FaceCards: [],
        p2SeenCards: [ Card.FOUR_OF_SPADES ],
      });
      assertKnownBy(handCard(Card.FOUR_OF_SPADES), 2, PREV_COLOR);
      assertUnmarked(handCard(Card.ACE_OF_CLUBS));
      cy.get('[data-cy=glasses-watchers]').should('not.exist');
    });

    it('Marks your hand in the Five\'s discard dialog', () => {
      cy.loadGameFixture(0, {
        p0Hand: [ Card.FIVE_OF_CLUBS, Card.FOUR_OF_SPADES, Card.SEVEN_OF_HEARTS ],
        p0Points: [],
        p0FaceCards: [],
        p1Hand: [ Card.TWO_OF_CLUBS ],
        p1Points: [],
        p1FaceCards: [ Card.EIGHT_OF_DIAMONDS ],
        p2Hand: [ Card.THREE_OF_DIAMONDS ],
        p2Points: [],
        p2FaceCards: [],
        p1SeenCards: [ Card.FIVE_OF_CLUBS, Card.FOUR_OF_SPADES, Card.SEVEN_OF_HEARTS, Card.THREE_OF_DIAMONDS ],
      });
      cy.get(handCard(Card.FIVE_OF_CLUBS)).click();
      cy.get('[data-move-choice=oneOff]').click();
      cy.window()
        .its('cuttle.gameStore.oneOff')
        .should('not.be.null');
      cy.recoverSessionOpponent(seats[1]);
      cy.declineCounterOpponent();
      cy.recoverSessionOpponent(seats[2]);
      cy.resolveOpponent();

      cy.get('#five-discard-dialog').should('be.visible');
      assertKnownBy(`[data-discard-card=${cardSelector(Card.FOUR_OF_SPADES)}]`, 1, NEXT_COLOR);
    });
  });

  describe('Spectating', () => {
    // Spectates from p0's seat a three-player game that the three opponent users have joined
    beforeEach(() => {
      cy.wipeDatabase();
      cy.visit('/');
      cy.signupPlayer(myUser);
      cy.signupOpponent(playerOne);
      cy.createGameOpponent('Test Game', false, 3).then(({ gameId }) => {
        cy.wrap(gameId).as('gameId');
        [ playerOne, playerTwo, opponentOne ].forEach((user, seat) => {
          if (seat > 0) {
            cy.signupOpponent(user);
          }
          cy.subscribeOpponent(gameId);
          cy.readyOpponent(gameId);
        });
        cy.vueRoute(`/spectate/${gameId}`);
      });
      cy.get('[data-cy=three-player-game-view]').should('be.visible');
    });

    it('Marks every hand, and names the watched seat in the Glasses line', () => {
      cy.get('@gameId').then((gameId) => {
        cy.loadGameFixture(
          0,
          {
            p0Hand: [ Card.ACE_OF_CLUBS, Card.FOUR_OF_SPADES ],
            p0Points: [],
            p0FaceCards: [],
            p1Hand: [ Card.TWO_OF_CLUBS ],
            p1Points: [],
            p1FaceCards: [ Card.EIGHT_OF_DIAMONDS ],
            p2Hand: [ Card.THREE_OF_DIAMONDS ],
            p2Points: [],
            p2FaceCards: [],
            p1SeenCards: [ Card.ACE_OF_CLUBS, Card.FOUR_OF_SPADES, Card.THREE_OF_DIAMONDS ],
          },
          gameId,
        );
      });
      cy.get('[data-player-hand-card]').should('have.length', 2);

      // The spectator watches p0, so p1 is cyan and p2 violet, as for p0
      assertKnownBy(handCard(Card.FOUR_OF_SPADES), 1, NEXT_COLOR);
      assertKnownBy(`${strip(2)} [data-opponent-hand-card=${cardSelector(Card.THREE_OF_DIAMONDS)}]`, 1, NEXT_COLOR);
      assertUnmarked(`${strip(1)} [data-opponent-hand-card=${cardSelector(Card.TWO_OF_CLUBS)}]`);
      cy.get('[data-glasses-watcher=1]').should(
        'contain',
        `${playerTwo.username}'s Glasses see ${playerOne.username}'s hand`,
      );
    });
  });
});
