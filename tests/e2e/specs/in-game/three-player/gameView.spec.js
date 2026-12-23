import { myUser, opponentOne, playerOne, playerTwo } from '../../../fixtures/userFixtures';

function assertThreePlayerBoard() {
  cy.get('[data-cy=three-player-game-view]').should('be.visible');
  cy.get('#game-view-wrapper').should('not.exist');
}

function assertNoBoard() {
  cy.get('[data-cy=three-player-game-view]').should('not.exist');
  cy.get('#game-view-wrapper').should('not.exist');
}

// Spectates a three-player game that the three opponent users have joined and readied
function spectateThreePlayerGame() {
  cy.wipeDatabase();
  cy.visit('/');
  cy.signupPlayer(myUser);
  cy.signupOpponent(playerOne);
  cy.createGameOpponent('Test Game', false, 3).then(({ gameId }) => {
    [ playerOne, playerTwo, opponentOne ].forEach((user, seat) => {
      if (seat > 0) {
        cy.signupOpponent(user);
      }
      cy.subscribeOpponent(gameId);
      cy.readyOpponent(gameId);
    });
    cy.vueRoute(`/spectate/${gameId}`);
  });
}

describe('Three-player game view', () => {
  [ 0, 1, 2 ].forEach((pNum) => {
    it(`Shows the three-player board, not the two-player one, from seat p${pNum}`, () => {
      cy.setupThreePlayerGame(pNum);
      assertThreePlayerBoard();
    });
  });

  it('Shows the three-player board to a spectator', () => {
    spectateThreePlayerGame();
    assertThreePlayerBoard();
  });

  it('Shows the unavailable view, not a board, once the store is emptied', () => {
    spectateThreePlayerGame();
    assertThreePlayerBoard();

    // Leaving as a spectator resets the store while the page is still on the game's route
    cy.window()
      .its('cuttle.gameStore')
      .then((store) => store.requestSpectateLeave());

    cy.get('[data-cy=unavailable-game-overlay]').should('be.visible');
    assertNoBoard();
  });

  it('Asks a player to log in again before showing the three-player board', () => {
    cy.setupThreePlayerGame(0);
    assertThreePlayerBoard();

    cy.clearCookies();
    cy.reload();
    cy.get('#reauthenticate-dialog').should('be.visible');
    assertNoBoard();

    cy.get('[data-cy=username]').click()
      .type(myUser.username);
    cy.get('[data-cy=password]').click()
      .type(myUser.password);
    cy.get('[data-cy=login]').click();
    assertThreePlayerBoard();
  });
});

describe('Two-player game view', () => {
  it('Shows the two-player board, not the three-player one', () => {
    cy.setupGameAsP0();
    cy.get('#game-view-wrapper').should('be.visible');
    cy.get('[data-cy=three-player-game-view]').should('not.exist');
  });
});
