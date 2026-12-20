import { Card } from '../../../fixtures/cards';
import { myUser, playerOne, playerTwo, playerThree } from '../../../fixtures/userFixtures';

// p0 is one point-card play from cutthroat's 14-point goal
const p0AboutToWin = {
  p0Hand: [ Card.FOUR_OF_CLUBS ],
  p0Points: [ Card.TEN_OF_SPADES ],
  p0FaceCards: [],
  p1Hand: [ Card.THREE_OF_CLUBS ],
  p1Points: [],
  p1FaceCards: [],
  p2Hand: [ Card.SIX_OF_HEARTS ],
  p2Points: [],
  p2FaceCards: [],
};

function winAsP0() {
  cy.loadGameFixture(0, p0AboutToWin);
  cy.get('[data-player-hand-card=4-0]').click();
  cy.get('[data-move-choice=points]').click();
  cy.get('#game-over-dialog').should('be.visible');
}

function rematchAs(userFixture, rematch = true) {
  cy.get('@gameId').then((gameId) => {
    cy.recoverSessionOpponent(userFixture);
    cy.rematchOpponent({ gameId, rematch, skipDomAssertion: true });
  });
}

function assertRematchIndicator(pNum, answer) {
  if (answer) {
    cy.get(`[data-cy=p${pNum}-rematch-indicator]`)
      .find('[data-cy="lobby-card-container"]')
      .should('have.class', 'ready');
  } else {
    cy.get(`[data-cy=p${pNum}-rematch-indicator]`)
      .find('[data-cy="player-declined-rematch"]')
      .should('be.visible');
  }
}

// Each player's wins, in the first game's seating, then draws
function assertScores(labelsAndWins, stalemates) {
  labelsAndWins.forEach(([ label, wins ], index) => {
    cy.get(`[data-cy=match-score-counter-player-${index}]`).should('contain', `${label}: ${wins}`);
  });
  cy.get('[data-cy=match-score-counter-stalemates]').should('contain', `T: ${stalemates}`);
}

// The page is in seat pNum of a new game, and sees only its own hand
function assertInRematchAs(oldGameId, pNum, name) {
  cy.get('#game-over-dialog').should('not.exist');
  cy.window()
    .its('cuttle.gameStore')
    .should((gameStore) => {
      expect(gameStore.id).not.to.eq(oldGameId);
      expect(gameStore.name).to.eq(name);
      expect(gameStore.myPNum).to.eq(pNum);
      gameStore.players.forEach((player) => {
        const handIsHidden = player.hand.every(({ isHidden }) => isHidden);
        expect(handIsHidden, `p${player.pNum}'s hand is hidden`).to.eq(player.pNum !== pNum);
      });
    });
  cy.get('[data-player-hand-card]').should('have.length', 5);
}

describe('Three-player rematch', () => {
  beforeEach(() => {
    cy.setupThreePlayerGame(0);
    winAsP0();
  });

  it('Shows each player\'s rematch answer and wins in the first game\'s seating', () => {
    cy.get('[data-cy=victory-heading]').should('be.visible');
    assertScores([ [ 'You', 1 ], [ playerOne.username, 0 ], [ playerTwo.username, 0 ] ], 0);
    [ 0, 1, 2 ].forEach((pNum) => {
      cy.get(`[data-cy=p${pNum}-rematch-indicator]`).should('contain', [ myUser, playerOne, playerTwo ][pNum].username);
    });
  });

  it('Starts the rematch once every player accepts, with the seats rotated', () => {
    cy.get('[data-cy=gameover-rematch]').click();
    cy.get('[data-cy=continue-match-banner]').should('contain', 'Waiting for Players');

    rematchAs(playerOne);
    assertRematchIndicator(1, true);
    // Two of three is not enough
    cy.get('#game-over-dialog').should('be.visible');
    cy.get('[data-cy=continue-match-banner]').should('contain', 'Waiting for Players');

    rematchAs(playerTwo);

    // p0 moves to the last seat, so p1 starts the next game
    cy.get('@gameId').then((gameId) => {
      assertInRematchAs(gameId, 2, `${myUser.username} VS ${playerOne.username} VS ${playerTwo.username} 1-0-0-0`);
    });
  });

  it('Starts the rematch when the page is the last to accept', () => {
    rematchAs(playerOne);
    rematchAs(playerTwo);
    assertRematchIndicator(1, true);
    assertRematchIndicator(2, true);

    cy.get('[data-cy=gameover-rematch]').click();

    cy.get('@gameId').then((gameId) => {
      assertInRematchAs(gameId, 2, `${myUser.username} VS ${playerOne.username} VS ${playerTwo.username} 1-0-0-0`);
    });
  });

  it('Ends the rematch for everyone when the third player declines', () => {
    rematchAs(playerOne);
    rematchAs(playerTwo, false);

    assertRematchIndicator(2, false);
    cy.get('[data-cy=continue-match-banner]')
      .should('have.class', 'opponent-left')
      .should('contain', 'Player left - click to go home.');
    cy.get('[data-cy=gameover-rematch]').should('be.disabled');
  });
});

