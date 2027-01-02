import { assertDeckCount, assertSnackbar, setupGameBetweenTwoUnseenPlayers } from '../../support/helpers';
import { Card } from '../../fixtures/cards';
import { myUser, opponentOne, opponentTwo, playerOne, playerTwo } from '../../fixtures/userFixtures';
import { SnackBarError } from '../../fixtures/snackbarError';
import GameStatus from '../../../../utils/GameStatus.json';
import dayjs from 'dayjs';
import { LS_ANNOUNCEMENT, LS_EMAIL_PROMPT_DISMISSED } from '../../../../utils/local-storage-utils';
import { announcementData } from '../../../../src/routes/home/components/announcementDialog/data/announcementData';
import utc from 'dayjs/plugin/utc';
dayjs.extend(utc);

function setup() {
  cy.wipeDatabase();
  cy.visit('/');
  cy.signupPlayer(myUser);
  cy.vueRoute('/');
}

function assertSuccessfulJoin(gameState) {
  expect(gameState.id).to.not.eq(null);
  cy.url().should('include', '/lobby/');
  cy.contains('h1', `Lobby for`);
  cy.contains('h5', `${gameState.name}`);
}

describe('Home - Page Content', () => {
  beforeEach(setup);

  it('Displays headers and logo', () => {
    cy.contains('h1', 'Game Finder');
    cy.get('#logo');
  });

  it('Logs user out', () => {
    cy.get('[data-cy="user-menu"]').click();
    cy.get('[data-nav=\'Log Out\']').click();
    cy.contains('p', 'Log In to get Started!');
    cy.get('[data-nav=Home]').should('not.exist');
  });
});

