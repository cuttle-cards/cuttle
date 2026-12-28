import { assertDeckCount, assertGameState, assertSnackbar } from '../../../../../support/helpers';
import { Card } from '../../../../../fixtures/cards';
import ThemeColors from '../../../../../../../utils/ThemeColors.json';

describe('Playing sevens at the end of the deck', () => {
  it('Plays the last card for points from a seven', () => {
    cy.setupGameAsP1();
    cy.loadGameFixture(1, {
      p0Hand: [],
      p0Points: [],
      p0FaceCards: [],
      p1Hand: [ Card.SEVEN_OF_CLUBS ],
      p1Points: [],
      p1FaceCards: [],
      topCard: Card.FOUR_OF_CLUBS,
      secondCard: Card.SIX_OF_DIAMONDS,
      deck: [],
    });

    assertDeckCount(2);

    cy.drawCardOpponent();
    cy.playOneOffAndResolveAsPlayer(Card.SEVEN_OF_CLUBS);
    cy.get('[data-top-card=6-1]').click();
    cy.get('[data-move-choice=points]').click();

    assertDeckCount(0);
    assertSnackbar('Deck exhausted; revealing player hands', ThemeColors.BASE_DARK);
  });

  it('Plays the top card of the deck when there are two cards left', () => {
    cy.setupGameAsP0();
    cy.loadGameFixture(0, {
      p0Hand: [ Card.SEVEN_OF_CLUBS ],
      p0Points: [],
      p0FaceCards: [],
      p1Hand: [],
      p1Points: [],
      p1FaceCards: [],
      topCard: Card.FOUR_OF_CLUBS,
      secondCard: Card.SIX_OF_DIAMONDS,
      deck: [],
    });

    assertDeckCount(2);

    cy.playOneOffAndResolveAsPlayer(Card.SEVEN_OF_CLUBS);
    cy.get('[data-top-card=4-0]').click();
    cy.get('[data-move-choice=points]').click();

    assertDeckCount(1);
    cy.drawCardOpponent();

    assertDeckCount(0);

    assertGameState(0, {
      p0Hand: [],
      p0Points: [ Card.FOUR_OF_CLUBS ],
      p0FaceCards: [],
      p1Hand: [ Card.SIX_OF_DIAMONDS ],
      p1Points: [],
      p1FaceCards: [],
      scrap: [ Card.SEVEN_OF_CLUBS, Card.ACE_OF_CLUBS, Card.TWO_OF_CLUBS, Card.THREE_OF_CLUBS,
        Card.FIVE_OF_CLUBS, Card.SIX_OF_CLUBS, Card.EIGHT_OF_CLUBS, Card.NINE_OF_CLUBS, Card.TEN_OF_CLUBS,
        Card.JACK_OF_CLUBS, Card.QUEEN_OF_CLUBS, Card.KING_OF_CLUBS, Card.ACE_OF_DIAMONDS,
        Card.TWO_OF_DIAMONDS, Card.THREE_OF_DIAMONDS, Card.FOUR_OF_DIAMONDS, Card.FIVE_OF_DIAMONDS,
        Card.SEVEN_OF_DIAMONDS, Card.EIGHT_OF_DIAMONDS, Card.NINE_OF_DIAMONDS, Card.TEN_OF_DIAMONDS,
        Card.JACK_OF_DIAMONDS, Card.QUEEN_OF_DIAMONDS, Card.KING_OF_DIAMONDS, Card.ACE_OF_HEARTS,
        Card.TWO_OF_HEARTS, Card.THREE_OF_HEARTS, Card.FOUR_OF_HEARTS, Card.FIVE_OF_HEARTS, Card.SIX_OF_HEARTS,
        Card.SEVEN_OF_HEARTS, Card.EIGHT_OF_HEARTS, Card.NINE_OF_HEARTS, Card.TEN_OF_HEARTS, Card.JACK_OF_HEARTS,
        Card.QUEEN_OF_HEARTS, Card.KING_OF_HEARTS, Card.ACE_OF_SPADES, Card.TWO_OF_SPADES, Card.THREE_OF_SPADES,
        Card.FOUR_OF_SPADES, Card.FIVE_OF_SPADES, Card.SIX_OF_SPADES, Card.SEVEN_OF_SPADES, Card.EIGHT_OF_SPADES,
        Card.NINE_OF_SPADES, Card.TEN_OF_SPADES, Card.JACK_OF_SPADES, Card.QUEEN_OF_SPADES, Card.KING_OF_SPADES ],
      deck: []
    });
  });

  it('Plays the 2nd card in the deck when there are two cards left', () => {
    cy.setupGameAsP0();
    cy.loadGameFixture(0, {
      p0Hand: [ Card.SEVEN_OF_CLUBS ],
      p0Points: [],
      p0FaceCards: [],
      p1Hand: [],
      p1Points: [],
      p1FaceCards: [],
      topCard: Card.FOUR_OF_CLUBS,
      secondCard: Card.SIX_OF_DIAMONDS,
      deck: [],
    });

    assertDeckCount(2);

    cy.playOneOffAndResolveAsPlayer(Card.SEVEN_OF_CLUBS);
    cy.get('[data-second-card=6-1]').click();
    cy.get('[data-move-choice=points]').click();

    assertDeckCount(1);
    cy.drawCardOpponent();

    assertDeckCount(0);

    assertGameState(0, {
      p0Hand: [],
      p0Points: [ Card.SIX_OF_DIAMONDS ],
      p0FaceCards: [],
      p1Hand: [ Card.FOUR_OF_CLUBS ],
      p1Points: [],
      p1FaceCards: [],
      scrap: [ Card.SEVEN_OF_CLUBS, Card.ACE_OF_CLUBS, Card.TWO_OF_CLUBS, Card.THREE_OF_CLUBS, Card.FIVE_OF_CLUBS,
        Card.SIX_OF_CLUBS, Card.EIGHT_OF_CLUBS, Card.NINE_OF_CLUBS, Card.TEN_OF_CLUBS, Card.JACK_OF_CLUBS,
        Card.QUEEN_OF_CLUBS, Card.KING_OF_CLUBS, Card.ACE_OF_DIAMONDS, Card.TWO_OF_DIAMONDS, Card.THREE_OF_DIAMONDS,
        Card.FOUR_OF_DIAMONDS, Card.FIVE_OF_DIAMONDS, Card.SEVEN_OF_DIAMONDS, Card.EIGHT_OF_DIAMONDS,
        Card.NINE_OF_DIAMONDS, Card.TEN_OF_DIAMONDS, Card.JACK_OF_DIAMONDS, Card.QUEEN_OF_DIAMONDS,
        Card.KING_OF_DIAMONDS, Card.ACE_OF_HEARTS, Card.TWO_OF_HEARTS, Card.THREE_OF_HEARTS, Card.FOUR_OF_HEARTS,
        Card.FIVE_OF_HEARTS, Card.SIX_OF_HEARTS, Card.SEVEN_OF_HEARTS, Card.EIGHT_OF_HEARTS, Card.NINE_OF_HEARTS,
        Card.TEN_OF_HEARTS, Card.JACK_OF_HEARTS, Card.QUEEN_OF_HEARTS, Card.KING_OF_HEARTS, Card.ACE_OF_SPADES,
        Card.TWO_OF_SPADES, Card.THREE_OF_SPADES, Card.FOUR_OF_SPADES, Card.FIVE_OF_SPADES, Card.SIX_OF_SPADES,
        Card.SEVEN_OF_SPADES, Card.EIGHT_OF_SPADES, Card.NINE_OF_SPADES, Card.TEN_OF_SPADES, Card.JACK_OF_SPADES,
        Card.QUEEN_OF_SPADES, Card.KING_OF_SPADES ],
      deck: [],
    });
  });

  it('Cannot play seven one-off if deck is empty', () => {
    cy.setupGameAsP1();
    cy.loadGameFixture(1, {
      p0Hand: [],
      p0Points: [],
      p0FaceCards: [],
      p1Hand: [ Card.SEVEN_OF_CLUBS, Card.ACE_OF_CLUBS ],
      p1Points: [],
      p1FaceCards: [],
      topCard: Card.SIX_OF_HEARTS,
      secondCard: Card.SEVEN_OF_HEARTS,
      deck: [ Card.FIVE_OF_DIAMONDS ],
    });
    cy.drawCardOpponent();
    cy.get('#deck').click();
    cy.drawCardOpponent();
    cy.get('[data-player-hand-card=7-0]').click();
    cy.get('[data-move-choice=oneOff').should('have.class', 'v-card--disabled');
  });

  it('Cannot play last card of deck as 7 one-off when chaining sevens', () => {
    cy.setupGameAsP1();
    cy.loadGameFixture(1, {
      p0Hand: [],
      p0Points: [],
      p0FaceCards: [],
      p1Hand: [ Card.SEVEN_OF_CLUBS, Card.ACE_OF_CLUBS ],
      p1Points: [],
      p1FaceCards: [],
      topCard: Card.SIX_OF_HEARTS,
      secondCard: Card.SEVEN_OF_HEARTS,
      deck: [],
    });
    cy.drawCardOpponent();
    cy.get('[data-player-hand-card=7-0]').click();
    cy.get('[data-move-choice=oneOff').should('not.have.class', 'v-card--disabled')
      .click();
    cy.resolveOpponent();
    cy.get('[data-top-card=7-2]').click();
    cy.get('[data-move-choice=oneOff').should('have.class', 'v-card--disabled');
  });

  // Fives and sevens both need a card left in the deck after they are played from it
  [
    {
      name: 'five',
      lastCard: Card.FIVE_OF_HEARTS,
      expectedError: 'game.snackbar.oneOffs.emptyDeck',
    },
    {
      name: 'seven',
      lastCard: Card.SEVEN_OF_HEARTS,
      expectedError: 'game.snackbar.oneOffs.seven.oneCardInDeck',
    },
  ].forEach(({ name, lastCard, expectedError }) => {
    describe(`Resolving a seven when the last card in the deck is a ${name}`, () => {
      beforeEach(() => {
        cy.setupGameAsP1();
        cy.loadGameFixture(1, {
          p0Hand: [],
          p0Points: [],
          p0FaceCards: [],
          // The ace is left in hand so that a five would have a card to discard
          p1Hand: [ Card.SEVEN_OF_CLUBS, Card.ACE_OF_CLUBS ],
          p1Points: [],
          p1FaceCards: [],
          topCard: Card.SIX_OF_HEARTS,
          secondCard: lastCard,
          deck: [],
        });
        cy.drawCardOpponent();
        assertDeckCount(1);
        cy.playOneOffAndResolveAsPlayer(Card.SEVEN_OF_CLUBS);
        cy.get(`[data-top-card=${lastCard.rank}-${lastCard.suit}]`).should('be.visible');
      });

      it(`Disables the one-off move choice for the ${name} in the client`, () => {
        cy.get(`[data-top-card=${lastCard.rank}-${lastCard.suit}]`).click();
        cy.get('[data-move-choice=points]').should('not.have.class', 'v-card--disabled');
        cy.get('[data-move-choice=oneOff]').should('have.class', 'v-card--disabled');
      });

      it(`Rejects a request to play the ${name} as a one-off, and play continues`, () => {
        // Bypass the move choice overlay and request the illegal move straight from the API
        cy.window()
          .its('cuttle.gameStore')
          .then(async (store) => {
            let error = null;
            try {
              await store.requestPlayOneOffSeven({ cardId: lastCard.id, index: 0 });
            } catch (err) {
              error = err;
            }
            expect(error, `server's rejection of the ${name} one-off`).to.eq(expectedError);
          });

        // The seven is still resolving, so the card can be played for points instead
        cy.get(`[data-top-card=${lastCard.rank}-${lastCard.suit}]`).click();
        cy.get('[data-move-choice=points]').click();
        cy.get(`[data-player-point-card=${lastCard.rank}-${lastCard.suit}]`).should('be.visible');
        assertDeckCount(0);

        // Turn passes to the opponent, who has a legal move
        cy.passOpponent();
        cy.get('#turn-indicator').contains('YOUR TURN');
      });
    });
  });
});
