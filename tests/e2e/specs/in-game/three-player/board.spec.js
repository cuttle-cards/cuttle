import { Card } from '../../../fixtures/cards';
import { myUser, opponentOne, playerOne, playerTwo } from '../../../fixtures/userFixtures';
import {
  assertGameState,
  assertHistoryDrawerFollowsLog,
  assertPileBadgesOnCards,
  threePlayerSeats,
} from '../../../support/helpers';

// Seat colours, relative to the viewer
const NEXT_COLOR = 'rgb(77, 208, 225)';
const PREV_COLOR = 'rgb(197, 163, 255)';

// Kings lower a seat's goal, so each seat's goal differs from the others'
const fixture = {
  p0Hand: [ Card.ACE_OF_CLUBS, Card.FOUR_OF_SPADES ],
  p0Points: [ Card.TEN_OF_DIAMONDS ],
  p0FaceCards: [],
  p1Hand: [ Card.FOUR_OF_HEARTS, Card.SEVEN_OF_DIAMONDS ],
  p1Points: [ Card.THREE_OF_SPADES ],
  p1FaceCards: [ Card.KING_OF_CLUBS ],
  p2Hand: [ Card.FIVE_OF_SPADES, Card.SIX_OF_SPADES ],
  p2Points: [ Card.TWO_OF_HEARTS ],
  p2FaceCards: [ Card.KING_OF_HEARTS, Card.KING_OF_SPADES ],
};

// The longest strip the board has to fit: a full hand, five point cards and three royals
const crowded = {
  p0Hand: [
    Card.TWO_OF_CLUBS,
    Card.TWO_OF_HEARTS,
    Card.FOUR_OF_SPADES,
    Card.JACK_OF_DIAMONDS,
    Card.NINE_OF_HEARTS,
    Card.ACE_OF_CLUBS,
    Card.QUEEN_OF_CLUBS,
  ],
  p0Points: [ Card.NINE_OF_CLUBS ],
  p0FaceCards: [],
  p1Hand: [
    Card.FOUR_OF_HEARTS,
    Card.SEVEN_OF_DIAMONDS,
    Card.SIX_OF_CLUBS,
    Card.FIVE_OF_CLUBS,
    Card.THREE_OF_HEARTS,
    Card.NINE_OF_DIAMONDS,
    Card.EIGHT_OF_DIAMONDS,
  ],
  p1Points: [ Card.ACE_OF_SPADES, Card.ACE_OF_HEARTS, Card.TWO_OF_SPADES, Card.TWO_OF_DIAMONDS, Card.ACE_OF_DIAMONDS ],
  p1FaceCards: [ Card.KING_OF_CLUBS, Card.QUEEN_OF_DIAMONDS, Card.EIGHT_OF_CLUBS ],
  p2Hand: [ Card.JACK_OF_SPADES, Card.FIVE_OF_SPADES, Card.SIX_OF_SPADES ],
  p2Points: [ Card.TEN_OF_SPADES ],
  p2FaceCards: [ Card.QUEEN_OF_HEARTS, Card.EIGHT_OF_SPADES ],
};

// An opponent (p1) with no points, a full hand and three royals: the room their Points keeps for two
// cards is more than their strip can spare
const noPoints = {
  p0Hand: [ Card.ACE_OF_CLUBS ],
  p0Points: [],
  p0FaceCards: [],
  p1Hand: [
    Card.FOUR_OF_HEARTS,
    Card.SEVEN_OF_DIAMONDS,
    Card.SIX_OF_CLUBS,
    Card.FIVE_OF_CLUBS,
    Card.THREE_OF_HEARTS,
    Card.NINE_OF_DIAMONDS,
    Card.TWO_OF_DIAMONDS,
  ],
  p1Points: [],
  p1FaceCards: [ Card.KING_OF_CLUBS, Card.QUEEN_OF_DIAMONDS, Card.EIGHT_OF_CLUBS ],
  p2Hand: [ Card.FIVE_OF_SPADES, Card.SIX_OF_SPADES ],
  p2Points: [],
  p2FaceCards: [],
};

// Every area of every seat is empty
const emptyBoard = {
  p0Hand: [],
  p0Points: [],
  p0FaceCards: [],
  p1Hand: [],
  p1Points: [],
  p1FaceCards: [],
  p2Hand: [],
  p2Points: [],
  p2FaceCards: [],
};