describe('Home - Game List', () => {
  beforeEach(setup);

  describe('Open Games', () => {
    it('Displays a game for every open game on the server', () => {
      cy.createGamePlayer({ gameName: '111', isRanked: false });
      cy.createGamePlayer({ gameName: '33', isRanked: false });
      cy.get('[data-cy=game-list-item]').should('have.length', 2);
    });

    it('Displays placeholder text when no games are available', () => {
      cy.get('[data-cy=text-if-no-game]').should(($el) =>
        expect($el.text().trim()).to.equal('No Games to Join'),
      );
    });

    it('Adds a new game to the list when one comes in through the socket', () => {
      cy.createGamePlayer({ gameName: '111', isRanked: false });
      cy.createGamePlayer({ gameName: '33', isRanked: false });
      cy.get('[data-cy=game-list-item]').should('have.length', 2);
      cy.signupOpponent(opponentOne);
      cy.createGameOpponent('Game made by other player');
      cy.get('[data-cy=game-list-item]').should('have.length', 3)
        .contains('Game made by other player');
    });

    it('Joins an open game', () => {
      cy.window()
        .its('cuttle.gameStore')
        .then((store) => {
          expect(store.id).to.eq(null);
        });
      cy.createGamePlayer({ gameName: 'Test Game', isRanked: false });
      cy.get('[data-cy=game-list-item]').contains('button.v-btn', 'Join Casual')
        .click();
      cy.location('pathname').should('contain', '/lobby');
      cy.window()
        .its('cuttle.gameStore')
        .then((store) => {
          assertSuccessfulJoin(store);
        });
    });

    it('Does not show games older than 24 hours', () => {
      cy.loadFinishedGameFixtures([
        { name: 'New Game', status: GameStatus.CREATED },
        { name: 'Old Game', status: GameStatus.CREATED, createdAt: dayjs.utc().subtract(1, 'day')
          .toDate() },
      ]);
      cy.visit('/');
      cy.get('[data-cy=game-list-item]').should('have.length', 1);
      cy.get('[data-cy=game-list-item]').should('contain', 'New Game');
    });
  });

  describe('My Current Games', () => {
    /**
     * Signs up myUser over the test socket first so we capture their id (signupPlayer doesn't
     * return one), then logs the browser in as them. The test socket is left as opponentOne so it
     * can be used to make requests as a non-player.
     */
    function setupWithIds() {
      cy.wipeDatabase();
      cy.visit('/');
      cy.signupOpponent(myUser).as('myUserId');
      cy.signupOpponent(opponentOne).as('opponentId');
      cy.loginPlayer(myUser);
      cy.vueRoute('/');
    }

    /** Older than the dormancy threshold, so the game is archivable */
    const dormant = () => dayjs.utc().subtract(1, 'hour')
      .toDate();

    beforeEach(setupWithIds);

    it('Shows no current-game rows when the user has none', () => {
      cy.get('[data-cy=current-game-list-item]').should('not.exist');
      cy.get('[data-cy=text-if-no-game]').should('contain', 'No Games to Join');
    });

    it('Shows an in-progress game, continues into it, and disables archiving while it is active', function () {
      // A real game, so /game/:id has gamestates to load
      cy.setupGameAsP0(true);
      cy.get('@gameId').then((gameId) => {
        cy.vueRoute('/');
        cy.get('[data-cy=current-game-list-item]').should('have.length', 1);
        cy.get('[data-cy=current-game-list-item-name]').should('contain', 'Test Game');
        // Just-played games are not archivable
        cy.get(`[data-cy-archive-game=${gameId}]`).should('be.disabled');
        cy.get(`[data-cy-continue-game=${gameId}]`).click();
        cy.url().should('include', `/game/${gameId}`);
        cy.get('#player-hand-cards .player-card').should('have.length', 5);
      });
    });

    it('Shows the opponent and archives a dormant casual game', function () {
      cy.loadFinishedGameFixtures([
        {
          name: 'Abandoned Game',
          status: GameStatus.STARTED,
          isRanked: false,
          p0: this.myUserId,
          p1: this.opponentId,
          updatedAt: dormant(),
        },
      ]);
      cy.visit('/');
      cy.get('[data-cy=current-game-list-item]').should('have.length', 1);
      cy.get('[data-cy=current-game-list-item-opponent]').should('contain', opponentOne.username);
      cy.get('[data-cy-archive-game]').should('not.be.disabled')
        .click();
      cy.get('[data-cy=current-game-list-item]').should('not.exist');
      // Still gone after a reload
      cy.visit('/');
      cy.get('[data-cy=current-game-list-item]').should('not.exist');
    });

    it('Excludes archived games from the spectate list', function () {
      cy.loadFinishedGameFixtures([
        {
          name: 'Abandoned Game',
          status: GameStatus.STARTED,
          isRanked: false,
          p0: this.myUserId,
          p1: this.opponentId,
          updatedAt: dormant(),
        },
      ]);
      cy.visit('/');
      cy.get('[data-cy-archive-game]').click();
      cy.get('[data-cy=current-game-list-item]').should('not.exist');
      cy.get('[data-cy-game-list-selector=spectate]').click();
      cy.get('[data-cy=no-spectate-game-text]').should('be.visible');
    });

    describe('Archive tooltip', () => {
      /**
       * The tooltip directive binds to the span wrapping the archive button, not the button itself:
       * a disabled v-btn is <button disabled> with pointer-events:none, so a real pointer never
       * reaches it. Hover the wrapper here rather than the button -- triggering the button directly
       * would pass even if the tooltip were mis-bound and users could never see it.
       */
      const hoverArchive = (gameName) =>
        cy.contains('[data-cy=current-game-list-item]', gameName)
          .find('[data-cy-archive-game]')
          .parent()
          .trigger('mouseenter');

      it('Names the action when archiving is available', function () {
        cy.loadFinishedGameFixtures([
          {
            name: 'Dormant Casual',
            status: GameStatus.STARTED,
            isRanked: false,
            p0: this.myUserId,
            p1: this.opponentId,
            updatedAt: dormant(),
          },
        ]);
        cy.visit('/');
        hoverArchive('Dormant Casual');
        cy.get('.v-tooltip').should('be.visible')
          .and('contain', 'Archive');
      });

      it('Explains the block when archiving is disabled', function () {
        cy.loadFinishedGameFixtures([
          {
            name: 'Still Active',
            status: GameStatus.STARTED,
            isRanked: false,
            p0: this.myUserId,
            p1: this.opponentId,
          },
        ]);
        cy.visit('/');
        cy.contains('[data-cy=current-game-list-item]', 'Still Active')
          .find('[data-cy-archive-game]')
          .should('be.disabled')
          .should('have.css', 'pointer-events', 'none');
        hoverArchive('Still Active');
        cy.get('.v-tooltip').should('be.visible')
          .and('contain', 'This game is still active and cannot be archived yet.');
      });
    });

    describe('Ranked games', () => {
      /**
       * Season started 10 days ago, so the current week began 3 days ago: a game created an hour
       * ago falls inside it, while one created 5 days ago belongs to the previous week.
       */
      function loadCurrentSeason() {
        cy.loadSeasonFixture([
          {
            name: 'Current Season',
            startTime: dayjs.utc().subtract(10, 'day')
              .toDate(),
            endTime: dayjs.utc().add(20, 'day')
              .toDate(),
          },
        ]);
      }

      it('Cannot archive a ranked game from the current season week', function () {
        loadCurrentSeason();
        cy.loadFinishedGameFixtures([
          {
            name: 'This Week Ranked',
            status: GameStatus.STARTED,
            isRanked: true,
            p0: this.myUserId,
            p1: this.opponentId,
            createdAt: dayjs.utc().subtract(1, 'hour')
              .toDate(),
            updatedAt: dormant(),
          },
        ]);
        cy.visit('/');
        cy.get('[data-cy=current-game-list-item]').should('have.length', 1);
        cy.get('[data-cy-archive-game]').should('be.disabled');
      });

      it('Can archive a ranked game from a previous season week', function () {
        loadCurrentSeason();
        cy.loadFinishedGameFixtures([
          {
            name: 'Last Week Ranked',
            status: GameStatus.STARTED,
            isRanked: true,
            p0: this.myUserId,
            p1: this.opponentId,
            createdAt: dayjs.utc().subtract(5, 'day')
              .toDate(),
            updatedAt: dormant(),
          },
        ]);
        cy.visit('/');
        cy.get('[data-cy-archive-game]').should('not.be.disabled')
          .click();
        cy.get('[data-cy=current-game-list-item]').should('not.exist');
      });
    });

    /**
     * inGameEvents.js can't translate (no component, so no useI18n) -- it hands Home the i18n key
     * via query.error and Home's $route watcher translates it. This pins that contract, so renaming
     * the key can't silently reduce the message to a raw dotted string.
     */
    it('Translates the archived-game message handed over by the socket handler', () => {
      cy.vueRoute('/?gameId=1&error=home.snackbar.gameArchived');
      assertSnackbar('Your opponent archived this game.');
      cy.url().should('not.contain', 'error=');
    });

    it('Forbids archiving a game the requester is not playing in', function () {
      // A started game between two other players; the helper expects them to already exist
      cy.signupOpponent(playerOne);
      cy.signupOpponent(playerTwo);
      setupGameBetweenTwoUnseenPlayers('notMine', false);
      cy.vueRoute('/');
      // Never listed for a user who isn't in it
      cy.get('[data-cy=current-game-list-item]').should('not.exist');
      cy.get('@notMineGameId').then((gameId) => {
        cy.window()
          .its('cuttle.gameListStore')
          .then((store) =>
            store.requestArchiveGame(gameId).then(
              () => {
                throw new Error('Expected archiving another players game to be rejected');
              },
              (err) => {
                expect(err.message).to.eq('home.error.forbidden');
              },
            ),
          );
      });
    });
  });

  it('Joins a game that already has one player', () => {
    /**
     * Set up:
     * Create game, sign up one other user and subscribe them to the game
     */
    cy.createGamePlayer({ gameName: 'Test Game', isRanked: false }).then((gameData) => {
      // Sign up new user and subscribe them to game
      cy.signupOpponent(opponentOne);
      cy.subscribeOpponent(gameData.gameId);
      // Our user then joins through UI
      cy.get('[data-cy=game-list-item]').contains('button.v-btn', 'Join Casual')
        .click();
      // Should have redirected to lobby page and updated store
      cy.location('pathname').should('contain', '/lobby');
      cy.window()
        .its('cuttle.gameStore')
        .then((store) => {
          // expect(gameState.gameId).to.not.eq(null);
          assertSuccessfulJoin(store);
        });
    });
  });

  it('Disables join when a game becomes full', () => {
    /**
     * Set up:
     * Create game, sign up two other users, subscribe them to the game
     */
    cy.createGamePlayer({ gameName: 'Test Game', isRanked: false }).then((gameData) => {
      // Test that JOIN button starts enabled
      cy.contains('button.v-btn', 'Join Casual').should('not.be.disabled');
      // Sign up 2 users and subscribe them to game
      cy.signupOpponent(opponentOne);
      cy.subscribeOpponent(gameData.gameId);
      cy.signupOpponent(opponentTwo);
      cy.subscribeOpponent(gameData.gameId);

      // Test that join button is now disabled
      cy.contains('[data-cy-join-game]', 'Join Casual').should('be.disabled');

      // Manually re-enable join button to confirm backend rejects request
      cy.window()
        .its('cuttle.gameListStore')
        .then((store) => store.otherLeftGame(gameData.gameId, 1));
      cy.contains('[data-cy-join-game]', 'Join Casual')
        .should('not.be.disabled')
        .click()
        .should('be.disabled');

      assertSnackbar(SnackBarError.GAME_IS_FULL, 'error');
    });
  });

  it('Re-enable join when a user leaves a full lobby', () => {
    /**
     * Set up:
     * Create game, sign up two other users, subscribe them to the game, leave one user
     */
    cy.createGamePlayer({ gameName: 'Test Game', isRanked: false }).then((gameData) => {
      // Test that JOIN button starts enabled
      cy.contains('button.v-btn', 'Join Casual').should('not.be.disabled');
      // Sign up 2 users and subscribe them to game
      cy.signupOpponent(opponentOne);
      cy.subscribeOpponent(gameData.gameId);
      cy.signupOpponent(opponentTwo);
      cy.subscribeOpponent(gameData.gameId);

      // Test that join button is now disabled
      cy.contains('[data-cy-join-game]', 'Join Casual').should('be.disabled');

      cy.leaveLobbyOpponent(gameData.gameId);
      cy.contains('[data-cy-join-game]', 'Join Casual').should('not.be.disabled');
    });
  });

  it('Redirects to game URL when hitting spectate as a player', function () {
    cy.signupOpponent(opponentOne);
    cy.setupGameAsP1(true);
    cy.vueRoute('/');
    cy.get('[data-cy-game-list-selector=spectate]').click();
    cy.get('@gameId').then((gameId) => {
      cy.get(`[data-cy-join-game=${gameId}]`).click();
      cy.url().should('include', `/game/${gameId}`);
    });
  });

  it('Refreshes the game list when socket reconnects', () => {
    cy.get('[data-cy=text-if-no-game]').should('be.visible');
    // Disconnect the socket
    cy.window()
      .its('cuttle.authStore')
      .then((store) => store.disconnectSocket());

    // Create a game as an opponent while disconnected
    cy.signupOpponent(opponentOne);
    cy.createGameOpponent('Opponent Game').then(({ gameId }) => {
      // At this point, the game list should not update because we're disconnected

      // Reconnect the socket
      cy.window()
        .its('cuttle.authStore')
        .then((store) => store.reconnectSocket());

      // Wait for the game list to refresh and show the new game
      cy.contains(`[data-cy-join-game=${gameId}]`, 'Join Casual').should('exist');
    });
  });

  describe('Spectating games', () => {
    it('Switches tabs when navigating between / and /spectate-list', () => {
      cy.get('[data-cy=text-if-no-game]').should('be.visible');
      cy.vueRoute('/spectate-list');
      cy.get('[data-cy=no-spectate-game-text]').should('be.visible');
      cy.vueRoute('/');
      cy.location('pathname').should('eq', '/');
      cy.get('[data-cy=text-if-no-game]').should('be.visible');
    });

    it('Spectates a game', () => {
      cy.createGamePlayer({ gameName: 'Test Game', isRanked: false }).then(({ gameId }) => {
        // Test that JOIN button starts enabled
        cy.contains(`[data-cy-join-game=${gameId}]`, 'Join Casual').should('not.be.disabled');
        // Sign up 2 users and subscribe them to game
        cy.signupOpponent(playerOne);
        cy.subscribeOpponent(gameId);
        // Opponents start game, it appears as spectatable
        cy.readyOpponent(gameId);
        cy.signupOpponent(playerTwo);
        cy.subscribeOpponent(gameId, 1);
        cy.contains(`[data-cy-join-game=${gameId}]`, 'Join Casual').should('be.disabled');

        // Switch to spectate tab
        cy.get('[data-cy-game-list-selector=spectate]').click();
        cy.get('[data-cy=no-spectate-game-text]').should('contain', 'No Games Available to Spectate');

        // The other game starts -- should now appear in spectate list
        cy.readyOpponent(gameId);
        cy.get(`[data-cy-spectate-game=${gameId}]`).click();

        cy.url().should('include', '/spectate/');
        cy.window()
          .its('cuttle.gameStore')
          .then((store) => {
            expect(store.id).to.not.eq(null);
          });
      });
    });

    it('Does not show open or completed games in spectate tab', () => {
      cy.signupOpponent(playerOne);
      cy.createGameOpponent('Game Created before page visit');
      cy.visit('/');
      cy.get('[data-cy-join-game]').should('have.length', 1);
      cy.createGameOpponent('Game Created after page visit');
      cy.get('[data-cy-join-game]').should('have.length', 2);

      // Switch to spectate tab -- no games available to spectate
      cy.get('[data-cy-game-list-selector=spectate]').click();
      cy.get('[data-cy=no-spectate-game-text]').should('contain', 'No Games Available to Spectate');
      cy.get('[data-cy-spectate-game]').should('have.length', 0);

      // New game is created, started, and finished
      cy.createGameOpponent('Game completed without being spectated').then(({ gameId }) => {
        cy.subscribeOpponent(gameId);
        cy.readyOpponent(gameId);
        // Second player signs up, joins, readies
        cy.signupOpponent(playerTwo);
        cy.subscribeOpponent(gameId);
        cy.readyOpponent(gameId);

        // Game appears as spectatable
        cy.get(`[data-cy-spectate-game=${gameId}]`).should('be.visible')
          .and('not.be.disabled');
        // Game finishes -- Can no longer spectate
        cy.concedeOpponent(gameId);
        cy.get(`[data-cy-spectate-game=${gameId}]`).should('be.disabled');
      });

      // Create another game
      // New game is created, started, and finished
      cy.createGameOpponent('2nd Game completed without being spectated').then(({ gameId }) => {
        cy.recoverSessionOpponent(playerOne);
        cy.subscribeOpponent(gameId);
        cy.readyOpponent(gameId);

        cy.recoverSessionOpponent(playerTwo);
        cy.subscribeOpponent(gameId);
        cy.readyOpponent(gameId);

        // Game appears as spectatable
        cy.get(`[data-cy-spectate-game=${gameId}]`)
          .scrollIntoView()
          .should('be.visible')
          .and('not.be.disabled');
        // Disconnect the socket then finish the game -- UI misses the update
        cy.window()
          .its('cuttle.authStore')
          .then((store) => store.disconnectSocket());
        cy.concedeOpponent(gameId);
        cy.window()
          .its('cuttle.authStore')
          .then((store) => store.reconnectSocket());
        cy.get(`[data-cy-spectate-game=${gameId}]`).click();
        cy.url().should('contain', `/spectate/${gameId}?gameStateIndex=-1`);
        cy.get('[data-player-hand-card]').should('have.length', 5);

        cy.vueRoute('/spectate-list');
        cy.get('[data-cy=no-spectate-game-text]').should('contain', 'No Games Available to Spectate');
      });
    });

    it('Shows ongoing games as available to spectate when user navigates to home page', () => {
      cy.signupOpponent(playerOne);
      cy.createGameOpponent('Spectatable game').then(({ gameId }) => {
        cy.subscribeOpponent(gameId);
        cy.readyOpponent(gameId);

        cy.signupOpponent(playerTwo);
        cy.subscribeOpponent(gameId);
        cy.readyOpponent(gameId);

        // Navigate to homepage
        cy.visit('/');
        // No open games appear
        cy.contains('[data-cy-join-game]', 'Join Casual').should('not.exist');
        // Existing game is available to spectate
        cy.wait(500);
        cy.get('[data-cy-game-list-selector=spectate]').click();
        cy.reload();
        cy.get(`[data-cy-spectate-game=${gameId}]`).click();
      });
    });

    it('Disables spectate button if on home view before game finishes', () => {
      cy.signupOpponent(playerOne);
      cy.signupOpponent(playerTwo);

      cy.get('[data-cy-game-list-selector=spectate]').click();

      // Finished by conceded
      cy.log('Setup game end by conceding');
      setupGameBetweenTwoUnseenPlayers('conceded');
      cy.get('@concededGameId').then((concededGameId) => {
        cy.concedeOpponent(concededGameId);
        cy.get(`[data-cy-spectate-game=${concededGameId}]`).should('be.disabled');
      });
      cy.log('Game ended by conceding - successfully disabled spectate button');

      // Navigate to homepage and select spectate tab
      cy.reload();
      cy.url().should('include', '/spectate-list');

      // Finished by stalemate
      cy.log('Setup game end by stalemate');
      setupGameBetweenTwoUnseenPlayers('stalemate');

      // make sure button is still enabled after 1 person stalemates
      cy.get('@stalemateGameId').then(function (stalemateGameId) {
        cy.stalemateOpponent(stalemateGameId);
        cy.recoverSessionOpponent(playerOne);
        cy.get(`[data-cy-spectate-game=${stalemateGameId}]`).should('be.not.disabled');
        cy.acceptStalemateOpponent(stalemateGameId);
        cy.get(`[data-cy-spectate-game=${stalemateGameId}]`).should('be.disabled');
        cy.log('Game ended by stalemate - successfully disabled spectate button');
      });

      cy.reload();
      cy.url().should('include', '/spectate-list');

      // Finished by pass
      cy.log('Setup game end by passing');
      cy.setupGameAsSpectator();
      cy.loadGameFixture(0, {
        p0Hand: [ Card.SEVEN_OF_CLUBS ],
        p0Points: [ Card.SEVEN_OF_DIAMONDS, Card.SEVEN_OF_HEARTS ],
        p0FaceCards: [],
        p1Hand: [],
        p1Points: [],
        p1FaceCards: [],
        deck: [],
        topCard: Card.ACE_OF_CLUBS,
        secondCard: Card.FOUR_OF_HEARTS,
      });
      // Draw last two card, both players pass until stalemate
      assertDeckCount(2);
      cy.recoverSessionOpponent(playerOne);
      cy.drawCardOpponent();
      assertDeckCount(1);
      cy.recoverSessionOpponent(playerTwo);
      cy.drawCardOpponent();
      assertDeckCount(0);
      cy.recoverSessionOpponent(playerOne);
      cy.passOpponent();
      cy.get('#history').should('contain', `${playerOne.username} passed`);
      cy.recoverSessionOpponent(playerTwo);
      cy.passOpponent();
      cy.get('#history').should('contain', `${playerTwo.username} passed`);
      cy.recoverSessionOpponent({ username: myUser.username, password: myUser.password });
      cy.vueRoute('/');
      cy.get('[data-cy-game-list-selector=spectate]').click();
      cy.get(`[data-cy-spectate-game]`).should('be.not.disabled');
      cy.recoverSessionOpponent(playerOne);
      cy.passOpponent();
      cy.get(`[data-cy-spectate-game]`).should('be.disabled');
      cy.log('Game ended by passing - successfully disabled spectate button');

      // Finished by P0 Victory
      cy.log('Setup game end by P0 victory');
      cy.setupGameAsSpectator();
      cy.loadGameFixture(0, {
        p0Hand: [ Card.EIGHT_OF_SPADES ],
        p0Points: [ Card.SEVEN_OF_SPADES, Card.SEVEN_OF_HEARTS ],
        p0FaceCards: [],
        p1Hand: [ Card.EIGHT_OF_HEARTS ],
        p1Points: [ Card.SEVEN_OF_DIAMONDS, Card.SEVEN_OF_CLUBS ],
        p1FaceCards: [],
      });
      cy.recoverSessionOpponent(playerOne);
      cy.vueRoute('/');
      cy.get('[data-cy-game-list-selector=spectate]').click();
      cy.get(`[data-cy-spectate-game]`).should('be.not.disabled');
      cy.playPointsSpectator(Card.EIGHT_OF_SPADES);
      cy.get(`[data-cy-spectate-game]`).should('be.disabled');
      cy.log('Game ended by P0 Victory - successfully disabled spectate button');

      // Finished by P1 Victory
      cy.log('Setup game end by P1 victory');
      cy.setupGameAsSpectator();
      cy.loadGameFixture(0, {
        p0Hand: [ Card.EIGHT_OF_SPADES ],
        p0Points: [ Card.SEVEN_OF_SPADES, Card.SEVEN_OF_HEARTS ],
        p0FaceCards: [],
        p1Hand: [ Card.EIGHT_OF_HEARTS ],
        p1Points: [ Card.SEVEN_OF_DIAMONDS, Card.SEVEN_OF_CLUBS ],
        p1FaceCards: [],
      });
      cy.recoverSessionOpponent(playerOne);
      cy.drawCardOpponent();
      cy.recoverSessionOpponent(playerTwo);
      cy.vueRoute('/');
      cy.get('[data-cy-game-list-selector=spectate]').click();
      cy.get(`[data-cy-spectate-game]`).should('be.not.disabled');
      cy.playPointsSpectator(Card.EIGHT_OF_HEARTS);
      cy.get(`[data-cy-spectate-game]`).should('be.disabled');
      cy.log('Game ended by P1 Victory - successfully disabled spectate button');
    });
  });
});

