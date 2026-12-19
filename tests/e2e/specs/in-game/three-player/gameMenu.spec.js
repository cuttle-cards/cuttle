import { myUser, opponentOne, playerOne, playerTwo } from '../../../fixtures/userFixtures';
import GameStatus from '../../../../../utils/GameStatus.json';

function assertGoHomeMenu(goHomeSelector) {
  cy.get('#game-menu-activator').click();
  cy.get('#game-menu')
    .should('be.visible')
    .should('contain', 'Rules')
    .should('not.contain', 'Concede')
    .should('not.contain', 'Request Stalemate');
  cy.get('[data-cy=concede-initiate]').should('not.exist');
  cy.get('[data-cy=stalemate-initiate]').should('not.exist');
  cy.get(`[data-cy=${goHomeSelector}]`).should('be.visible');
}

describe('Three-player game menu', () => {
  it('Offers Go Home instead of Concede and Stalemate, and the game carries on after leaving it', () => {
    cy.setupThreePlayerGame(0);
    assertGoHomeMenu('go-home');
    cy.get('[data-cy=stop-spectating]').should('not.exist');

    cy.get('[data-cy=go-home]').click();
    cy.location('pathname').should('eq', '/');

    // Leaving changes nothing about the game
    cy.request('/api/test/game').then(({ body }) => {
      expect(body.length).to.eq(1);
      expect(body[0].status).to.eq(GameStatus.STARTED);
      expect(body[0].winner).to.not.be.ok;
    });

    // The player can get back to it from the current-games list
    cy.get('@gameId').then((gameId) => {
      cy.get('[data-cy=current-game-list-item]').should('have.length', 1);
      cy.get(`[data-cy-continue-game=${gameId}]`).click();
      cy.url().should('include', `/game/${gameId}`);
      cy.get('[data-cy=three-player-game-view]').should('be.visible');
      cy.get('[data-player-hand-card]').should('have.length', 5);
    });
  });

  it('Keeps a spectator on Stop Spectating', () => {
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
    cy.get('[data-cy=three-player-game-view]').should('be.visible');

    assertGoHomeMenu('stop-spectating');
    cy.get('[data-cy=go-home]').should('not.exist');

    cy.get('[data-cy=stop-spectating]').click();
    cy.location('pathname').should('eq', '/');
    cy.request('/api/test/spectator').then(({ body }) => {
      expect(body.length).to.eq(1);
      expect(body[0].spectator).to.eq(myUser.username);
      expect(body[0].activelySpectating).to.eq(false);
    });
  });
});

describe('Two-player game menu', () => {
  it('Still offers Concede and Stalemate, and no Go Home, to a player', () => {
    cy.setupGameAsP0();
    cy.get('#game-menu-activator').click();
    cy.get('[data-cy=concede-initiate]').should('be.visible');
    cy.get('[data-cy=stalemate-initiate]').should('be.visible');
    cy.get('[data-cy=go-home]').should('not.exist');
    cy.get('[data-cy=stop-spectating]').should('not.exist');
  });
});
