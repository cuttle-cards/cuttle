import { myUser, playerOne, playerTwo } from '../../../fixtures/userFixtures';

// The page user creates a three-player game from the create game dialog
function createThreePlayerGameFromDialog() {
  cy.wipeDatabase();
  cy.visit('/');
  cy.signupPlayer(myUser);
  cy.signupOpponent(playerOne);
  cy.signupOpponent(playerTwo);
  cy.vueRoute('/');
  cy.get('[data-cy=create-game-btn]').click();
  cy.get('[data-cy=game-name-input]').type('Cutthroat Lobby');
  cy.get('[data-cy=player-count-3] input').click({ force: true });
  cy.get('[data-cy=submit-create-game]').click();
  cy.location('pathname').should('contain', '/lobby');
  cy.window()
    .its('cuttle.gameStore.id')
    .as('gameId');
}

function opponentJoins(user, gameId) {
  cy.recoverSessionOpponent(user);
  cy.subscribeOpponent(gameId);
}

function assertSeatReady(selector, ready) {
  cy.get(`[data-cy=${selector}]`)
    .find('[data-cy="lobby-card-container"]')
    .should(ready ? 'have.class' : 'not.have.class', 'ready');
}

describe('Three-player lobby', () => {
  beforeEach(createThreePlayerGameFromDialog);

  it('Shows every seat, its rules, and no ranked option', function () {
    cy.get('[data-cy=lobby-cutthroat]').should('be.visible')
      .and('contain', 'Cutthroat');
    // Only two-player games can be ranked, so there is no switch
    cy.get('[data-cy=edit-game-ranked-switch]').should('not.exist');
    cy.get('[data-cy=exit-button]').should('be.visible');
    cy.get('[data-cy=my-indicator]').should('contain', myUser.username);
    cy.contains('[data-cy=opponent-indicator-0]', 'Invite');
    cy.contains('[data-cy=opponent-indicator-1]', 'Invite');
    cy.get('[data-cy=opponent-indicator]').should('not.exist');

    // Seats fill clockwise from me, and an emptied seat shows Invite again
    opponentJoins(playerOne, this.gameId);
    cy.contains('[data-cy=opponent-indicator-0]', playerOne.username);
    cy.contains('[data-cy=opponent-indicator-1]', 'Invite');

    opponentJoins(playerTwo, this.gameId);
    cy.contains('[data-cy=opponent-indicator-0]', playerOne.username);
    cy.contains('[data-cy=opponent-indicator-1]', playerTwo.username);

    cy.leaveLobbyOpponent(this.gameId);
    cy.contains('[data-cy=opponent-indicator-0]', playerOne.username);
    cy.contains('[data-cy=opponent-indicator-1]', 'Invite');
  });

  it('Shows each seat readying, and starts once all three are ready', function () {
    opponentJoins(playerOne, this.gameId);
    opponentJoins(playerTwo, this.gameId);

    cy.readyOpponent(this.gameId);
    assertSeatReady('opponent-indicator-1', true);
    assertSeatReady('opponent-indicator-0', false);

    cy.recoverSessionOpponent(playerOne);
    cy.readyOpponent(this.gameId);
    assertSeatReady('opponent-indicator-0', true);

    // Two of three ready is not enough to start
    cy.location('pathname').should('contain', '/lobby');

    cy.get('[data-cy=ready-button]').click();
    cy.get('[data-cy=three-player-game-view]').should('exist');
    cy.get('[data-player-hand-card]').should('have.length', 5);
  });

  it('Fits the seats side by side with the buttons on screen on a phone', function () {
    opponentJoins(playerOne, this.gameId);
    opponentJoins(playerTwo, this.gameId);
    cy.contains('[data-cy=opponent-indicator-1]', playerTwo.username);

    // A phone's own width, then the wide, tall page it lays out when showing the desktop site
    [ [ 412, 780 ], [ 980, 1890 ] ].forEach(([ width, height ]) => {
      cy.viewport(width, height);
      cy.get('[data-cy=lobby-card-container]').should(($cards) => {
        expect($cards, 'one card per seat').to.have.length(3);
        const [ first, second, third ] = [ ...$cards ].map((card) => card.getBoundingClientRect());
        expect(first.left, 'first card starts on screen').to.be.at.least(0);
        expect(first.right, 'first and second cards do not overlap').to.be.at.most(second.left);
        expect(second.right, 'second and third cards do not overlap').to.be.at.most(third.left);
        expect(third.right, 'third card ends on screen').to.be.at.most(width);
        expect(second.top, 'second card shares the row').to.equal(first.top);
        expect(third.top, 'third card shares the row').to.equal(first.top);
      });
      cy.get('[data-cy=exit-button]').should(($button) => {
        expect($button[0].getBoundingClientRect().bottom, 'exit button is on screen').to.be.at.most(height);
      });
    });
  });
});

describe('Joining a three-player game from the home page', () => {
  it('Joins at 2 / 3 as the third seat, and the game starts once everyone is ready', () => {
    cy.wipeDatabase();
    cy.visit('/');
    cy.signupPlayer(myUser);
    cy.signupOpponent(playerOne);
    cy.signupOpponent(playerTwo);
    cy.createGameOpponent('Cutthroat Lobby', false, 3).then(({ gameId }) => {
      cy.recoverSessionOpponent(playerOne);
      cy.subscribeOpponent(gameId);
      cy.readyOpponent(gameId);

      cy.vueRoute('/');
      cy.get('[data-cy=game-list-item]').should('include.text', `vs ${playerOne.username}`);
      cy.recoverSessionOpponent(playerTwo);
      cy.subscribeOpponent(gameId);
      // Still joinable with one seat left
      cy.get('[data-cy=game-list-item]').should('include.text', `${playerOne.username} vs ${playerTwo.username}`);
      cy.get(`[data-cy-join-game=${gameId}]`).should('not.be.disabled');

      cy.get(`[data-cy-join-game=${gameId}]`).click();
      cy.location('pathname').should('contain', '/lobby');
      cy.get('[data-cy=lobby-cutthroat]').should('be.visible');
      cy.contains('[data-cy=opponent-indicator-0]', playerOne.username);
      cy.contains('[data-cy=opponent-indicator-1]', playerTwo.username);

      cy.readyOpponent(gameId);
      assertSeatReady('opponent-indicator-0', true);
      assertSeatReady('opponent-indicator-1', true);
      cy.get('[data-cy=ready-button]').click();
      cy.get('[data-cy=three-player-game-view]').should('exist');
    });
  });
});