describe('Home - Create Game', () => {
  beforeEach(setup);

  it('Saves ranked setting between sessions', () => {
    cy.clearLocalStorage();
    cy.get('[data-cy=create-game-btn]').click();
    cy.get('[data-cy=create-game-dialog]').should('be.visible');

    cy.toggleInput('[data-cy=create-game-ranked-switch]');

    cy.get('[data-cy=ranked-info-button]').should('exist');

    // Reload to get a fresh session so we use localStorage
    cy.reload();

    // Should stay checked
    cy.get('[data-cy=create-game-btn]').click();
    cy.get('[data-cy=create-game-dialog]').should('be.visible');

    cy.toggleInput('[data-cy=create-game-ranked-switch]', true);

    // Reload to get a fresh session so we use localStorage
    cy.reload();

    // Should stay unchecked
    cy.get('[data-cy=create-game-btn]').click();
    cy.get('[data-cy=create-game-dialog]').should('be.visible');
    cy.get('[data-cy=create-game-ranked-switch]').should('not.be.checked');
  });
  it('Rejects game creation if gamename contains profanity', () => {
    cy.get('[data-cy=create-game-btn]').click();
    cy.get('[data-cy=create-game-dialog]')
      .should('be.visible')
      .find('[data-cy=game-name-input]')
      .should('be.visible')
      .type('shitGame');
    cy.get('[data-cy=submit-create-game]').should('be.visible')
      .click();
    assertSnackbar('Please use respectful language', 'error');
  });
  it('Creates a new game by hitting enter in text field', () => {
    cy.get('[data-cy=create-game-btn]').click();
    cy.get('[data-cy=create-game-dialog]')
      .should('be.visible')
      .find('[data-cy=game-name-input]')
      .should('be.visible')
      .type('test game{enter}');

    cy.window()
      .its('cuttle.gameStore')
      .then((store) => {
        assertSuccessfulJoin(store);
      });

    cy.vueRoute('/');

    cy.get('[data-cy=game-list-item]')
      .should('have.length', 1)
      .should('include.text', 'test game')
      .should('include.text', `vs ${myUser.username}`);

    // Test store
    cy.window()
      .its('cuttle.gameListStore.openGames')
      .then((games) => {
        expect(games.length).to.eq(1, 'Expect exactly 1 game in store');
        expect(games[0].players).to.have.length(1, 'Expect 1 player in game in store');
        expect(games[0].status).to.eq(GameStatus.CREATED, 'Expect game to have status CREATED');
      });
  });

  it('Creates a new unranked game by hitting the submit button', () => {
    cy.get('[data-cy=create-game-btn]').click();
    cy.get('[data-cy=create-game-dialog]')
      .should('be.visible')
      .find('[data-cy=game-name-input]')
      .should('be.visible')
      .type('test game');
    cy.get('[data-cy=submit-create-game]').should('be.visible')
      .click();

    cy.get('[data-cy=create-game-dialog]').should('not.exist');

    cy.location('pathname').should('contain', '/lobby');
    cy.window()
      .its('cuttle.gameStore')
      .then((store) => {
        assertSuccessfulJoin(store);
      });

    cy.vueRoute('/');

    // Test DOM
    cy.get('[data-cy=game-list-item]')
      .should('have.length', 1)
      .should('include.text', 'test game')
      .should('include.text', `vs ${myUser.username}`);
    // Test store
    cy.window()
      .its('cuttle.gameListStore.openGames')
      .then((games) => {
        expect(games.length).to.eq(1, 'Expect exactly 1 game in store');
        expect(games[0].players).to.have.length(1, 'Expect 1 player in game in store');
        expect(games[0].status).to.eq(GameStatus.CREATED, 'Expect game to have status CREATED');
        expect(games[0].isRanked).to.eq(false, 'Expect game to be ranked');
      });
  });

  it('Creates a new ranked game', () => {
    cy.get('[data-cy=create-game-btn]').click();
    cy.get('[data-cy=create-game-dialog]')
      .should('be.visible')
      .find('[data-cy=game-name-input]')
      .should('be.visible')
      .type('test game');

    cy.toggleInput('[data-cy=create-game-ranked-switch]');

    cy.get('[data-cy=submit-create-game]').should('be.visible')
      .click();

    cy.location('pathname').should('contain', '/lobby');
    cy.window()
      .its('cuttle.gameStore')
      .then((store) => {
        assertSuccessfulJoin(store);
      });

    cy.vueRoute('/');

    // Test DOM
    cy.get('[data-cy=game-list-item]')
      .should('have.length', 1)
      .should('include.text', 'test game')
      .should('include.text', `vs ${myUser.username}`);

    // Test store
    cy.window()
      .its('cuttle.gameListStore.openGames')
      .then((games) => {
        expect(games.length).to.eq(1, 'Expect exactly 1 game in store');
        expect(games[0].players).to.have.length(1, 'Expect 1 player in game in store');
        expect(games[0].status).to.eq(GameStatus.CREATED, 'Expect game to have status CREATED');
        expect(games[0].isRanked).to.eq(true, 'Expect game to be ranked');
      });
  });

  it('Defaults to 1v1 and turns ranked off and back on with the player count', () => {
    cy.clearLocalStorage();
    cy.get('[data-cy=create-game-btn]').click();
    cy.get('[data-cy=create-game-dialog]').should('be.visible');

    cy.get('[data-cy=player-count-2] input').should('be.checked');
    cy.get('[data-cy=player-count-3] input').should('not.be.checked');
    cy.get('[data-cy=create-game-ranked-switch] input').should('not.be.disabled');
    cy.get('[data-cy=create-game-ranked-switch]').should('not.contain', 'Only 1v1 matches can be ranked');

    cy.toggleInput('[data-cy=create-game-ranked-switch]');

    // Choosing three players turns ranked off, disables it, and says why
    cy.get('[data-cy=player-count-3] input').click({ force: true });
    cy.get('[data-cy=create-game-ranked-switch] input').should('be.disabled')
      .and('not.be.checked');
    cy.get('[data-cy=create-game-ranked-switch]').should('contain', 'Only 1v1 matches can be ranked');

    // Back to 1v1 re-enables ranked, still off
    cy.get('[data-cy=player-count-2] input').click({ force: true });
    cy.get('[data-cy=create-game-ranked-switch] input').should('not.be.disabled')
      .and('not.be.checked');
    cy.get('[data-cy=create-game-ranked-switch]').should('not.contain', 'Only 1v1 matches can be ranked');

    // The saved preference is the player's last flip, not the forced off
    cy.reload();
    cy.get('[data-cy=create-game-btn]').click();
    cy.get('[data-cy=create-game-ranked-switch] input').should('be.checked');
  });

  it('Creates a new three-player game', () => {
    cy.get('[data-cy=create-game-btn]').click();
    cy.get('[data-cy=create-game-dialog]')
      .should('be.visible')
      .find('[data-cy=game-name-input]')
      .should('be.visible')
      .type('cutthroat game');
    cy.get('[data-cy=player-count-3] input').click({ force: true });
    cy.get('[data-cy=submit-create-game]').click();

    cy.location('pathname').should('contain', '/lobby');
    cy.get('[data-cy=lobby-cutthroat]').should('be.visible');

    cy.vueRoute('/');

    cy.get('[data-cy=game-list-item]')
      .should('have.length', 1)
      .should('include.text', 'cutthroat game')
      .should('include.text', `vs ${myUser.username}`);
    cy.window()
      .its('cuttle.gameListStore.openGames')
      .then((games) => {
        expect(games.length).to.eq(1, 'Expect exactly 1 game in store');
        expect(games[0].ruleSet.playerCount).to.eq(3, 'Expect a three-player game');
        expect(games[0].isRanked).to.eq(false, 'Expect game to be casual');
      });
  });

  it('Limits the length of the game name for new ranked game', () => {
    cy.get('[data-cy=create-game-btn]').click();
    cy.get('[data-cy=create-game-dialog]')
      .should('be.visible')
      .find('[data-cy=game-name-input]')
      .should('be.visible')
      .type('This game name needs to be more than 50 characters in length');

    cy.get('[data-cy=create-game-ranked-switch]')
      .should('not.be.checked')
      .find('.v-selection-control__input input')
      .click({ force: true }) // Force to click hidden input inside switch
      .should('be.checked');

    cy.get('[data-cy=submit-create-game]').should('be.visible')
      .click();
    assertSnackbar('Game name cannot exceed 50 characters', 'error');
  });

  it('Cancels create game dialog', () => {
    cy.get('[data-cy=create-game-btn]').click();
    cy.get('[data-cy=create-game-dialog]')
      .should('be.visible')
      .find('[data-cy=game-name-input]')
      .should('be.visible')
      .type('test game');
    cy.get('[data-cy=cancel-create-game]').should('be.visible')
      .click();
    // Game name should be empty
    cy.get('[data-cy=create-game-btn]').click();
    cy.get('[data-cy=create-game-dialog]')
      .should('be.visible')
      .find('[data-cy=game-name-input]')
      .should('not.contain', 'test game');
  });

  it('Shows a readable error when an AI game cannot be created', () => {
    cy.window()
      .its('cuttle.gameListStore')
      .then((store) => {
        cy.stub(store, 'requestCreateAIGame').rejects(new Error('Could not create new vs AI game'));
      });

    cy.get('[data-cy=create-ai-game]').click();
    cy.get('[data-cy=global-snackbar]').should('not.contain', 'Error:');
    assertSnackbar('Failed to start a game against the AI', 'error');
  });

  it('Does not create game without game name', () => {
    cy.get('[data-cy=create-game-btn]').click();
    cy.get('[data-cy=submit-create-game]').should('be.visible')
      .click();
    // Test DOM
    cy.get('[data-cy=game-list-item]').should('have.length', 0); // No games appear
    // Test Store
    cy.window()
      .its('cuttle.gameStore')
      .then((store) => {
        expect(store.gameId).to.eq(undefined, 'Store game should not have id');
      });
    cy.window()
      .its('cuttle.gameListStore')
      .then((store) => {
        expect(store.openGames.length).to.eq(0, 'Game list should be empty in store, but is not');
      });
    assertSnackbar('Game name cannot be blank', 'error');
  });

  it('Removes a game when both players are ready', () => {
    cy.createGamePlayer({ gameName: 'Test Game', isRanked: false }).then((gameData) => {
      // Sign up 2 users and subscribe them to game
      cy.signupOpponent(opponentOne);
      cy.subscribeOpponent(gameData.gameId);
      cy.readyOpponent(gameData.gameId);

      // The game should exist
      cy.get('[data-cy=game-list-item]').should('have.length', 1);

      cy.signupOpponent(opponentTwo);
      cy.subscribeOpponent(gameData.gameId);

      // The game should still be there after the second player joins
      cy.get('[data-cy=game-list-item]').should('have.length', 1);

      cy.readyOpponent(gameData.gameId);

      // The game should go away after the ready
      cy.get('[data-cy=game-list-item]').should('have.length', 0);
    });
  });
});