// Every area of every seat holds one card
const oneCardEach = {
  p0Hand: [ Card.ACE_OF_CLUBS ],
  p0Points: [ Card.TWO_OF_CLUBS ],
  p0FaceCards: [ Card.KING_OF_CLUBS ],
  p1Hand: [ Card.ACE_OF_HEARTS ],
  p1Points: [ Card.TWO_OF_HEARTS ],
  p1FaceCards: [ Card.KING_OF_HEARTS ],
  p2Hand: [ Card.ACE_OF_SPADES ],
  p2Points: [ Card.TWO_OF_SPADES ],
  p2FaceCards: [ Card.KING_OF_SPADES ],
};

const SEATS = [ '[data-opponent-seat=1]', '[data-opponent-seat=2]', '#player-panel' ];

// The names on a seat's empty slots, in the order they're laid out
function assertEmptySlots(seat, names) {
  cy.get(`${seat} [data-cy=empty-card-slot]`).should(($slots) => {
    expect([ ...$slots ].map((slot) => slot.textContent.trim().toLowerCase()), seat).to.deep.eq(names);
  });
}

function assertStrip(index,{ pNum, username, color }) {
  cy.get('[data-opponent-seat]')
    .eq(index)
    .should('have.attr', 'data-opponent-seat', `${pNum}`)
    .and('have.css', 'border-left-color', color)
    .find('[data-cy=opponent-username]')
    .should('have.text', username);
}

// The users seated in the spectated game, by seat
const spectatedSeats = [ playerOne, playerTwo, opponentOne ];

// Spectates a three-player game that the three opponent users have joined and readied, from the
// seat pNum names, if any
function spectateThreePlayerGame(pNum) {
  cy.wipeDatabase();
  cy.visit('/');
  cy.signupPlayer(myUser);
  cy.signupOpponent(playerOne);
  cy.createGameOpponent('Test Game', false, 3).then(({ gameId }) => {
    spectatedSeats.forEach((user, seat) => {
      if (seat > 0) {
        cy.signupOpponent(user);
      }
      cy.subscribeOpponent(gameId);
      cy.readyOpponent(gameId);
    });
    cy.wrap(gameId).as('gameId');
    cy.vueRoute(pNum === undefined ? `/spectate/${gameId}` : `/spectate/${gameId}?pNum=${pNum}`);
  });
  cy.get('[data-cy=three-player-game-view]').should('be.visible');
}

// The spectator's board is seen from seat pNum: that seat's player below, the others coloured from it
function assertSpectatingFrom(pNum) {
  const next = (pNum + 1) % 3;
  const prev = (pNum + 2) % 3;
  cy.url().should('match', new RegExp(`[?&]pNum=${pNum}(&|$)`));
  cy.get('#player-panel [data-cy=player-username]').should('have.text', spectatedSeats[pNum].username);
  assertStrip(0, { pNum: next, username: spectatedSeats[next].username, color: NEXT_COLOR });
  assertStrip(1, { pNum: prev, username: spectatedSeats[prev].username, color: PREV_COLOR });
}

// The whole board fits the screen: the page doesn't scroll and your hand ends on screen
function assertBoardFits() {
  cy.get('[data-cy=board-column]').should(($column) => {
    const win = $column[0].ownerDocument.defaultView;
    const root = win.document.documentElement;
    expect(root.scrollWidth, 'page width').to.be.at.most(win.innerWidth);
    expect(root.scrollHeight, 'page height').to.be.at.most(win.innerHeight);

    const [ column ] = $column;
    expect(column.scrollHeight, 'board column height').to.be.at.most(column.clientHeight);
    const columnBottom = column.getBoundingClientRect().bottom;
    [ '#player-hand-cards', '#player-panel', '[data-opponent-seat]' ].forEach((selector) => {
      win.document.querySelectorAll(selector).forEach((el) => {
        expect(el.getBoundingClientRect().bottom, selector).to.be.at.most(columnBottom + 1);
      });
    });
  });
}

