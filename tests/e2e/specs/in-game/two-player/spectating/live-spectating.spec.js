import {
  playerOne,
  playerTwo,
  playerThree,
  playerFour,
  myUser,
  opponentOne,
} from '../../../../fixtures/userFixtures';
import {
  assertGameState,
  assertSnackbar,
  getCardId,
  assertGameOverAsSpectator,
  rematchPlayerAsSpectator,
} from '../../../../support/helpers';
import { Card } from '../../../../fixtures/cards';
import { SnackBarError } from '../../../../fixtures/snackbarError';

function setup() {
  cy.wipeDatabase();
  cy.visit('/');
  cy.signupPlayer(myUser);
  cy.vueRoute('/');
}

describe('Spectating Games', () => {
  beforeEach(setup);

  it('Prevents spectating your own game while it\'s ongoing', () => {
    cy.setupGameAsP0();
    cy.loadGameFixture(0, {
      p0Hand: [ Card.ACE_OF_SPADES, Card.ACE_OF_CLUBS ],
      p0Points: [ Card.TEN_OF_SPADES ],
      p0FaceCards: [ Card.KING_OF_SPADES ],
      p1Hand: [ Card.ACE_OF_HEARTS, Card.ACE_OF_DIAMONDS, Card.EIGHT_OF_DIAMONDS ],
      p1Points: [ Card.TEN_OF_HEARTS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
    });

    assertGameState(0, {
      p0Hand: [ Card.ACE_OF_SPADES, Card.ACE_OF_CLUBS ],
      p0Points: [ Card.TEN_OF_SPADES ],
      p0FaceCards: [ Card.KING_OF_SPADES ],
      p1Hand: [ Card.ACE_OF_HEARTS, Card.ACE_OF_DIAMONDS, Card.EIGHT_OF_DIAMONDS ],
      p1Points: [ Card.TEN_OF_HEARTS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
    });
    cy.get('@gameId').then((gameId) => {
      cy.visit(`/spectate/${gameId}`);
      cy.url().should('include', `/game/${gameId}`);
    });
  });

  it('Redirects a non-player to spectate when they navigate to the game route', () => {
    cy.setupGameAsSpectator();
    cy.get('@gameId').then((gameId) => {
      cy.visit(`/game/${gameId}`);
      cy.url().should('include', `/spectate/${gameId}`);
      cy.get('#deck').should('be.visible');
    });
  });

  it('Spectates a game', () => {
    cy.setupGameAsSpectator();
    cy.loadGameFixture(0, {
      p0Hand: [ Card.ACE_OF_SPADES, Card.ACE_OF_CLUBS ],
      p0Points: [ Card.TEN_OF_SPADES ],
      p0FaceCards: [ Card.KING_OF_SPADES ],
      p1Hand: [ Card.ACE_OF_HEARTS, Card.ACE_OF_DIAMONDS, Card.EIGHT_OF_DIAMONDS ],
      p1Points: [ Card.TEN_OF_HEARTS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
    });

    assertGameState(
      0,
      {
        p0Hand: [ Card.ACE_OF_SPADES, Card.ACE_OF_CLUBS ],
        p0Points: [ Card.TEN_OF_SPADES ],
        p0FaceCards: [ Card.KING_OF_SPADES ],
        p1Hand: [ Card.ACE_OF_HEARTS, Card.ACE_OF_DIAMONDS, Card.EIGHT_OF_DIAMONDS ],
        p1Points: [ Card.TEN_OF_HEARTS ],
        p1FaceCards: [ Card.KING_OF_HEARTS ],
      },
      true,
    );

    // P0 plays ace of spades
    cy.recoverSessionOpponent(playerOne);
    cy.playPointsSpectator(Card.ACE_OF_SPADES);

    assertGameState(
      0,
      {
        p0Hand: [ Card.ACE_OF_CLUBS ],
        p0Points: [ Card.TEN_OF_SPADES, Card.ACE_OF_SPADES ],
        p0FaceCards: [ Card.KING_OF_SPADES ],
        p1Hand: [ Card.ACE_OF_HEARTS, Card.ACE_OF_DIAMONDS, Card.EIGHT_OF_DIAMONDS ],
        p1Points: [ Card.TEN_OF_HEARTS ],
        p1FaceCards: [ Card.KING_OF_HEARTS ],
      },
      true,
    );

    // Refresh the page
    cy.reload();
    // Game state appears unchanged
    assertGameState(
      0,
      {
        p0Hand: [ Card.ACE_OF_CLUBS ],
        p0Points: [ Card.TEN_OF_SPADES, Card.ACE_OF_SPADES ],
        p0FaceCards: [ Card.KING_OF_SPADES ],
        p1Hand: [ Card.ACE_OF_HEARTS, Card.ACE_OF_DIAMONDS, Card.EIGHT_OF_DIAMONDS ],
        p1Points: [ Card.TEN_OF_HEARTS ],
        p1FaceCards: [ Card.KING_OF_HEARTS ],
      },
      true,
    );

    // P1 plays Ace of hearts -- UI updates accordingly
    cy.recoverSessionOpponent(playerTwo);
    cy.playPointsSpectator(Card.ACE_OF_HEARTS);

    assertGameState(
      0,
      {
        p0Hand: [ Card.ACE_OF_CLUBS ],
        p0Points: [ Card.TEN_OF_SPADES, Card.ACE_OF_SPADES ],
        p0FaceCards: [ Card.KING_OF_SPADES ],
        p1Hand: [ Card.ACE_OF_DIAMONDS, Card.EIGHT_OF_DIAMONDS ],
        p1Points: [ Card.TEN_OF_HEARTS, Card.ACE_OF_HEARTS ],
        p1FaceCards: [ Card.KING_OF_HEARTS ],
      },
      true,
    );

    // Disconnect spectator's socket
    cy.window()
      .its('cuttle.authStore')
      .then((store) => store.disconnectSocket());

    // P0 plays ace of clubs
    cy.recoverSessionOpponent(playerOne);
    cy.playPointsSpectator(Card.ACE_OF_CLUBS);

    // Reconnect the socket
    cy.window()
      .its('cuttle.authStore')
      .then((store) => store.reconnectSocket());

    // Spectator receives the update
    assertGameState(
      0,
      {
        p0Hand: [],
        p0Points: [ Card.TEN_OF_SPADES, Card.ACE_OF_SPADES, Card.ACE_OF_CLUBS ],
        p0FaceCards: [ Card.KING_OF_SPADES ],
        p1Hand: [ Card.ACE_OF_DIAMONDS, Card.EIGHT_OF_DIAMONDS ],
        p1Points: [ Card.TEN_OF_HEARTS, Card.ACE_OF_HEARTS ],
        p1FaceCards: [ Card.KING_OF_HEARTS ],
      },
      true,
    );

    // P1 plays the Eight of Diamonds and wins
    cy.recoverSessionOpponent(playerTwo);
    cy.playPointsSpectator(Card.EIGHT_OF_DIAMONDS);

    assertGameOverAsSpectator({ p1Wins: 0, p2Wins: 1, stalemates: 0, winner: 'p2', isRanked: false });
    cy.get('[data-cy=gameover-go-home]').click();
    cy.url().should('not.include', '/game');
  });

  it('Correctly shows and hides dialogs and overlays', () => {
    cy.setupGameAsSpectator();
    cy.loadGameFixture(0, {
      p0Hand: [ Card.ACE_OF_SPADES, Card.THREE_OF_CLUBS ],
      p0Points: [],
      p0FaceCards: [],
      p1Hand: [ Card.FOUR_OF_CLUBS, Card.ACE_OF_DIAMONDS ],
      p1Points: [ Card.ACE_OF_CLUBS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
    });

    cy.recoverSessionOpponent(playerOne);
    cy.playOneOffSpectator(Card.ACE_OF_SPADES);
    cy.get('#waiting-for-opponent-counter-scrim').should('be.visible');

    cy.recoverSessionOpponent(playerTwo);
    cy.resolveOpponent();
    cy.get('#waiting-for-opponent-counter-scrim').should('not.exist');

    cy.playOneOffSpectator(Card.ACE_OF_DIAMONDS);
    // A spectator is shown that a player is deciding, never the player's own dialog
    cy.get('#waiting-for-opponent-counter-scrim').should('be.visible')
      .and('contain', playerOne.username);
    cy.get('#cannot-counter-dialog').should('not.exist');
    cy.recoverSessionOpponent(playerOne);
    cy.resolveOpponent();

    cy.get('#waiting-for-opponent-counter-scrim').should('not.exist');
  });

  it('Keeps the opponent hand cards on the same elements when spectating from the second seat', () => {
    cy.setupGameAsSpectator();
    cy.loadGameFixture(0, {
      p0Hand: [ Card.KING_OF_HEARTS, Card.THREE_OF_CLUBS, Card.NINE_OF_DIAMONDS ],
      p0Points: [],
      p0FaceCards: [],
      p1Hand: [ Card.ACE_OF_SPADES, Card.FOUR_OF_CLUBS ],
      p1Points: [],
      p1FaceCards: [],
    });

    // From the second seat, the first player's hand is the opponent hand
    cy.get('@gameId').then((gameId) => {
      cy.visit(`/spectate/${gameId}?pNum=1&gameStateIndex=-1`);
    });
    cy.get('[data-opponent-hand-card]')
      .should('have.length', 3)
      .then(($cardsBefore) => {
        const cardsBefore = $cardsBefore.toArray();

        // Send the same board again, like a live update
        cy.window().then((win) => {
          const { gameStore } = win.cuttle;
          const players = gameStore.players.map((player) => ({
            ...player,
            hand: player.hand.map(({ handKey: _handKey, ...card }) => ({ ...card })),
          }));
          gameStore.updateGame({ players, status: gameStore.status });
          return new Cypress.Promise((resolve) => win.requestAnimationFrame(() => resolve()));
        });

        // Each card has to be the same element, not just the same values
        cy.get('[data-opponent-hand-card]').then(($cardsAfter) => {
          const cardsAfter = $cardsAfter.toArray();
          expect(cardsAfter).to.have.length(cardsBefore.length);
          cardsAfter.forEach((card, index) => {
            expect(card, `opponent hand card ${index}`).to.equal(cardsBefore[index]);
          });
        });
      });
  });

  it('Leaves a spectated game and joins another without processing extraneous updates', function() {
    cy.setupGameAsSpectator(false, 'spectatedGameId'); // alias to tell gameId's apart
    cy.loadGameFixture(0, {
      p0Hand: [ Card.ACE_OF_SPADES ],
      p0Points: [],
      p0FaceCards: [],
      p1Hand: [ Card.FOUR_OF_CLUBS, Card.ACE_OF_DIAMONDS ],
      p1Points: [ Card.ACE_OF_CLUBS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
    });

    cy.window()
      .its('cuttle.gameStore')
      .then((game) => {
        const aceOfSpadesId = getCardId(game, Card.ACE_OF_SPADES);
        cy.wrap(aceOfSpadesId).as('aceOfSpades');
      });

    cy.vueRoute('/');
    cy.signupOpponent(opponentOne);
    cy.setupGameAsP0(true);
    cy.loadGameFixture(0, {
      p0Hand: [ Card.TWO_OF_CLUBS, Card.TWO_OF_DIAMONDS ],
      p0Points: [],
      p0FaceCards: [],
      p1Hand: [ Card.TWO_OF_HEARTS, Card.TWO_OF_SPADES ],
      p1Points: [],
      p1FaceCards: [],
    });

    // Player in previously spectated game makes move
    cy.recoverSessionOpponent(playerOne);
    cy.get('@aceOfSpades').then((aceOfSpadesId) => {
      cy.playPointsById(aceOfSpadesId, this.spectatedGameId);
    });

    cy.wait(3000);

    assertGameState(0, {
      p0Hand: [ Card.TWO_OF_CLUBS, Card.TWO_OF_DIAMONDS ],
      p0Points: [],
      p0FaceCards: [],
      p1Hand: [ Card.TWO_OF_HEARTS, Card.TWO_OF_SPADES ],
      p1Points: [],
      p1FaceCards: [],
    });
  });

  it('Prevents spectator from making moves', () => {
    cy.setupGameAsSpectator();
    cy.loadGameFixture(0, {
      p0Hand: [
        Card.ACE_OF_SPADES,
        Card.ACE_OF_HEARTS,
        Card.TWO_OF_DIAMONDS,
        Card.KING_OF_CLUBS,
        Card.JACK_OF_DIAMONDS,
        Card.THREE_OF_CLUBS,
      ],
      p0Points: [],
      p0FaceCards: [],
      p1Hand: [ Card.FOUR_OF_CLUBS, Card.ACE_OF_DIAMONDS ],
      p1Points: [ Card.ACE_OF_CLUBS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
    });

    assertGameState(
      0,
      {
        p0Hand: [
          Card.ACE_OF_SPADES,
          Card.ACE_OF_HEARTS,
          Card.TWO_OF_DIAMONDS,
          Card.THREE_OF_CLUBS,
          Card.JACK_OF_DIAMONDS,
          Card.KING_OF_CLUBS,
        ],
        p0Points: [],
        p0FaceCards: [],
        p1Hand: [ Card.FOUR_OF_CLUBS, Card.ACE_OF_DIAMONDS ],
        p1Points: [ Card.ACE_OF_CLUBS ],
        p1FaceCards: [ Card.KING_OF_HEARTS ],
      },
      true,
    );

    // Can't draw
    cy.get('#deck').click();
    assertSnackbar(SnackBarError.NOT_IN_GAME);
    cy.log('Correctly prevented from drawing from deck');

    // Can't play points
    cy.get('[data-player-hand-card=1-3]').click();
    cy.get('[data-move-choice=points]').click();
    assertSnackbar(SnackBarError.NOT_IN_GAME);
    cy.log('Correctly prevented from playing points');

    // Can't scuttle
    cy.get('[data-player-hand-card=1-3]').click();
    cy.get('[data-move-choice=scuttle]').click();
    cy.get('[data-opponent-point-card=1-0]').click();
    assertSnackbar(SnackBarError.NOT_IN_GAME);
    cy.log('Correctly prevented from scuttling');

    // Can't play royal
    cy.get('[data-player-hand-card=13-0]').click();
    cy.get('[data-move-choice=faceCard]').click();
    assertSnackbar(SnackBarError.NOT_IN_GAME);
    cy.log('Correctly prevented from playing royal');

    // Can't play jack
    cy.get('[data-player-hand-card=11-1]').click();
    cy.get('[data-move-choice=jack]').click();
    cy.get('[data-opponent-point-card=1-0]').click();
    assertSnackbar(SnackBarError.NOT_IN_GAME);
    cy.log('Correctly prevented from playing jack');

    // Can't play oneOff
    cy.get('[data-player-hand-card=1-3]').click();
    cy.get('[data-move-choice=oneOff]').click();
    assertSnackbar(SnackBarError.NOT_IN_GAME);
    cy.log('Correctly prevented from untargeted one-off');

    // Can't play targeted oneOff
    cy.get('[data-player-hand-card=2-1]').click();
    cy.get('[data-move-choice=targetedOneOff]').click();
    cy.get('[data-opponent-face-card=13-2]').click();
    assertSnackbar(SnackBarError.NOT_IN_GAME);
    cy.log('Correctly prevented from targeted one-off');

    // Can't resolve three
    // Can't resolve four
    // Can't resolve seven
    // Can't counter
    // Can't resolve
  });

  it('Removes current user (spectator) from the players list of spectators when current user leaves spectating', () => {
    cy.setupGameAsSpectator();
    cy.request('/api/test/spectator').then(({ body }) => {
      expect(body.length).to.eq(1);
      expect(body[0].spectator).to.eq(myUser.username);
      expect(body[0].activelySpectating).to.eq(true);
    });

    cy.get('#game-menu-activator').click();
    cy.get('[data-cy="stop-spectating"]').click();
    cy.url().should('not.include', '/spectate');

    cy.request('/api/test/spectator').then(({ body }) => {
      expect(body.length).to.eq(1);
      expect(body[0].spectator).to.eq(myUser.username);
      expect(body[0].activelySpectating).to.eq(false);
    });
  });

  describe('Spectators Layout', () => {
    it('Display list of spectators and adds to list when new spectator joins', () => {
      cy.setupGameAsSpectator();
      cy.vueRoute('/');
      // Player 3 spectates player1 vs player2
      cy.signupOpponent(playerThree);
      cy.get('@gameId').then((gameId) => {
        cy.setOpponentToSpectate(gameId);
      });
      // My user begins spectating, sees player3 in spectator list
      cy.get('[data-cy-game-list-selector=spectate]').click();
      cy.get(`[data-cy-spectate-game]`).click();
      cy.get('[data-cy="spectate-list-button"]').should('contain', '2')
        .click();
      cy.get('[data-cy="spectate-list-menu"')
        .should('contain', myUser.username)
        .should('contain', playerThree.username);

      cy.get('[data-player-hand-card]').should('have.length', 5);

      // Player 4 begins spectating
      cy.get('@gameId').then((gameId) => {
        cy.signupOpponent(playerFour);
        cy.setOpponentToSpectate(gameId);
      });
      cy.get('[data-player-hand-card]').should('have.length', 5);
      // Player 4 now appears in spectator list
      cy.get('[data-cy="spectate-list-button"]').should('contain', '3')
        .click();
      cy.get('[data-cy="spectate-list-menu"')
        .should('contain', myUser.username)
        .should('contain', playerThree.username)
        .should('contain', playerFour.username);
      cy.wait(500);
      cy.get('[data-player-hand-card]').should('have.length', 5);
    });

    it('Should display no spectators', () => {
      cy.setupGameAsP0();
      cy.get('[data-cy="spectate-list-button"]').should('contain', '0')
        .click();
      cy.get('[data-cy="spectate-list-menu"]').should('contain', 'Currently no spectators');
    });

    it('Should remove spectators from list after leaving', () => {
      cy.setupGameAsSpectator();
      cy.signupOpponent(playerThree);
      cy.get('@gameId').then((gameId) => {
        cy.setOpponentToSpectate(gameId);
      });
      cy.get('[data-cy="spectate-list-button"]').should('contain', '2')
        .click();
      cy.get('[data-cy="spectate-list-menu"')
        .should('contain', myUser.username)
        .should('contain', playerThree.username);
      cy.get('@gameId').then((gameId) => {
        cy.setOpponentToLeaveSpectate(gameId);
      });
      cy.get('[data-cy="spectate-list-menu"').should('not.contain', playerThree.username);
    });

    it('Should show correct menu options, leave game, then return to re-add name to list', () => {
      cy.setupGameAsSpectator();
      cy.get('#game-menu-activator').click();
      cy.get('#game-menu')
        .should('contain', 'Go Home')
        .should('contain', 'Rules')
        .should('not.contain', 'Request Stalemate')
        .should('not.contain', 'Concede');
      cy.get('[data-cy="stop-spectating"]').click();
      cy.location('pathname').should('eq', '/');
      cy.get('[data-cy-game-list-selector=spectate]').click();
      cy.get(`[data-cy-spectate-game]`).click();
      cy.get('[data-cy="spectate-list-button"]').should('contain', '1')
        .click();
      cy.get('[data-cy="spectate-list-menu"').should('contain', myUser.username);
    });
  });
});

describe('Creating And Updating Unranked Matches With Rematch - Spectating', () => {
  beforeEach(function () {
    cy.wipeDatabase();
    cy.visit('/');

    // Sign up players
    cy.signupOpponent(playerOne).as('playerOneId');
    // Opponent will be player 2 (the last one we log in as)
    cy.signupOpponent(playerTwo).as('playerTwoId');

    // Log in as playerOne
    cy.loginPlayer(playerOne);
    cy.setupGameAsSpectator();
  });

  it('Spectate unranked games with rematch', function () {
    // 1st game: Opponent concedes
    cy.recoverSessionOpponent(playerTwo);
    cy.concedeOpponent();
    assertGameOverAsSpectator({ p1Wins: 1, p2Wins: 0, stalemates: 0, winner: 'p1', isRanked: false });

    rematchPlayerAsSpectator(playerTwo);

    cy.window()
      .its('cuttle.gameStore')
      .then((game) => {
        cy.expect(game.p0Rematch).to.be.null;
        cy.expect(game.p1Rematch).to.be.true;
      });

    rematchPlayerAsSpectator(playerOne);

    cy.window()
      .its('cuttle.gameStore')
      .then((game) => {
        cy.expect(game.p0Rematch).to.be.true;
        cy.expect(game.p1Rematch).to.be.true;
        cy.wrap(game.rematchGameId).as('rematchGameId');
      });

    cy.signupOpponent(playerThree);

    cy.get('[data-cy=gameover-rematch]').click();

    cy.get('[data-cy=player-username]').should('contain', playerTwo.username);

    cy.get('@rematchGameId')
      .then((rematchGameId) => {
        cy.url({ timeout: 10000 }).should('include', `/spectate/${rematchGameId}`);
        cy.setOpponentToSpectate(rematchGameId);
      });

    cy.get('[data-cy="spectate-list-button"]').should('contain', '2')
      .click();
    cy.get('[data-cy="spectate-list-menu"')
      .should('contain', myUser.username)
      .should('contain', playerThree.username);
  });
});