describe('Email Preference Dialog', () => {
  beforeEach(() => {
    cy.wipeDatabase();
    cy.visit('/');
    // Undo the global pre-load seed (support/index.js) so the email prompt can appear.
    // cy.vueRoute is SPA nav (no reload), so removing the flag here sticks until the dialog mounts
    cy.window().then((win) => win.localStorage.removeItem(LS_EMAIL_PROMPT_DISMISSED));
    cy.signupPlayer(myUser);
  });

  it('Explains the email prompt and stays dismissed after No Thanks', () => {
    cy.vueRoute('/');
    cy.get('[data-cy=email-preference-dialog]').should('be.visible');
    cy.get('[data-cy=email-preference-explanation]').should('contain', 'forgotten password');

    cy.get('[data-cy=email-preference-dismiss]').click();
    cy.get('[data-cy=email-preference-dialog]').should('not.exist');
    cy.window().then((win) => {
      expect(win.localStorage.getItem(LS_EMAIL_PROMPT_DISMISSED)).to.eq('true');
    });

    cy.vueRoute('/rules');
    cy.vueRoute('/');
    cy.contains('h1', 'Game Finder');
    cy.get('[data-cy=email-preference-dialog]').should('not.exist');
  });

  it('Sends a code and verifies the email', () => {
    cy.intercept('POST', '/api/user/email/request-code', { statusCode: 200, body: {} }).as('requestCode');
    cy.intercept('POST', '/api/user/email/verify', {
      statusCode: 200,
      body: { email: 'me@example.com', promotional: true },
    }).as('verify');
    cy.vueRoute('/');

    cy.get('[data-cy=email-preference-send-code]').should('be.disabled');
    cy.get('[data-cy=email-preference-input] input').type('Me@Example.com');
    cy.get('[data-cy=email-preference-promotional] input').check();
    cy.get('[data-cy=email-preference-send-code]').click();
    cy.wait('@requestCode').its('request.body')
      .should('deep.equal', { email: 'Me@Example.com', promotional: true });

    cy.get('[data-cy=email-preference-verify]').should('be.disabled');
    cy.get('[data-cy=email-preference-resend]').should('be.disabled');
    cy.get('[data-cy=email-preference-code] input').filter(':visible')
      .each(($input, i) => {
        cy.wrap($input).type(`${i + 1}`);
      });
    cy.get('[data-cy=email-preference-verify]').click();
    cy.wait('@verify').its('request.body')
      .should('deep.equal', { code: '123456' });

    cy.get('[data-cy=email-preference-dialog]').should('not.exist');
    assertSnackbar('Your email has been saved', 'success');
  });

  it('Locks the form while sending and shows the address the code went to', () => {
    cy.intercept('POST', '/api/user/email/request-code', { statusCode: 200, body: {}, delay: 1000 })
      .as('requestCode');
    cy.vueRoute('/');

    cy.get('[data-cy=email-preference-input] input').type('sent@example.com');
    cy.get('[data-cy=email-preference-send-code]').click();
    cy.get('[data-cy=email-preference-input] input').should('be.disabled');
    cy.get('[data-cy=email-preference-promotional] input').should('be.disabled');
    cy.wait('@requestCode');

    cy.get('[data-cy=email-preference-dialog]').should('contain', 'sent@example.com');
  });

  it('Keeps Send Code disabled during the cooldown after going back', () => {
    cy.intercept('POST', '/api/user/email/request-code', { statusCode: 200, body: { retryAfter: 120 } });
    cy.vueRoute('/');

    cy.get('[data-cy=email-preference-input] input').type('typo@example.com');
    cy.get('[data-cy=email-preference-send-code]').click();
    cy.get('[data-cy=email-preference-resend]').should('be.disabled')
      .and('contain', '1:5');

    // Going back to fix the address shows the same countdown on Send Code
    cy.get('[data-cy=email-preference-back]').click();
    cy.get('[data-cy=email-preference-send-code]').should('be.disabled')
      .and('contain', '1:5');
  });

  it('Shows an error when the email is already in use', () => {
    // A taken address only fails at verify, so requesting the code can't reveal it
    cy.intercept('POST', '/api/user/email/request-code', { statusCode: 200, body: {} });
    cy.intercept('POST', '/api/user/email/verify', {
      statusCode: 409,
      body: { message: 'emailPreference.error.emailTaken' },
    });
    cy.vueRoute('/');

    cy.get('[data-cy=email-preference-input] input').type('taken@example.com');
    cy.get('[data-cy=email-preference-send-code]').click();
    cy.get('[data-cy=email-preference-code] input').filter(':visible')
      .each(($input, i) => {
        cy.wrap($input).type(`${i + 1}`);
      });
    cy.get('[data-cy=email-preference-verify]').click();
    cy.get('[data-cy=email-preference-error]').should('contain', 'This email is already in use');
  });

  it('Waits for the announcement to close before prompting on reload', () => {
    cy.vueRoute('/');
    cy.get('[data-cy=email-preference-dialog]').should('be.visible');

    // Freeze only Date (timers stay real) inside the announcement's window, so the announcement
    // shows on reload even after it has ended in real time
    const insideAnnouncement = announcementData.startTime
      ? dayjs(announcementData.startTime).add(1, 'minute')
      : dayjs();
    cy.clock(insideAnnouncement.valueOf(), [ 'Date' ]);

    // Reload with neither dialog dismissed. Runs after the global seed in support/index.js
    cy.on('window:before:load', (win) => {
      win.localStorage.removeItem(LS_ANNOUNCEMENT);
      win.localStorage.removeItem(LS_EMAIL_PROMPT_DISMISSED);
    });
    cy.intercept('GET', '/api/user/status').as('status');
    cy.reload();
    cy.wait('@status');

    cy.get('[data-cy=announcement-dialog]').should('be.visible');
    cy.get('[data-cy=email-preference-dialog]').should('not.exist');

    cy.get('[data-cy=announcement-dialog-close]').click();
    cy.get('[data-cy=email-preference-dialog]').should('be.visible');
  });
});

