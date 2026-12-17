import { myUser, opponentOne, playerOne, playerTwo } from '../../../fixtures/userFixtures';

function assertThreePlayerBoard() {
  cy.get('[data-cy=three-player-game-view]').should('be.visible');
  cy.get('#game-view-wrapper').should('not.exist');
}

describe('Three-player game view', () => {
  [ 0, 1, 2 ].forEach((pNum) => {
    it(`Shows the three-player board, not the two-player one, from seat p${pNum}`, () => {
      cy.setupThreePlayerGame(pNum);
      assertThreePlayerBoard();
    });
  });

  it('Shows the three-player board to a spectator', () => {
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
      assertThreePlayerBoard();
    });
  });
});

describe('Two-player game view', () => {
  it('Shows the two-player board, not the three-player one', () => {
    cy.setupGameAsP0();
    cy.get('#game-view-wrapper').should('be.visible');
    cy.get('[data-cy=three-player-game-view]').should('not.exist');
  });
});
