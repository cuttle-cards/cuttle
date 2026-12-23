import { assertGameState, assertSnackbar, playOutOfTurn } from '../../../../support/helpers';
import { Card } from '../../../../fixtures/cards';
import { SnackBarError } from '../../../../fixtures/snackbarError';
import { myUser } from '../../../../fixtures/userFixtures';
const { _ } = Cypress;

function assertThreeTransition (card, whichPlayer = 'player') {
  cy.get(`[data-three-target="${card.rank}-${card.suit}"].threes-${whichPlayer}-leave-active`).should('be.visible');
  cy.get(`[data-three-target="${card.rank}-${card.suit}"]`).should('not.exist');
}


describe('Playing THREEs', () => {
  beforeEach(() => {
    cy.setupGameAsP0();
  });

  describe('Illegal Threes', () => {
    it('Prevents playing 3s with no cards in scrap', () => {
      // Set Up
      cy.loadGameFixture(0, {
        p0Hand: [ Card.ACE_OF_SPADES, Card.THREE_OF_CLUBS ],
        p0Points: [ Card.TEN_OF_SPADES ],
        p0FaceCards: [],
        p1Hand: [ Card.ACE_OF_HEARTS, Card.TEN_OF_DIAMONDS ],
        p1Points: [ Card.TEN_OF_HEARTS ],
        p1FaceCards: [ Card.KING_OF_HEARTS ],
      });
  
      // Player plays three
      cy.get('[data-player-hand-card=3-0]').click(); // three of clubs
      cy.get('[data-move-choice=oneOff]').click();
      assertSnackbar(SnackBarError.ONE_OFF.THREE_EMPTY_SCRAP);
    });

    it('Prevents choosing a three as your three target', () => {
      cy.loadGameFixture(0, {
        p0Hand: [ Card.ACE_OF_SPADES, Card.THREE_OF_CLUBS ],
        p0Points: [ Card.TEN_OF_SPADES ],
        p0FaceCards: [],
        p1Hand: [ Card.ACE_OF_HEARTS, Card.TEN_OF_DIAMONDS ],
        p1Points: [ Card.TEN_OF_HEARTS ],
        p1FaceCards: [ Card.KING_OF_HEARTS ],
        scrap: [ Card.THREE_OF_DIAMONDS, Card.FOUR_OF_HEARTS ],
      });

      // Player plays three
      cy.get('[data-player-hand-card=3-0]').click();
      cy.get('[data-move-choice=oneOff]').click();
      cy.get('#waiting-for-opponent-counter-scrim').should('be.visible');
      cy.resolveOpponent();

      cy.get('#three-dialog').should('be.visible');
      // Three of diamonds should not appear as an option
      cy.get('[data-three-dialog-card=3-1]').should('not.exist');

      // Backend rejects request to select three
      cy.window()
        .its('cuttle.gameStore')
        .then(async (store) => {
          try {
            await store.requestResolveThree(Card.THREE_OF_DIAMONDS.id);
            cy.then(() => {
              // Fail test if backend allows request
              assert.fail('Expected 400 error when requesting to target 3 when resolving three, but came back 200');
            });
          } catch (err) {
            expect(err).to.eq('game.snackbar.oneOffs.three.cannotTargetThree');
          }
        });
    });

    it('Prevents playing a three if the only cards in the scrap are threes', () => {
      // Set Up
      cy.loadGameFixture(0, {
        p0Hand: [ Card.ACE_OF_SPADES, Card.THREE_OF_CLUBS ],
        p0Points: [ Card.TEN_OF_SPADES ],
        p0FaceCards: [],
        p1Hand: [ Card.ACE_OF_HEARTS, Card.TEN_OF_DIAMONDS ],
        p1Points: [ Card.TEN_OF_HEARTS ],
        p1FaceCards: [ Card.KING_OF_HEARTS ],
        scrap: [ Card.THREE_OF_DIAMONDS, Card.THREE_OF_HEARTS ],
      });

      // Player plays three
      cy.get('[data-player-hand-card=3-0]').click(); // three of clubs
      cy.get('[data-move-choice=oneOff]').click();
      assertSnackbar(SnackBarError.ONE_OFF.THREE_EMPTY_SCRAP);
      cy.get('#waiting-for-opponent-counter-scrim').should('not.exist');
    });
  }); // End describe('Illegal Threes')


  it('Plays 3s successfully', () => {
    const scrap = [ Card.ACE_OF_SPADES, Card.TEN_OF_HEARTS, Card.TEN_OF_SPADES, Card.FOUR_OF_CLUBS ];

    // Set Up
    cy.loadGameFixture(0, {
      p0Hand: [ Card.THREE_OF_CLUBS ],
      p0Points: [],
      p0FaceCards: [],
      p1Hand: [ Card.TEN_OF_DIAMONDS ],
      p1Points: [ Card.ACE_OF_HEARTS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
      scrap,
    });

    // Player plays three
    cy.get('[data-player-hand-card=3-0]').click(); // three of clubs
    cy.get('[data-move-choice=oneOff]').click();

    cy.get('#waiting-for-opponent-counter-scrim').should('be.visible');

    cy.resolveOpponent();

    cy.get('#waiting-for-opponent-counter-scrim').should('not.exist');
    cy.get('[data-cy="history-log"]').should('contain', `The 3♣️ one-off resolves; ${myUser.username} will draw one card of their choice from the Scrap pile.`);

    cy.get('#three-dialog').should('be.visible');
    // resolve button should be disabled
    cy.get('[data-cy=three-resolve').should('be.disabled');

    // Confirm able to sort scrap by rank, as it's default

    const mapElementsToRank = (elements) => {
      return _.map(elements, (element) => {
        return Number(element.attributes['data-three-dialog-card'].value.split('-')[0]);
      });
    };
    cy.get('[data-three-dialog-card]')
      .then(mapElementsToRank)
      .then((elementRanks) => {
        const sortedScrapRanksFromFixture = _.sortBy(scrap, 'rank').map((card) => card.rank);
        expect(elementRanks).to.deep.equal(sortedScrapRanksFromFixture);
      });

    // Player selects a card from scrap
    cy.get('[data-three-dialog-card=10-2]').click();
    cy.get('[data-cy=three-resolve').should('not.be.disabled')
      .click();

    // check scrap card shows and then disappears
    assertThreeTransition(Card.TEN_OF_HEARTS);

    assertGameState(0, {
      p0Hand: [ Card.TEN_OF_HEARTS ],
      p0Points: [],
      p0FaceCards: [],
      p1Hand: [ Card.TEN_OF_DIAMONDS ],
      p1Points: [ Card.ACE_OF_HEARTS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
      scrap: [ Card.ACE_OF_SPADES, Card.THREE_OF_CLUBS, Card.TEN_OF_SPADES, Card.FOUR_OF_CLUBS ],
    });

    // Player attempts to play out of turn
    cy.get('[data-player-hand-card=10-2]').click(); // ten of hearts
    playOutOfTurn('points');

    cy.playPointsOpponent(Card.TEN_OF_DIAMONDS);

    assertGameState(0, {
      p0Hand: [ Card.TEN_OF_HEARTS ],
      p0Points: [],
      p0FaceCards: [],
      p1Hand: [],
      p1Points: [ Card.ACE_OF_HEARTS, Card.TEN_OF_DIAMONDS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
      scrap: [ Card.ACE_OF_SPADES, Card.THREE_OF_CLUBS, Card.TEN_OF_SPADES, Card.FOUR_OF_CLUBS ],
    });
  });

  it('Closes and reopens ThreeDialog before selecting card', () => {
    const scrap = [ Card.ACE_OF_SPADES, Card.TEN_OF_HEARTS, Card.TEN_OF_SPADES, Card.FOUR_OF_CLUBS ];

    // Set Up
    cy.loadGameFixture(0, {
      p0Hand: [ Card.THREE_OF_CLUBS ],
      p0Points: [],
      p0FaceCards: [],
      p1Hand: [ Card.TEN_OF_DIAMONDS ],
      p1Points: [ Card.ACE_OF_HEARTS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
      scrap,
    });

    // Player plays three
    cy.get('[data-player-hand-card=3-0]').click(); // three of clubs
    cy.get('[data-move-choice=oneOff]').click();

    cy.get('#waiting-for-opponent-counter-scrim').should('be.visible');

    cy.resolveOpponent();

    cy.get('#waiting-for-opponent-counter-scrim').should('not.exist');
    cy.get('[data-cy="history-log"]').should('contain', `The 3♣️ one-off resolves; ${myUser.username} will draw one card of their choice from the Scrap pile.`);

    cy.get('#three-dialog').should('be.visible');
    // resolve button should be disabled
    cy.get('[data-cy=three-resolve').should('be.disabled');

    // Close the dialog using the close button
    cy.get('[data-cy="minimize-dialog-button"]').click();
    
    // Verify dialog is closed
    cy.get('[data-cy=three-dialog]').should('not.exist');

    // Reopen the dialog using the activator button
    // The activator button contains the dialog title text
    cy.get('[data-cy="three-dialog-activator"] button').click();

    // Verify dialog is open again
    cy.get('[data-cy=three-dialog]').should('be.visible');
    cy.get('[data-cy=three-resolve').should('be.disabled');

    // Player selects a card from scrap
    cy.get('[data-three-dialog-card=10-2]').click();
    cy.get('[data-cy=three-resolve').should('not.be.disabled')
      .click();

    assertGameState(0, {
      p0Hand: [ Card.TEN_OF_HEARTS ],
      p0Points: [],
      p0FaceCards: [],
      p1Hand: [ Card.TEN_OF_DIAMONDS ],
      p1Points: [ Card.ACE_OF_HEARTS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
      scrap: [ Card.ACE_OF_SPADES, Card.THREE_OF_CLUBS, Card.TEN_OF_SPADES, Card.FOUR_OF_CLUBS ],
    });
  });

});

describe('Opponent Threes', () => {
  beforeEach(() => {
    cy.setupGameAsP1();
  });

  it('Opponent plays 3s successfully', () => {
    // Set Up
    cy.loadGameFixture(1, {
      p0Hand: [ Card.ACE_OF_HEARTS, Card.TEN_OF_DIAMONDS, Card.THREE_OF_CLUBS ],
      p0Points: [],
      p0FaceCards: [],
      p1Hand: [],
      p1Points: [],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
      scrap: [ Card.TEN_OF_SPADES, Card.TEN_OF_HEARTS, Card.ACE_OF_SPADES ]
    });

    // opponent plays 3
    cy.playOneOffOpponent(Card.THREE_OF_CLUBS);

    // player resolves
    cy.get('[data-cy=cannot-counter-resolve]')
      .should('be.visible')
      .click();

    cy.get('#waiting-for-opponent-resolve-three-scrim').should('be.visible');
    // waiting for opponent to choose from scrap scrim
    cy.resolveThreeOpponent(Card.ACE_OF_SPADES);

    cy.get('#waiting-for-opponent-resolve-three-scrim').should('not.exist');

    // selected card appears and transitions towards opponent
    assertThreeTransition(Card.ACE_OF_SPADES, 'opponent');

    assertGameState(1, {
      p0Hand: [ Card.ACE_OF_HEARTS, Card.TEN_OF_DIAMONDS, Card.ACE_OF_SPADES ],
      p0Points: [],
      p0FaceCards: [],
      p1Hand: [],
      p1Points: [],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
      scrap: [ Card.TEN_OF_HEARTS, Card.TEN_OF_SPADES, Card.THREE_OF_CLUBS ],
      // The opponent took the ace from the scrap in plain sight
      revealedCards: [ Card.ACE_OF_SPADES ],
    });
  });
});