describe('Three-player score counter with a long username', () => {
  // Usernames have no length limit, so seat an opponent whose name is wider than the window
  const longNamedPlayer = { ...playerOne, username: 'AVeryLongUsername'.repeat(10) };

  [ 'macbook-15', 'iphone-x' ].forEach((viewport) => {
    it(`Cuts off the username but never its win count, on ${viewport}`, () => {
      cy.setupThreePlayerGame(0, [ longNamedPlayer, playerTwo ]);
      winAsP0();
      cy.viewport(viewport);

      cy.window()
        .its('innerWidth')
        .then((windowWidth) => {
          // The name, laid out in full, is wider than the window, so it can't show whole
          cy.get('[data-cy=match-score-counter-player-1] .player-score-label')
            .should('have.text', longNamedPlayer.username)
            .then(([ label ]) => {
              const fullName = label.ownerDocument.createRange();
              fullName.selectNodeContents(label);
              expect(fullName.getBoundingClientRect().width, 'full name width').to.be.greaterThan(windowWidth);
            });

          cy.get('#game-over-dialog [data-cy=match-score-counter]').then(([ counter ]) => {
            const counterBox = counter.getBoundingClientRect();
            expect(counterBox.right, 'counter inside the window').to.be.at.most(windowWidth + 0.5);

            cy.get('[data-cy=match-score-counter-player-wins]').each(([ wins ]) => {
              const winsBox = wins.getBoundingClientRect();
              const scoreBox = wins.parentElement.getBoundingClientRect();
              expect(winsBox.width, 'win count has width').to.be.greaterThan(0);
              expect(winsBox.right, 'win count inside its score').to.be.at.most(scoreBox.right + 0.5);
              expect(scoreBox.right, 'score inside the counter').to.be.at.most(counterBox.right + 0.5);
            });
          });
        });
    });
  });
});

describe('Spectating a three-player rematch', () => {
  beforeEach(() => {
    cy.wipeDatabase();
    cy.visit('/');
    cy.signupPlayer(myUser);
    cy.signupOpponent(playerOne);
    cy.createGameOpponent('Spectated Game', false, 3).then(({ gameId }) => {
      cy.wrap(gameId).as('gameId');
      [ playerOne, playerTwo, playerThree ].forEach((userFixture, pNum) => {
        if (pNum > 0) {
          cy.signupOpponent(userFixture);
        }
        cy.subscribeOpponent(gameId);
        cy.readyOpponent(gameId);
      });
    });
    cy.vueRoute('/');
    cy.get('[data-cy-game-list-selector=spectate]').click();
    cy.get('[data-cy-spectate-game]').click();
    cy.url().should('include', '/spectate/');
    cy.get('[data-cy=three-player-game-view]').should('exist');
  });

  it('Follows the players into the rematch', () => {
    cy.loadGameFixture(0, p0AboutToWin);
    cy.recoverSessionOpponent(playerOne);
    cy.playPointsOpponent(Card.FOUR_OF_CLUBS);

    cy.get('#game-over-dialog').should('be.visible');
    cy.get('[data-cy=p1-wins-heading]').should('contain', 'P1 Wins');
    assertScores([ [ 'P1', 1 ], [ 'P2', 0 ], [ 'P3', 0 ] ], 0);

    rematchAs(playerOne);
    rematchAs(playerTwo);
    rematchAs(playerThree);
    [ 0, 1, 2 ].forEach((pNum) => assertRematchIndicator(pNum, true));

    cy.get('[data-cy=gameover-rematch]').click();

    cy.get('@gameId').then((gameId) => {
      cy.url().should('include', '/spectate/')
        .and('not.match', new RegExp(`/spectate/${gameId}(\\?|$)`));
      cy.window()
        .its('cuttle.gameStore.name')
        .should('eq', `${playerOne.username} VS ${playerTwo.username} VS ${playerThree.username} 1-0-0-0`);
    });
  });

  it('Follows one player into a game of the match where they sit in p2, including after a reload', () => {
    cy.loadGameFixture(0, p0AboutToWin);
    cy.recoverSessionOpponent(playerOne);
    cy.playPointsOpponent(Card.FOUR_OF_CLUBS);
    cy.get('#game-over-dialog').should('be.visible');

    rematchAs(playerOne);
    rematchAs(playerTwo);
    rematchAs(playerThree);
    [ 0, 1, 2 ].forEach((pNum) => assertRematchIndicator(pNum, true));

    const assertWatching = (username) =>
      cy.get('#player-panel [data-cy=player-username]').should('have.text', username);

    cy.get('@gameId').then((gameId) => {
      // Game 1 seats playerOne in p0, and the rematch rotates them to p2
      cy.visit(`/spectate/${gameId}?pNum=0`);
      assertWatching(playerOne.username);

      cy.get('[data-cy=match-game-selector]').should('be.visible')
        .click();
      cy.get('[role=listbox]').contains('Game 2')
        .click();

      cy.url().should('not.match', new RegExp(`/spectate/${gameId}(\\?|$)`))
        .and('match', /[?&]pNum=2(&|$)/);
      assertWatching(playerOne.username);

      cy.reload();
      cy.url().should('match', /[?&]pNum=2(&|$)/);
      assertWatching(playerOne.username);
    });
  });
});