// Every seat's cards and both piles are drawn at a size you can see
function assertCardsAreVisible() {
  [
    '#player-hand-cards [data-player-hand-card]',
    '#player-panel [data-player-point-card]',
    '[data-opponent-seat] .hand-card',
    '[data-opponent-seat] [data-opponent-point-card]',
    '[data-opponent-seat] [data-opponent-face-card]',
    '#deck',
    '#scrap',
  ].forEach((selector) => {
    cy.get(selector).should(($els) => {
      $els.each((_, el) => {
        const { width, height } = el.getBoundingClientRect();
        expect(width, `${selector} width`).to.be.at.least(20);
        expect(height, `${selector} height`).to.be.at.least(20);
      });
    });
  });
}

describe('Three-player board', () => {
  [ 0, 1, 2 ].forEach((pNum) => {
    it(`Seats the next player on top and colours the seats from p${pNum}`, () => {
      const seats = threePlayerSeats(pNum);
      const next = (pNum + 1) % 3;
      const prev = (pNum + 2) % 3;
      cy.setupThreePlayerGame(pNum);
      cy.loadGameFixture(pNum, fixture);

      assertStrip(0, { pNum: next, username: seats[next].username, color: NEXT_COLOR });
      assertStrip(1, { pNum: prev, username: seats[prev].username, color: PREV_COLOR });
      cy.get('#player-panel [data-cy=player-username]').should('have.text', 'You');

      // Each seat's points against its own goal, which its Kings lower
      assertGameState(pNum, fixture);
    });
  });

  it('Shows whose turn it is in their seat colour, and who is next and previous relative to them', () => {
    // p0 moves first, and p0 is the seat before p1
    cy.setupThreePlayerGame(1);
    cy.get('[data-opponent-seat=0] [data-cy=opponent-turn-status]')
      .should('contain', 'Their turn')
      .and('have.css', 'background-color', PREV_COLOR);
    cy.get('#player-panel [data-cy=player-turn-status]').should('contain', 'next');
    cy.get('[data-opponent-seat=2] [data-cy=opponent-turn-status]').should('contain', 'prev');

    // Once p0 moves it is the page's turn
    cy.recoverSessionOpponent(threePlayerSeats(1)[0]);
    cy.drawCardOpponent();
    cy.get('#player-panel [data-cy=player-turn-status]').should('contain', 'YOUR TURN');
    cy.get('[data-opponent-seat=2] [data-cy=opponent-turn-status]').should('contain', 'next');
    cy.get('[data-opponent-seat=0] [data-cy=opponent-turn-status]').should('contain', 'prev');

    // Then p2's, and p2 is the seat after p1
    cy.get('#deck').click();
    cy.get('[data-opponent-seat=2] [data-cy=opponent-turn-status]')
      .should('contain', 'Their turn')
      .and('have.css', 'background-color', NEXT_COLOR);
    cy.get('[data-opponent-seat=0] [data-cy=opponent-turn-status]').should('contain', 'next');
    cy.get('#player-panel [data-cy=player-turn-status]').should('contain', 'prev');
  });

  it('Names the seat a spectator watches from, with their turn', () => {
    spectateThreePlayerGame();
    cy.get('#player-panel [data-cy=player-username]').should('have.text', playerOne.username);
    cy.get('#player-panel [data-cy=player-turn-status]').should('contain', 'Their turn');
    cy.get('[data-opponent-seat=1] [data-cy=opponent-username]').should('have.text', playerTwo.username);
    cy.get('[data-opponent-seat=2] [data-cy=opponent-username]').should('have.text', opponentOne.username);
  });

  [ 0, 1, 2 ].forEach((pNum) => {
    it(`Lets a spectator watch from p${pNum}`, () => {
      spectateThreePlayerGame(pNum);
      assertSpectatingFrom(pNum);
    });
  });

  it('Falls back to p0 for a seat the game does not have', () => {
    spectateThreePlayerGame(3);
    assertSpectatingFrom(0);
  });

  // Opens a link to a started three-player game while logged out, then logs in as the spectator
  function spectateAfterLoggingIn(query) {
    cy.wipeDatabase();
    cy.visit('/');
    // The page's user exists but the page is logged out
    cy.signupOpponent(myUser);
    cy.signupOpponent(playerOne);
    cy.createGameOpponent('Test Game', false, 3).then(({ gameId }) => {
      spectatedSeats.forEach((user, seat) => {
        if (seat > 0) {
          cy.signupOpponent(user);
        }
        cy.subscribeOpponent(gameId);
        cy.readyOpponent(gameId);
      });
      cy.visit(`/spectate/${gameId}${query}`);
    });

    cy.get('#reauthenticate-dialog').should('be.visible');
    cy.get('[data-cy=username]').click()
      .type(myUser.username);
    cy.get('[data-cy=password]').click()
      .type(myUser.password);
    cy.get('[data-cy=login]').click();

    cy.get('[data-cy=three-player-game-view]').should('be.visible');
  }

  it('Keeps a link\'s seat when the spectator has to log in first', () => {
    spectateAfterLoggingIn('?pNum=2');
    assertSpectatingFrom(2);
  });

  it('Opens a game in progress at its latest state after logging in, when the link names no state', () => {
    spectateAfterLoggingIn('');
    cy.url().should('match', /[?&]gameStateIndex=-1(&|$)/);
    assertSpectatingFrom(0);
  });

  it('Switches the spectator\'s seat when the url\'s pNum changes', () => {
    spectateThreePlayerGame(0);
    assertSpectatingFrom(0);
    cy.get('@gameId').then((gameId) => {
      cy.vueRoute(`/spectate/${gameId}?gameStateIndex=-1&pNum=2`);
    });
    assertSpectatingFrom(2);
  });

  [
    [ 'desktop', 1440, 900 ],
    [ 'large desktop', 1920, 1080 ],
    [ 'small desktop', 1280, 720 ],
    [ 'landscape tablet', 1024, 768 ],
    [ 'phone', 390, 844 ],
    [ 'small phone', 375, 667 ],
    [ 'landscape phone', 844, 390 ],
    // An iPhone 14 held sideways in Safari, whose address and tab bars and safe areas take the rest
    [ 'landscape phone with browser bars', 750, 280 ],
  ].forEach(([ name, width, height ]) => {
    it(`Fits a crowded board on a ${name} screen without scrolling`, () => {
      cy.viewport(width, height);
      cy.setupThreePlayerGame(0);
      cy.loadGameFixture(0, crowded);
      cy.get('[data-opponent-seat=1] [data-opponent-face-card]').should('have.length', 3);
      assertBoardFits();
      assertCardsAreVisible();
    });
  });

  it('Puts the piles beside your panel on a wide window, and shows opponents\' hands as large as their fields', () => {
    cy.setupThreePlayerGame(0);
    cy.loadGameFixture(0, fixture);
    const rect = (win, selector) => win.document.querySelector(selector).getBoundingClientRect();

    [
      [ 1920, 1080 ],
      [ 1440, 900 ],
      [ 1024, 768 ],
    ].forEach(([ width, height ]) => {
      cy.viewport(width, height);
      cy.window().should((win) => {
        const panel = rect(win, '#player-panel');
        [ '#deck', '#scrap' ].forEach((pile) => {
          expect(rect(win, pile).left, `${pile} left`).to.be.at.least(panel.right);
          expect(rect(win, pile).top, `${pile} top`).to.be.at.least(panel.top);
        });
        const handCard = rect(win, '[data-opponent-seat="1"] .hand-card');
        const pointCard = rect(win, '[data-opponent-seat="1"] [data-opponent-point-card]');
        expect(handCard.width, 'hand card width').to.be.closeTo(pointCard.width, 1);
      });
    });

    // A window taller than it is wide keeps the piles on a row of their own
    cy.viewport(768, 1024);
    cy.window().should((win) => {
      expect(rect(win, '#deck').bottom, 'deck bottom').to.be.at.most(rect(win, '#player-panel').top);
    });
  });

  it('Shows the deck and scrap counts on their cards at every screen size', () => {
    cy.setupThreePlayerGame(0);
    cy.loadGameFixture(0, {
      ...oneCardEach,
      scrap: [ Card.TEN_OF_HEARTS, Card.TEN_OF_SPADES, Card.THREE_OF_HEARTS ],
    });

    [
      [ 1440, 900 ],
      [ 768, 1024 ],
      [ 390, 844 ],
      [ 375, 667 ],
      [ 844, 390 ],
    ].forEach(([ width, height ]) => {
      cy.viewport(width, height);
      assertPileBadgesOnCards();
    });
  });

  it('Fits the board while picking a target on a landscape phone', () => {
    cy.viewport(750, 280);
    cy.setupThreePlayerGame(0);
    cy.loadGameFixture(0, crowded);
    cy.get('[data-player-hand-card=9-2]').click();
    cy.get('[data-move-choice=scuttle]').click();
    cy.get('#player-hand-targeting').should('be.visible');
    cy.get('[data-cy=board-column]').should(([ column ]) => {
      expect(column.scrollHeight, 'board column height').to.be.at.most(column.clientHeight);
    });
    cy.get('[data-cy=cancel-target-mobile]').click();
    cy.get('#player-hand-targeting').should('not.exist');
    cy.get('[data-player-hand-card]').should('have.length', 7);
  });

  it('Gives up the room kept for points before shrinking an opponent\'s hand on desktop', () => {
    cy.viewport(1440, 900);
    cy.setupThreePlayerGame(0);
    // One royal: with the room kept for points, more than the strip can hold at full size
    cy.loadGameFixture(0, { ...noPoints, p1FaceCards: [ Card.KING_OF_CLUBS ] });
    cy.get('[data-opponent-seat=1] [data-opponent-face-card]').should('have.length', 1);
    // p2's two hand cards have room to spare, so they show a hand card's full width
    cy.get('[data-opponent-seat=2] .hand-card').first()
      .then(($fullCard) => {
        const fullWidth = $fullCard[0].getBoundingClientRect().width;
        cy.get('[data-opponent-seat=1] .hand-card').should('have.length', 7)
          .each(($card) => {
            expect($card[0].getBoundingClientRect().width).to.be.closeTo(fullWidth, 0.5);
          });
      });
  });

  it('Gives up the room kept for points before scrolling an opponent\'s field on phone', () => {
    cy.viewport(390, 1130);
    cy.setupThreePlayerGame(0);
    cy.loadGameFixture(0, noPoints);
    cy.get('[data-opponent-seat=1] [data-opponent-face-card]').should('have.length', 3);
    cy.get('[data-opponent-seat=1] .strip-field').should(($field) => {
      expect($field[0].scrollWidth, 'field width').to.be.at.most($field[0].clientWidth);
    });
  });

  [
    [ 'desktop', 1440, 900 ],
    [ 'phone', 390, 844 ],
    [ 'small phone', 375, 667 ],
  ].forEach(([ name, width, height ]) => {
    it(`Holds each empty area's place with a slot on a ${name} screen, so its first card moves nothing`, () => {
      cy.viewport(width, height);
      cy.setupThreePlayerGame(0);
      cy.loadGameFixture(0, emptyBoard);

      // Only phones leave the opponents' areas and your field unlabelled; your hand never has a label
      const isPhone = width < 600;
      const field = isPhone ? [ 'points', 'royals' ] : [ '', '' ];
      assertEmptySlots(SEATS[0], [ isPhone ? 'hand' : '', ...field ]);
      assertEmptySlots(SEATS[1], [ isPhone ? 'hand' : '', ...field ]);
      assertEmptySlots(SEATS[2], [ ...field, 'hand' ]);
      assertBoardFits();

      // Each area is measured itself, since a taller one beside it hides its change from the seat's height.
      // Only up and down: on a small phone a slot is wider than its card, to fit its name
      cy.get('[data-cy=card-area]').should('have.length', 9)
        .then(($areas) => {
          const emptyBounds = [ ...$areas ].map((area) => area.getBoundingClientRect());
          cy.loadGameFixture(0, oneCardEach);
          cy.get('[data-cy=empty-card-slot]').should('not.exist');
          cy.get('[data-cy=card-area]').should(($filledAreas) => {
            expect($filledAreas).to.have.length(9);
            [ ...$filledAreas ].forEach((area, index) => {
              const { top, height } = area.getBoundingClientRect();
              expect(height, `area ${index} height`).to.be.closeTo(emptyBounds[index].height, 1);
              expect(top, `area ${index} top`).to.be.closeTo(emptyBounds[index].top, 1);
            });
          });
        });
    });
  });

  it('Keeps the newest entry in view in the history drawer on phone', () => {
    cy.viewport(390, 844);
    cy.setupThreePlayerGame(0);
    assertHistoryDrawerFollowsLog();
  });
});