describe('Home - Three-player games', () => {
  it('Marks a three-player lobby and lets a third player join', () => {
    setup();
    cy.signupOpponent(playerOne);
    cy.createGameOpponent('Cutthroat Game', false, 3).then(({ gameId }) => {
      cy.subscribeOpponent(gameId);
      cy.contains('[data-cy=game-list-item]', 'Cutthroat Game').should('contain', `vs ${playerOne.username}`);
      cy.get('[data-cy=game-list-item-cutthroat]').should('exist');

      // A two-player game would be full now; this one still has a seat
      cy.signupOpponent(playerTwo);
      cy.subscribeOpponent(gameId);
      cy.contains('[data-cy=game-list-item]', 'Cutthroat Game').should('contain', `${playerOne.username} vs ${playerTwo.username}`);
      cy.get(`[data-cy-join-game=${gameId}]`).should('not.be.disabled')
        .click();
      cy.location('pathname').should('contain', `/lobby/${gameId}`);
    });
  });

  it('Leaves two-player games unmarked', () => {
    setup();
    cy.createGamePlayer({ gameName: 'Two Player Game', isRanked: false });
    cy.contains('[data-cy=game-list-item]', 'Two Player Game').should('contain', 'Empty');
    cy.get('[data-cy=game-list-item-cutthroat]').should('not.exist');
  });

  it('Lists a three-player game for its third player, with both opponents', () => {
    cy.setupThreePlayerGame(2);
    cy.get('@gameId').then((gameId) => {
      cy.vueRoute('/');
      cy.get('[data-cy=current-game-list-item]').should('have.length', 1);
      cy.get('[data-cy=current-game-list-item-cutthroat]').should('exist');
      cy.get('[data-cy=current-game-list-item-opponent]')
        .should('contain', playerOne.username)
        .and('contain', playerTwo.username);
      cy.get(`[data-cy-continue-game=${gameId}]`).click();
      cy.url().should('include', `/game/${gameId}`);
    });
  });

  it('Marks a three-player game in the spectate list, live and after a reload', () => {
    setup();
    cy.get('[data-cy-game-list-selector=spectate]').click();
    cy.signupOpponent(playerOne);
    cy.createGameOpponent('Cutthroat Game', false, 3).then(({ gameId }) => {
      [ playerOne, playerTwo, opponentOne ].forEach((user, seat) => {
        if (seat > 0) {
          cy.signupOpponent(user);
        }
        cy.subscribeOpponent(gameId);
        cy.readyOpponent(gameId);
      });

      // Moved over from the open games when the last player readied
      cy.get(`[data-cy-spectate-game=${gameId}]`).should('not.be.disabled');
      cy.get('[data-cy=game-list-item-cutthroat]').should('exist');

      // Loaded from the API
      cy.visit('/');
      cy.get('[data-cy-game-list-selector=spectate]').click();
      cy.get('[data-cy=game-list-item-cutthroat]').should('exist');
      cy.get(`[data-cy-spectate-game=${gameId}]`).click();
      cy.url().should('include', `/spectate/${gameId}`);
    });
  });
});
