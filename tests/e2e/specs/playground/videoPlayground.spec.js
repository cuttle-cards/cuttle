import { Card } from '../../fixtures/cards';
import { assertGameState, assertScrapCount } from '../../support/helpers';

/**
 * Video Playground
 * This test file is used to create promotional videos of various moves in the game.
 * It is NOT run in CI and will only be visible in they cypress ui if you open cypress
 * with the playground-specific command of `npm run e2e:gui:playground`
 * 
 * Each test sets up a scenario and makes one or several moves, pausing in between
 * for realistic timing. Game logic is not appropriately tested; the focus is on
 * being able to record the screen to create quick move-highlight videos
 */

// Flash a full-screen black frame as a fiducial for automatic video trimming.
// Call immediately after cy.loadGameFixture(...) — the board is set, nothing has moved yet.
//
// Chrome's screencast (what Cypress records) only captures frames on visual change, so a static
// black overlay — or any still period, like a display-only clip — can drop to a single frame or
// none, which blackdetect then can't find. To avoid that, install a tiny, essentially-invisible
// element that animates every frame for the rest of the test, forcing continuous frame capture.
function markClipStart(holdMs = 600) {
  cy.document().then((doc) => {
    if (!doc.getElementById('clip-ticker-style')) {
      const style = doc.createElement('style');
      style.id = 'clip-ticker-style';
      style.textContent =
        // Invisible 2px ticker that animates forever, so static periods (e.g. a display-only
        // clip's hold) keep producing screencast frames.
        '@keyframes clipTick{from{left:0}to{left:2px}}' +
        '#clip-ticker{position:fixed;bottom:0;left:0;width:2px;height:2px;' +
        'background:rgba(0,0,0,0.01);z-index:2147483646;pointer-events:none;' +
        'animation:clipTick 40ms linear infinite alternate}' +
        // Full-screen fiducial that pulses between two near-black shades (both detected as black
        // by ffmpeg blackdetect) so the marker itself forces frames and is reliably captured.
        '@keyframes clipMarkerPulse{from{background:#000}to{background:#030303}}' +
        '#clip-start-marker{position:fixed;inset:0;z-index:2147483647;background:#000;' +
        'animation:clipMarkerPulse 40ms steps(1) infinite alternate}';
      doc.head.appendChild(style);
      const ticker = doc.createElement('div');
      ticker.id = 'clip-ticker';
      doc.body.appendChild(ticker);
    }
    const overlay = doc.createElement('div');
    overlay.id = 'clip-start-marker';
    doc.body.appendChild(overlay);
  });
  cy.wait(holdMs);
  cy.get('#clip-start-marker').then(($el) => $el.remove());
}

describe('Video Playground', () => {
  beforeEach(() => {
    cy.setupGameAsP0();
  });

  function playerMoveWithDelay(playedCard, moveType, firstClickDelay = 1500, secondClickDelay = 800) {
    cy.wait(firstClickDelay);
    cy.get(`[data-player-hand-card=${playedCard.rank}-${playedCard.suit}]`).click();
    cy.wait(secondClickDelay);
    cy.get(`[data-move-choice=${moveType}]`).click();
  }
  function playerPointsWithDelay(card, firstClickDelay = 4000, secondClickDelay = 1500) {
    playerMoveWithDelay(card, 'points', firstClickDelay, secondClickDelay);
  }

  function playerScuttleWithDelay(
    playedCard,
    targetCard,
    firstClickDelay = 1500,
    secondClickDelay = 800,
    thirdClickDelay = 1500
  ) {
    playerMoveWithDelay(playedCard, 'scuttle', firstClickDelay, secondClickDelay);
    cy.wait(thirdClickDelay);
    cy.get(`[data-opponent-point-card=${targetCard.rank}-${targetCard.suit}]`).click();
  }

  function playerJackWithDelay(
    playedCard,
    targetCard,
    firstClickDelay = 1500,
    secondClickDelay = 800,
    thirdClickDelay = 1500
  ) {
    playerMoveWithDelay(playedCard, 'jack', firstClickDelay, secondClickDelay);
    cy.wait(thirdClickDelay);
    cy.get(`[data-opponent-point-card=${targetCard.rank}-${targetCard.suit}]`).click();
  }

  function opponentPointsWithDelay(playedCard, delay = 2000) {
    cy.wait(delay);
    cy.playPointsOpponent(playedCard);
  }

  function opponentScuttleWithDelay(playedCard, targetCard, delay = 2000) {
    cy.wait(delay);
    cy.scuttleOpponent(playedCard, targetCard);
  }

  function opponentDrawWithDelay(delay = 1000) {
    cy.wait(delay);
    cy.drawCardOpponent();
  }

  describe('Initiative Tutorial', () => {
    const initialState = {
      p0Hand: [ Card.EIGHT_OF_HEARTS, Card.NINE_OF_CLUBS, Card.TEN_OF_SPADES ],
      p0Points: [],
      p0FaceCards: [],
      p1Hand: [
        Card.THREE_OF_HEARTS,
        Card.EIGHT_OF_SPADES,
        Card.NINE_OF_DIAMONDS,
        Card.TEN_OF_HEARTS,
      ],
      p1Points: [ Card.SEVEN_OF_SPADES ],
      p1FaceCards: [],
      topCard: Card.NINE_OF_SPADES,
      secondCard: Card.SIX_OF_CLUBS,
    };

    it('Shows poor use of initiative', () => {
      cy.loadGameFixture(0, initialState);
      cy.wait(3000);
  
      // P0 plays points (mistake)
      playerPointsWithDelay(Card.EIGHT_OF_HEARTS);
  
      // P1 plays points (check)
      opponentPointsWithDelay(Card.NINE_OF_DIAMONDS);

      // P0 scuttles
      playerScuttleWithDelay(Card.NINE_OF_CLUBS, Card.SEVEN_OF_SPADES);

      // P1 plays points again (check)
      opponentPointsWithDelay(Card.EIGHT_OF_SPADES);

      // P0 scuttles again
      playerScuttleWithDelay(Card.TEN_OF_SPADES, Card.NINE_OF_DIAMONDS);

      // P1 points (check)
      opponentPointsWithDelay(Card.TEN_OF_HEARTS);

      // P0 Draws
      cy.wait(2000);
      cy.get('#deck').click();

      // P1 Points ftw
      opponentPointsWithDelay(Card.THREE_OF_HEARTS);
    });

    it('Shows good use of initiative', () => {
      cy.loadGameFixture(0, initialState);
      cy.wait(4000);

      // P0 Draws
      cy.get('#deck').click();

      // P1 plays points
      opponentPointsWithDelay(Card.NINE_OF_DIAMONDS);

      // P0 Scuttles
      playerScuttleWithDelay(Card.EIGHT_OF_HEARTS, Card.SEVEN_OF_SPADES);

      // P1 plays points
      opponentPointsWithDelay(Card.EIGHT_OF_SPADES);

      // P0 scuttles
      playerScuttleWithDelay(Card.NINE_OF_CLUBS, Card.EIGHT_OF_SPADES);

      // P1 plays points
      opponentPointsWithDelay(Card.TEN_OF_HEARTS);

      // P0 Scuttles
      playerScuttleWithDelay(Card.NINE_OF_SPADES, Card.NINE_OF_DIAMONDS);
    });

    it('Shows turning initiative around with a jack', () => {
      const p0Hand = [ ...initialState.p0Hand, Card.JACK_OF_DIAMONDS ];
      cy.loadGameFixture(0, {
        ...initialState,
        p0Hand, // Add Jack of Diamonds to p0 hand
      });
      cy.wait(4000);

      playerPointsWithDelay(Card.EIGHT_OF_HEARTS);
  
      // P1 plays points (check)
      opponentPointsWithDelay(Card.NINE_OF_DIAMONDS);

      playerJackWithDelay(Card.JACK_OF_DIAMONDS, Card.NINE_OF_DIAMONDS);

      opponentScuttleWithDelay(Card.EIGHT_OF_SPADES, Card.EIGHT_OF_HEARTS);

      playerPointsWithDelay(Card.NINE_OF_CLUBS, 2000);

      opponentScuttleWithDelay(Card.TEN_OF_HEARTS, Card.NINE_OF_DIAMONDS);

      cy.wait(1000);
      cy.get('#deck').click();

      opponentDrawWithDelay();

      playerPointsWithDelay(Card.TEN_OF_SPADES, 2000);

      opponentDrawWithDelay();

      playerPointsWithDelay(Card.NINE_OF_SPADES, 1500);
    });
  });

  it('Plays Points', () => {
    cy.loadGameFixture(0, {
      p0Hand: [ Card.ACE_OF_SPADES, Card.SIX_OF_SPADES, Card.EIGHT_OF_HEARTS, Card.SEVEN_OF_DIAMONDS ],
      p0Points: [ Card.TEN_OF_SPADES ],
      p0FaceCards: [],
      p1Hand: [
        Card.THREE_OF_CLUBS,
        Card.FIVE_OF_HEARTS,
        Card.EIGHT_OF_CLUBS,
        Card.NINE_OF_DIAMONDS,
        Card.NINE_OF_HEARTS
      ],
      p1Points: [ Card.FIVE_OF_HEARTS ],
      p1FaceCards: [],
    });
    cy.wait(1000);

    cy.get('[data-player-hand-card=8-2]').click();
    cy.wait(800);

    cy.get('[data-move-choice=points]').click();
  });

  it('Plays a King', () => {
    cy.loadGameFixture(0, {
      p0Hand: [ Card.ACE_OF_SPADES, Card.SIX_OF_SPADES, Card.KING_OF_HEARTS, Card.SEVEN_OF_DIAMONDS ],
      p0Points: [ Card.TEN_OF_SPADES ],
      p0FaceCards: [],
      p1Hand: [
        Card.THREE_OF_CLUBS,
        Card.FIVE_OF_HEARTS,
        Card.EIGHT_OF_CLUBS,
        Card.NINE_OF_DIAMONDS,
        Card.NINE_OF_HEARTS
      ],
      p1Points: [ Card.QUEEN_OF_CLUBS ],
      p1FaceCards: [],
    });
    cy.wait(1000);
  
    cy.get('[data-player-hand-card=13-2]').click();
    cy.wait(800);
  
    cy.get('[data-move-choice=faceCard]').click();
  });

  it('Scuttles', () => {
    cy.loadGameFixture(0, {
      p0Hand: [ Card.ACE_OF_SPADES, Card.SIX_OF_SPADES, Card.KING_OF_HEARTS, Card.SEVEN_OF_DIAMONDS ],
      p0Points: [ Card.FOUR_OF_CLUBS ],
      p0FaceCards: [],
      p1Hand: [
        Card.THREE_OF_CLUBS,
        Card.SEVEN_OF_CLUBS,
        Card.EIGHT_OF_CLUBS,
        Card.NINE_OF_DIAMONDS,
        Card.NINE_OF_HEARTS
      ],
      p1Points: [ Card.FIVE_OF_DIAMONDS, Card.TEN_OF_SPADES ],
      p1FaceCards: [],
    });
    cy.wait(1000);
  
    cy.get('[data-player-hand-card=7-1]').click();
    cy.wait(800);
  
    cy.get('[data-move-choice=scuttle]').click();

    cy.wait(800);
    cy.get('[data-opponent-point-card=5-1]').click();
  });

  it('Scuttles a jacked point card', () => {
    cy.loadGameFixture(0, {
      p0Hand: [ Card.TEN_OF_SPADES, Card.NINE_OF_CLUBS ],
      p0Points: [ Card.EIGHT_OF_HEARTS ],
      p0FaceCards: [],
      p1Hand: [ Card.JACK_OF_CLUBS, Card.THREE_OF_DIAMONDS ],
      p1Points: [],
      p1FaceCards: [],
    });
    markClipStart();

    cy.wait(1500);
    // START RECORDING //

    // Player plays the nine of clubs for points
    cy.get('[data-player-hand-card=9-0]').click();
    cy.wait(800);
    cy.get('[data-move-choice=points]').click();
    cy.wait(1200);

    // Opponent steals the eight of hearts with the jack of clubs, leaving it jacked on their board
    cy.playJackOpponent(Card.JACK_OF_CLUBS, Card.EIGHT_OF_HEARTS);
    cy.wait(2500);

    // Player scuttles the jacked eight of hearts with the ten of spades
    cy.get('[data-player-hand-card=10-3]').click();
    cy.wait(800);
    cy.get('[data-move-choice=scuttle]').click();
    cy.wait(1200);
    cy.get('[data-opponent-point-card=8-2]').click();
    cy.wait(3500);
  });

  it('Jacks', () => {
    cy.loadGameFixture(0, {
      p0Hand: [ Card.ACE_OF_SPADES, Card.SIX_OF_SPADES, Card.JACK_OF_CLUBS, Card.JACK_OF_DIAMONDS ],
      p0Points: [ Card.FOUR_OF_CLUBS ],
      p0FaceCards: [],
      p1Hand: [
        Card.THREE_OF_CLUBS,
        Card.SEVEN_OF_CLUBS,
        Card.EIGHT_OF_CLUBS,
        Card.NINE_OF_DIAMONDS,
        Card.JACK_OF_HEARTS
      ],
      p1Points: [ Card.FIVE_OF_DIAMONDS, Card.TEN_OF_SPADES ],
      p1FaceCards: [],
    });
    cy.wait(1000);

    cy.get('[data-player-hand-card=11-0]').click();
    cy.wait(800);

    cy.get('[data-move-choice=jack]').click();
    cy.wait(800);

    cy.get('[data-opponent-point-card=10-3]').click();
    cy.wait(1000);

    cy.playJackOpponent(Card.JACK_OF_HEARTS, Card.TEN_OF_SPADES);
    cy.wait(800);

    cy.get('[data-player-hand-card=11-1]').click();
    cy.wait(800);

    cy.get('[data-move-choice=jack]').click();
    cy.wait(800);

    cy.get('[data-opponent-point-card=10-3]').click();
  });

  it('Play Queens', () => {
    cy.loadGameFixture(0, {
      p0Hand: [ Card.TWO_OF_CLUBS, Card.TWO_OF_HEARTS, Card.FOUR_OF_SPADES ],
      p0Points: [],
      p0FaceCards: [],
      p1Hand: [ Card.JACK_OF_DIAMONDS, Card.SEVEN_OF_CLUBS ],
      p1Points: [],
      p1FaceCards: [ Card.KING_OF_CLUBS, Card.QUEEN_OF_SPADES ],
    });
    cy.wait(1000);

    cy.get('[data-player-hand-card=4-3]').click();
    cy.get('[data-move-choice=points]').click();
    cy.get('#turn-indicator').contains('OPPONENT\'S TURN');
    cy.wait(1000);

    cy.playJackOpponent(Card.JACK_OF_DIAMONDS, Card.FOUR_OF_SPADES);
    cy.get('#turn-indicator').contains('YOUR TURN');
    cy.wait(2000);

    // START RECORDING HERE //

    // Player attempts to 2 the king, but can't
    cy.get('[data-player-hand-card=2-2]').click();
    cy.wait(500);
    cy.get('[data-move-choice=targetedOneOff]').click();
    cy.wait(1000);
    cy.get('[data-opponent-face-card=13-0]').click();

    // Close snackbar, then try on the queen
    cy.wait(1000);
    cy.get('[data-cy=close-snackbar]').click();

    // Player successfully 2's queen
    cy.get('[data-player-hand-card=2-2]').click();
    cy.wait(500);
    cy.get('[data-move-choice=targetedOneOff]').click();
    cy.wait(1000);
    cy.get('[data-opponent-face-card=12-3]').click();
    cy.get('#waiting-for-opponent-counter-scrim').should('be.visible');
    cy.wait(1000);
    cy.resolveOpponent();
  });

  it('Playing Aces', () => {
    cy.loadGameFixture(0, {
      p0Hand: [ Card.ACE_OF_SPADES, Card.SIX_OF_SPADES, Card.SEVEN_OF_HEARTS ],
      p0Points: [ Card.FOUR_OF_CLUBS ],
      p0FaceCards: [],
      p1Hand: [
        Card.THREE_OF_CLUBS,
        Card.SEVEN_OF_CLUBS,
        Card.EIGHT_OF_CLUBS,
        Card.NINE_OF_DIAMONDS,
        Card.JACK_OF_HEARTS
      ],
      p1Points: [ Card.EIGHT_OF_CLUBS, Card.TEN_OF_SPADES ],
      p1FaceCards: [],
    });
    cy.wait(1000);

    cy.get('[data-player-hand-card=1-3]').click();
    cy.wait(800);

    cy.get('[data-move-choice=oneOff]').click();
    cy.wait(1000);

    cy.resolveOpponent();
  });

  describe('Playing Twos', () => {
    it('Two to scrap a royal', () => {
      cy.loadGameFixture(0, {
        p0Hand: [ Card.ACE_OF_SPADES, Card.TWO_OF_HEARTS, Card.SEVEN_OF_HEARTS ],
        p0Points: [],
        p0FaceCards: [],
        p1Hand: [ Card.TEN_OF_SPADES ],
        p1Points: [],
        p1FaceCards: [ Card.KING_OF_DIAMONDS, Card.KING_OF_SPADES ],
      });
      cy.wait(2000);

      // START RECORDING HERE //
      cy.get('[data-player-hand-card=2-2]').click();
      cy.wait(800);
      cy.get('[data-move-choice=targetedOneOff]').click();
      cy.wait(1000);
      cy.get('[data-opponent-face-card=13-3]').click();
      cy.wait(1000);
      cy.resolveOpponent();
    });

    it('Two to scrap a jack', () => {
      cy.loadGameFixture(0, {
        p0Hand: [ Card.TEN_OF_SPADES, Card.TWO_OF_CLUBS ],
        p0Points: [ Card.TEN_OF_HEARTS ],
        p0FaceCards: [],
        p1Hand: [ Card.JACK_OF_DIAMONDS, Card.FIVE_OF_HEARTS ],
        p1Points: [ Card.TEN_OF_CLUBS ],
        p1FaceCards: [],
      });
      markClipStart();
      cy.wait(1500);

      // START RECORDING //
      // Player puts the Ten of Spades out for points
      playerPointsWithDelay(Card.TEN_OF_SPADES);

      // Opponent steals it with a Jack
      cy.playJackOpponent(Card.JACK_OF_DIAMONDS, Card.TEN_OF_SPADES);
      cy.get('#turn-indicator').contains('YOUR TURN');
      cy.wait(2500);

      // Player scraps the Jack with a Two
      cy.get('[data-player-hand-card=2-0]').click();
      cy.wait(1200);
      cy.get('[data-move-choice=targetedOneOff]').click();
      cy.wait(1200);
      cy.get('[data-opponent-face-card=11-1]').click();
      cy.wait(1000);
      cy.get('#waiting-for-opponent-counter-scrim').should('be.visible');
      cy.resolveOpponent();

      // The Jack is scrapped and the Ten it was stealing returns to the player
      cy.get('[data-opponent-face-card=11-1]').should('not.exist');
      cy.get('[data-player-point-card=10-3]').should('exist');
      cy.wait(3000);
    });

    it('Plays a 2 to counter opponent one-off', () => {
      cy.loadGameFixture(0, {
        p0Hand: [ Card.TWO_OF_HEARTS, Card.SEVEN_OF_HEARTS ],
        p0Points: [ Card.TEN_OF_HEARTS, Card.TEN_OF_SPADES ],
        p0FaceCards: [],
        p1Hand: [ Card.ACE_OF_CLUBS, Card.FOUR_OF_SPADES ],
        p1Points: [],
        p1FaceCards: [],
      });

      cy.get('#deck').click();
      cy.wait(2000);
      // START RECORDING //

      // Opponent Aces
      cy.playOneOffOpponent(Card.ACE_OF_CLUBS);
      cy.wait(1500);

      // Player Counters
      cy.get('#counter-dialog')
        .should('be.visible')
        .get('[data-cy=counter]')
        .click();
      cy.wait(1000);


      cy.get('#choose-two-dialog')
        .should('be.visible')
        .get('[data-counter-dialog-card=2-2]')
        .click();
      cy.wait(1000);
      cy.get('#waiting-for-opponent-counter-scrim').should('be.visible');

      // Opponent Resolves
      cy.resolveOpponent();
      cy.wait(1000);
      cy.get('#turn-indicator').contains('YOUR TURN');

      // Player plays points for the win
      cy.get('[data-player-hand-card=7-2]').click();
      cy.wait(800);
      cy.get('[data-move-choice=points]').click();

      cy.get('#game-over-dialog').should('exist');
    });
  });

  it('Playing Threes', () => {
    cy.loadGameFixture(0, {
      p0Hand: [
        Card.THREE_OF_CLUBS,
        Card.SEVEN_OF_CLUBS,
        Card.EIGHT_OF_CLUBS,
      ],
      p0Points: [],
      p0FaceCards: [],
      p1Hand: [ Card.ACE_OF_SPADES, Card.SIX_OF_SPADES, Card.JACK_OF_DIAMONDS, Card.JACK_OF_SPADES ],
      p1Points: [],
      p1FaceCards: [ Card.KING_OF_CLUBS, Card.EIGHT_OF_DIAMONDS, Card.QUEEN_OF_SPADES ],
      scrap: [
        Card.SIX_OF_DIAMONDS,
        Card.TEN_OF_SPADES,
        Card.JACK_OF_DIAMONDS
      ],
    });
    cy.wait(1500);

    // START RECORDING //
    cy.get('[data-player-hand-card=3-0]').click();
    cy.wait(1000);
    cy.get('[data-move-choice=oneOff]').click();
    cy.wait(1000);
    cy.get('#waiting-for-opponent-counter-scrim').should('be.visible');
    cy.resolveOpponent();

    cy.get('#three-dialog').should('be.visible');
    cy.wait(500);
    cy.get('[data-three-dialog-card=6-1]').click();
    cy.wait(1000);
    cy.get('[data-cy=three-resolve').click();
  });

  it('Playing Fours', () => {
    cy.loadGameFixture(0, {
      p0Hand: [
        Card.FOUR_OF_CLUBS,
        Card.SIX_OF_DIAMONDS,
        Card.NINE_OF_HEARTS,
      ],
      p0Points: [ Card.FIVE_OF_CLUBS ],
      p0FaceCards: [],
      p1Hand: [ Card.ACE_OF_DIAMONDS, Card.EIGHT_OF_HEARTS, Card.JACK_OF_SPADES ],
      p1Points: [],
      p1FaceCards: [],
    });
    cy.wait(1500);

    // START RECORDING //
    cy.get('[data-player-hand-card=4-0]').click();
    cy.wait(1000);
    cy.get('[data-move-choice=oneOff]').click();
    cy.wait(1000);
    cy.get('#waiting-for-opponent-counter-scrim').should('be.visible');
    cy.resolveOpponent();

    // The opponent holds exactly three cards, so all three are revealed; choose two to discard
    cy.get('#four-choose-discard-dialog').should('be.visible');
    cy.wait(1000);
    cy.get('[data-four-discard-card=1-1]').click();
    cy.wait(500);
    cy.get('[data-four-discard-card=11-3]').click();
    cy.wait(1000);
    cy.get('[data-cy=submit-four-discard-dialog]').click();
    assertScrapCount(3);
    cy.wait(3000);
  });

  it('Playing Fives', () => {
    cy.loadGameFixture(0, {
      p0Hand: [
        Card.FIVE_OF_HEARTS,
        Card.SIX_OF_DIAMONDS,
        Card.QUEEN_OF_HEARTS,
      ],
      p0Points: [],
      p0FaceCards: [ Card.QUEEN_OF_CLUBS, Card.QUEEN_OF_DIAMONDS ],
      p1Hand: [ Card.ACE_OF_DIAMONDS, Card.EIGHT_OF_HEARTS, Card.JACK_OF_SPADES ],
      p1Points: [ Card.TEN_OF_SPADES ],
      p1FaceCards: [],
      topCard: Card.ACE_OF_CLUBS,
      secondCard: Card.TWO_OF_SPADES,
    });
    cy.wait(1500);

    // START RECORDING //
    cy.get('[data-player-hand-card=5-2]').click();
    cy.wait(1000);
    cy.get('[data-move-choice=oneOff]').click();
    cy.wait(1000);
    cy.get('#waiting-for-opponent-counter-scrim').should('be.visible');
    cy.resolveOpponent();
    cy.wait(1000);
    cy.get('[data-cy=five-discard-dialog]').should('be.visible');
    cy.get('[data-discard-card=12-2]').click();
    cy.wait(1000);
    cy.get('[data-cy=submit-five-dialog]').click();
  });

  it('Playing Sixes', () => {
    cy.loadGameFixture(0, {
      p0Hand: [
        Card.THREE_OF_CLUBS,
        Card.SIX_OF_CLUBS,
        Card.EIGHT_OF_CLUBS,
        Card.NINE_OF_DIAMONDS,
        Card.JACK_OF_CLUBS,
        Card.JACK_OF_HEARTS,
        Card.QUEEN_OF_CLUBS,
      ],
      p0Points: [ Card.FIVE_OF_DIAMONDS, Card.TEN_OF_SPADES ],
      p0FaceCards: [ Card.EIGHT_OF_SPADES ],
      p1Hand: [ Card.ACE_OF_SPADES, Card.SIX_OF_SPADES, Card.JACK_OF_DIAMONDS, Card.JACK_OF_SPADES ],
      p1Points: [ Card.FOUR_OF_CLUBS ],
      p1FaceCards: [ Card.KING_OF_CLUBS, Card.EIGHT_OF_DIAMONDS ],
    });

    cy.get('[data-player-hand-card=11-0]').click();
    cy.get('[data-move-choice=jack]').click();
    cy.get('[data-opponent-point-card=4-0]').click();
    cy.get('[data-player-point-card]').should('have.length', 3);

    cy.playJackOpponent(Card.JACK_OF_DIAMONDS, Card.TEN_OF_SPADES);
    cy.get('[data-player-point-card]').should('have.length', 2);

    cy.get('[data-player-hand-card=11-2]').click();
    cy.get('[data-move-choice=jack]').click();
    cy.get('[data-opponent-point-card=10-3]').click();
    cy.get('[data-player-point-card]').should('have.length', 3);

    cy.playJackOpponent(Card.JACK_OF_SPADES, Card.TEN_OF_SPADES);
    cy.get('[data-player-point-card]').should('have.length', 2);

    cy.wait(1500);

    // Part to record: playing the 6
    cy.get('[data-player-hand-card=6-0]').click();
    cy.wait(800);

    cy.get('[data-move-choice=oneOff]').click();
    cy.wait(1000);

    cy.resolveOpponent();
  });

  it('Playing sevens', () => {
    cy.loadGameFixture(0, {
      p0Hand: [
        Card.SEVEN_OF_SPADES,
        Card.EIGHT_OF_CLUBS,
        Card.NINE_OF_HEARTS,
      ],
      p0Points: [ Card.NINE_OF_DIAMONDS ],
      p0FaceCards: [],
      p1Hand: [ Card.ACE_OF_DIAMONDS, Card.EIGHT_OF_HEARTS, Card.QUEEN_OF_CLUBS ],
      p1Points: [ Card.TEN_OF_HEARTS, Card.TEN_OF_SPADES ],
      p1FaceCards: [],
      topCard: Card.ACE_OF_CLUBS,
      secondCard: Card.JACK_OF_HEARTS,
    });
    cy.wait(1500);

    // START RECORDING //
    cy.get('[data-player-hand-card=7-3]').click();
    cy.wait(1000);
    cy.get('[data-move-choice=oneOff]').click();
    cy.wait(1000);
    cy.get('#waiting-for-opponent-counter-scrim').should('be.visible');
    cy.resolveOpponent();
    cy.wait(1000);
    cy.get('[data-second-card=11-2]').click();
    cy.wait(1000);
    cy.get('[data-move-choice=jack]').click();
    cy.wait(1000);
    cy.get('[data-opponent-point-card=10-3]').click();
  });

  it('Playing eights', () => {
    cy.loadGameFixture(0, {
      p0Hand: [
        Card.ACE_OF_CLUBS,
        Card.TWO_OF_DIAMONDS,
        Card.THREE_OF_SPADES,
        Card.FOUR_OF_CLUBS,
        Card.FOUR_OF_HEARTS,
        Card.EIGHT_OF_CLUBS,
        Card.NINE_OF_HEARTS,
      ],
      p0Points: [ Card.NINE_OF_CLUBS ],
      p0FaceCards: [],
      p1Hand: [ Card.TWO_OF_CLUBS, Card.TWO_OF_DIAMONDS,
        Card.TWO_OF_HEARTS, Card.QUEEN_OF_HEARTS, Card.QUEEN_OF_SPADES ],
      p1Points: [],
      p1FaceCards: [],
    });
    cy.wait(1500);

    // START RECORDING //
    cy.get('[data-player-hand-card=8-0]').click();
    cy.wait(1000);
    cy.get('[data-move-choice=faceCard]').click();
    cy.wait(1000);
  });

  it('Playing Nines', () => {
    cy.loadGameFixture(0, {
      p0Hand: [ Card.ACE_OF_SPADES, Card.NINE_OF_CLUBS, Card.TEN_OF_SPADES ],
      p0Points: [ Card.TEN_OF_HEARTS ],
      p0FaceCards: [],
      p1Hand: [ Card.FIVE_OF_HEARTS, Card.SIX_OF_SPADES, Card.JACK_OF_DIAMONDS ],
      p1Points: [ Card.TEN_OF_CLUBS ],
      p1FaceCards: [],
    });
    markClipStart();
    cy.wait(1500);

    // START RECORDING //
    // Player puts the Ten of Spades out for points
    cy.get('[data-player-hand-card]').should('have.length', 3);
    cy.get('[data-player-hand-card=10-3]').click();
    cy.wait(1000);
    cy.get('[data-move-choice=points]').click();
    cy.get('#turn-indicator').contains('OPPONENT\'S TURN');
    cy.wait(1500);

    // Opponent steals it with a Jack
    cy.playJackOpponent(Card.JACK_OF_DIAMONDS, Card.TEN_OF_SPADES);
    cy.get('#turn-indicator').contains('YOUR TURN');
    cy.wait(2500);

    // Player answers with a Nine on the Jack
    cy.get('[data-player-hand-card=9-0]').click();
    cy.wait(1200);
    cy.get('[data-move-choice=targetedOneOff]').click();
    cy.wait(1200);
    cy.get('[data-opponent-face-card=11-1]').click();
    cy.wait(1000);
    cy.get('#waiting-for-opponent-counter-scrim').should('be.visible');
    cy.resolveOpponent();

    // The topdeck animation: the Jack flips face down and travels to the deck, and the
    // Ten it was stealing returns to the player's points
    cy.get('[data-opponent-face-card=11-1]').should('not.exist');
    cy.get('[data-player-point-card=10-3]').should('exist');
    cy.wait(3000);
  });

  it('Plays a Nine to break check', () => {
    cy.loadGameFixture(0, {
      p0Hand: [ Card.ACE_OF_SPADES, Card.NINE_OF_CLUBS ],
      p0Points: [ Card.TEN_OF_HEARTS ],
      p0FaceCards: [],
      p1Hand: [ Card.TEN_OF_SPADES, Card.FIVE_OF_HEARTS ],
      p1Points: [ Card.TEN_OF_CLUBS ],
      p1FaceCards: [],
    });
    markClipStart();
    cy.wait(1500);

    // START RECORDING //
    // Player adds a point of their own
    playerPointsWithDelay(Card.ACE_OF_SPADES);

    // Opponent goes to 20 of the 21 they need -- any point card now wins for them
    opponentPointsWithDelay(Card.TEN_OF_SPADES);
    cy.get('#turn-indicator').contains('YOUR TURN');
    cy.wait(2500);

    // Player answers with a Nine on the point card that put them in check
    cy.get('[data-player-hand-card=9-0]').click();
    cy.wait(1200);
    cy.get('[data-move-choice=targetedOneOff]').click();
    cy.wait(1200);
    cy.get('[data-opponent-point-card=10-3]').click();
    cy.wait(1000);
    cy.get('#waiting-for-opponent-counter-scrim').should('be.visible');
    cy.resolveOpponent();

    // The Ten flips face down and travels to the deck, dropping the opponent back to 10
    cy.get('[data-opponent-point-card=10-3]').should('not.exist');
    cy.wait(3000);
  });

  it('Opponent plays a Nine on the player\'s glasses eight', () => {
    cy.loadGameFixture(0, {
      p0Hand: [ Card.ACE_OF_SPADES ],
      p0Points: [ Card.TEN_OF_HEARTS ],
      p0FaceCards: [ Card.EIGHT_OF_HEARTS ],
      p1Hand: [ Card.NINE_OF_CLUBS, Card.FIVE_OF_HEARTS, Card.KING_OF_SPADES ],
      p1Points: [ Card.TEN_OF_CLUBS ],
      p1FaceCards: [],
    });
    markClipStart();

    // The glasses eight has the opponent's hand face up
    cy.get('[data-opponent-hand-card=9-0]').should('be.visible');
    cy.wait(2000);

    // START RECORDING //
    // Player adds a point, handing over the turn
    playerPointsWithDelay(Card.ACE_OF_SPADES);

    // Opponent answers by topdecking the glasses
    cy.playTargetedOneOffOpponent(Card.NINE_OF_CLUBS, Card.EIGHT_OF_HEARTS);
    cy.get('#cannot-counter-dialog').should('be.visible');
    cy.wait(2000);
    cy.get('[data-cy=cannot-counter-resolve]').click();

    // The glasses flip face down, travel up and left to the deck, and the opponent's
    // hand goes back to card backs
    cy.get('[data-player-face-card=8-2]').should('not.exist');
    cy.get('[data-opponent-hand-card=9-0]').should('not.exist');
    cy.get('[data-opponent-hand-card]').should('have.length', 2);
    cy.wait(3000);
  });

  it('Loses to a jack steal then points for the win', () => {
    cy.loadGameFixture(0, {
      p0Hand: [ Card.TEN_OF_SPADES, Card.FIVE_OF_HEARTS ],
      p0Points: [],
      p0FaceCards: [ Card.KING_OF_HEARTS ],
      p1Hand: [ Card.JACK_OF_CLUBS, Card.EIGHT_OF_SPADES ],
      p1Points: [ Card.NINE_OF_DIAMONDS ],
      p1FaceCards: [],
    });
    markClipStart();

    cy.wait(1500);
    // START RECORDING //

    // Player plays the ten for points
    cy.get('[data-player-hand-card=10-3]').click();
    cy.wait(800);
    cy.get('[data-move-choice=points]').click();

    // Opponent steals the ten with a jack
    cy.wait(1200);
    cy.playJackOpponent(Card.JACK_OF_CLUBS, Card.TEN_OF_SPADES);

    // Player draws
    cy.wait(1200);
    cy.get('#deck').click();

    // Opponent plays the eight for points to win
    cy.wait(1200);
    cy.playPointsOpponent(Card.EIGHT_OF_SPADES);

    // Game over — hold ~3s for the game-over dialog's entrance animation
    cy.get('#game-over-dialog').should('be.visible');
    cy.wait(3000);
  });
});

describe('Playground as p1', () => {
  beforeEach(() => {
    cy.setupGameAsP1();
  });

  // Non-topic p1 clips go here.
});

describe('God Combo Tutorial', () => {
  describe('Player perspective (P0)', () => {
    beforeEach(() => {
      cy.setupGameAsP0();
    });

    it('Loses to god combo', () => {
      cy.loadGameFixture(0, {
        p0Hand: [
          Card.SIX_OF_DIAMONDS,
          Card.SEVEN_OF_CLUBS,
          Card.EIGHT_OF_CLUBS,
          Card.NINE_OF_DIAMONDS,
          Card.JACK_OF_HEARTS
        ],
        p0Points: [],
        p0FaceCards: [],
        p1Hand: [ Card.TEN_OF_SPADES, Card.TWO_OF_HEARTS ],
        p1Points: [],
        p1FaceCards: [ Card.KING_OF_CLUBS, Card.KING_OF_DIAMONDS, Card.QUEEN_OF_HEARTS ],
      });

      cy.wait(2000);

      cy.get('[data-player-hand-card=6-1]').click();
      cy.wait(500);
      cy.get('[data-move-choice=oneOff]').click();

      cy.get('#waiting-for-opponent-counter-scrim').should('be.visible');
      cy.wait(1000);

      cy.counterOpponent(Card.TWO_OF_HEARTS);
      cy.get('#cannot-counter-dialog')
        .should('be.visible');
      cy.wait(1000);

      cy.get('#cannot-counter-dialog')
        .should('be.visible')
        .get('[data-cy=cannot-counter-resolve]')
        .click();

      assertGameState(0, {
        p0Hand: [
          Card.SEVEN_OF_CLUBS,
          Card.EIGHT_OF_CLUBS,
          Card.NINE_OF_DIAMONDS,
          Card.JACK_OF_HEARTS
        ],
        p0Points: [],
        p0FaceCards: [],
        p1Hand: [ Card.TEN_OF_SPADES ],
        p1Points: [],
        p1FaceCards: [ Card.KING_OF_CLUBS, Card.KING_OF_DIAMONDS, Card.QUEEN_OF_HEARTS ],
        scrap: [
          Card.SIX_OF_DIAMONDS,
          Card.TWO_OF_HEARTS
        ]
      });

      cy.playPointsOpponent(Card.TEN_OF_SPADES);

      cy.get('#game-over-dialog').should('be.visible');
      cy.wait(1000);
    });
  });

  describe('Opponent perspective (P1)', () => {
    beforeEach(() => {
      cy.setupGameAsP1();
    });

    it('Both players glasses, player counters an ace and wins with points', () => {
      cy.loadGameFixture(1, {
        p0Hand: [ Card.ACE_OF_CLUBS ],
        p0Points: [],
        p0FaceCards: [ Card.EIGHT_OF_CLUBS ],
        p1Hand: [ Card.TWO_OF_HEARTS, Card.TEN_OF_DIAMONDS ],
        p1Points: [ Card.TEN_OF_SPADES, Card.NINE_OF_HEARTS ],
        p1FaceCards: [ Card.EIGHT_OF_SPADES, Card.QUEEN_OF_HEARTS ],
      });
      markClipStart();

      cy.wait(1500);

      // START RECORDING //

      // Opponent plays an Ace (would scrap all point cards)
      cy.playOneOffOpponent(Card.ACE_OF_CLUBS);
      cy.wait(1500);

      // Player counters with a Two to save their points
      cy.get('#counter-dialog')
        .should('be.visible')
        .get('[data-cy=counter]')
        .click();
      cy.wait(1000);

      cy.get('#choose-two-dialog')
        .should('be.visible')
        .get('[data-counter-dialog-card=2-2]')
        .click();
      cy.wait(1000);
      cy.get('#waiting-for-opponent-counter-scrim').should('be.visible');

      // Opponent resolves (declines to re-counter); the ace is negated
      cy.resolveOpponent();
      cy.wait(1000);
      cy.get('#turn-indicator').contains('YOUR TURN');

      // Player plays a point card for the win
      cy.get('[data-player-hand-card=10-1]').click();
      cy.wait(800);
      cy.get('[data-move-choice=points]').click();

      cy.get('#game-over-dialog').should('be.visible');
      cy.wait(1000);
    });

    it('Has God combo', () => {
      cy.loadGameFixture(1, {
        p0Hand: [
          Card.SIX_OF_DIAMONDS,
          Card.SEVEN_OF_CLUBS,
          Card.EIGHT_OF_CLUBS,
          Card.NINE_OF_DIAMONDS,
          Card.JACK_OF_HEARTS
        ],
        p0Points: [],
        p0FaceCards: [],
        p1Hand: [ Card.TEN_OF_SPADES, Card.TWO_OF_HEARTS ],
        p1Points: [],
        p1FaceCards: [ Card.KING_OF_CLUBS, Card.KING_OF_DIAMONDS, Card.QUEEN_OF_HEARTS ],
      });

      cy.wait(2000);

      cy.playOneOffOpponent(Card.SIX_OF_DIAMONDS);

      // Player Counters
      cy.get('#counter-dialog')
        .should('be.visible')
        .get('[data-cy=counter]')
        .click();
      cy.wait(1000);


      cy.get('#choose-two-dialog')
        .should('be.visible')
        .get('[data-counter-dialog-card=2-2]')
        .click();
      cy.wait(1000);
      cy.get('#waiting-for-opponent-counter-scrim').should('be.visible');

      // Opponent Resolves
      cy.resolveOpponent();
      cy.wait(1000);
      cy.get('#turn-indicator').contains('YOUR TURN');

      cy.get('[data-player-hand-card=10-3]').click();
      cy.wait(500);
      cy.get('[data-move-choice=points]').click();

      cy.get('#game-over-dialog').should('be.visible');
      cy.wait(1000);
    });
  });
});

describe('Offense Tutorial', () => {
  describe('Player perspective (P0)', () => {
    beforeEach(() => {
      cy.setupGameAsP0();
    });

    it('0 - Scuttle the glasses eight, then lose to a two for the win', () => {
      cy.loadGameFixture(0, {
        p0Hand: [ Card.NINE_OF_HEARTS, Card.EIGHT_OF_CLUBS, Card.EIGHT_OF_SPADES ],
        p0Points: [],
        p0FaceCards: [],
        p1Hand: [ Card.NINE_OF_DIAMONDS, Card.TEN_OF_SPADES, Card.TWO_OF_CLUBS ],
        p1Points: [ Card.EIGHT_OF_HEARTS ],
        p1FaceCards: [],
      });
      markClipStart();

      cy.wait(1500);
      // START RECORDING //

      // Player plays 9H for points
      cy.get('[data-player-hand-card=9-2]').click();
      cy.wait(800);
      cy.get('[data-move-choice=points]').click();

      // Opponent plays 9D for points
      cy.wait(1200);
      cy.playPointsOpponent(Card.NINE_OF_DIAMONDS);

      // Player scuttles opponent's 8H (points) with 8S
      cy.wait(1200);
      cy.get('[data-player-hand-card=8-3]').click();
      cy.wait(800);
      cy.get('[data-move-choice=scuttle]').click();
      cy.wait(800);
      cy.get('[data-opponent-point-card=8-2]').click();

      // Opponent plays 10S for points
      cy.wait(1200);
      cy.playPointsOpponent(Card.TEN_OF_SPADES);

      // Player draws
      cy.wait(1200);
      cy.get('#deck').click();

      // Opponent plays 2C for the win
      cy.wait(1200);
      cy.playPointsOpponent(Card.TWO_OF_CLUBS);

      cy.get('#game-over-dialog').should('be.visible');
      cy.wait(1000);
    });

    it('3 - Resolve an ace, then win with a king out', () => {
      cy.loadGameFixture(0, {
        p0Hand: [ Card.TEN_OF_HEARTS, Card.FOUR_OF_CLUBS, Card.SIX_OF_SPADES ],
        p0Points: [],
        p0FaceCards: [ Card.KING_OF_CLUBS ],
        p1Hand: [ Card.ACE_OF_DIAMONDS, Card.EIGHT_OF_CLUBS ],
        p1Points: [],
        p1FaceCards: [],
      });
      markClipStart();

      cy.wait(1500);
      // START RECORDING //

      // Player plays the six for points
      cy.get('[data-player-hand-card=6-3]').click();
      cy.wait(800);
      cy.get('[data-move-choice=points]').click();

      // Opponent plays an ace; player cannot counter and lets it resolve
      cy.wait(1200);
      cy.playOneOffOpponent(Card.ACE_OF_DIAMONDS);
      cy.wait(1200);
      cy.get('#cannot-counter-dialog')
        .should('be.visible')
        .get('[data-cy=cannot-counter-resolve]')
        .click();

      // Player plays the ten for points
      cy.wait(1200);
      cy.get('[data-player-hand-card=10-2]').click();
      cy.wait(800);
      cy.get('[data-move-choice=points]').click();

      // Opponent draws
      cy.wait(1200);
      cy.drawCardOpponent();

      // Player plays the four for the win
      cy.wait(1200);
      cy.get('[data-player-hand-card=4-0]').click();
      cy.wait(800);
      cy.get('[data-move-choice=points]').click();

      cy.get('#game-over-dialog').should('be.visible');
      cy.wait(1000);
    });

    it('4 - An ace scraps points even through a queen', () => {
      cy.loadGameFixture(0, {
        p0Hand: [
          Card.NINE_OF_CLUBS, Card.NINE_OF_DIAMONDS, Card.NINE_OF_HEARTS, Card.NINE_OF_SPADES,
          Card.TEN_OF_CLUBS, Card.TEN_OF_DIAMONDS, Card.TEN_OF_HEARTS, Card.TEN_OF_SPADES,
        ],
        p0Points: [],
        p0FaceCards: [ Card.QUEEN_OF_SPADES ],
        p1Hand: [
          Card.ACE_OF_CLUBS, Card.TWO_OF_CLUBS, Card.THREE_OF_CLUBS, Card.FOUR_OF_CLUBS,
          Card.FIVE_OF_CLUBS, Card.SIX_OF_CLUBS, Card.SEVEN_OF_CLUBS, Card.EIGHT_OF_CLUBS,
        ],
        p1Points: [],
        p1FaceCards: [],
      });
      markClipStart();

      cy.wait(1500);
      // START RECORDING //

      // Player plays a nine for points
      cy.get('[data-player-hand-card=9-0]').click();
      cy.wait(800);
      cy.get('[data-move-choice=points]').click();

      // Opponent plays an eight for points
      cy.wait(1200);
      cy.playPointsOpponent(Card.EIGHT_OF_CLUBS);

      // Player plays another nine for points
      cy.wait(1200);
      cy.get('[data-player-hand-card=9-1]').click();
      cy.wait(800);
      cy.get('[data-move-choice=points]').click();

      // Opponent plays an ace; the queen does NOT protect points from an ace
      cy.wait(1200);
      cy.playOneOffOpponent(Card.ACE_OF_CLUBS);
      cy.wait(1200);
      cy.get('#cannot-counter-dialog')
        .should('be.visible')
        .get('[data-cy=cannot-counter-resolve]')
        .click();
      cy.wait(1500);
    });

    it('5 - Counter the ace, then win with points', () => {
      cy.loadGameFixture(0, {
        p0Hand: [ Card.TEN_OF_HEARTS, Card.TEN_OF_SPADES, Card.TWO_OF_CLUBS, Card.FOUR_OF_CLUBS ],
        p0Points: [],
        p0FaceCards: [],
        p1Hand: [ Card.FIVE_OF_DIAMONDS, Card.ACE_OF_DIAMONDS, Card.EIGHT_OF_DIAMONDS, Card.EIGHT_OF_HEARTS ],
        p1Points: [],
        p1FaceCards: [],
      });
      markClipStart();

      cy.wait(1500);
      // START RECORDING //

      // Player plays the lower ten (hearts) for points
      cy.get('[data-player-hand-card=10-2]').click();
      cy.wait(800);
      cy.get('[data-move-choice=points]').click();

      // Opponent draws
      cy.wait(1200);
      cy.drawCardOpponent();

      // Player plays the second ten (spades) for points
      cy.wait(1200);
      cy.get('[data-player-hand-card=10-3]').click();
      cy.wait(800);
      cy.get('[data-move-choice=points]').click();

      // Opponent plays an ace
      cy.wait(1200);
      cy.playOneOffOpponent(Card.ACE_OF_DIAMONDS);
      cy.wait(1200);

      // Player counters with a two
      cy.get('#counter-dialog')
        .should('be.visible')
        .get('[data-cy=counter]')
        .click();
      cy.wait(1000);
      cy.get('#choose-two-dialog')
        .should('be.visible')
        .get('[data-counter-dialog-card=2-0]')
        .click();
      cy.wait(1000);
      cy.get('#waiting-for-opponent-counter-scrim').should('be.visible');

      // Opponent resolves (declines to re-counter); the ace is negated
      cy.resolveOpponent();
      cy.wait(1000);
      cy.get('#turn-indicator').contains('YOUR TURN');

      // Player plays the four for the win
      cy.get('[data-player-hand-card=4-0]').click();
      cy.wait(800);
      cy.get('[data-move-choice=points]').click();

      cy.get('#game-over-dialog').should('be.visible');
      cy.wait(1000);
    });

    it('6 - Counter battle: player counters, opponent counters back, the ace resolves', () => {
      cy.loadGameFixture(0, {
        p0Hand: [ Card.TEN_OF_HEARTS, Card.TEN_OF_SPADES, Card.TWO_OF_CLUBS, Card.FOUR_OF_CLUBS ],
        p0Points: [],
        p0FaceCards: [],
        p1Hand: [ Card.FIVE_OF_DIAMONDS, Card.ACE_OF_DIAMONDS, Card.TWO_OF_HEARTS, Card.EIGHT_OF_DIAMONDS ],
        p1Points: [],
        p1FaceCards: [],
      });
      markClipStart();

      cy.wait(1500);
      // START RECORDING //

      // Player plays the lower ten for points
      cy.get('[data-player-hand-card=10-2]').click();
      cy.wait(800);
      cy.get('[data-move-choice=points]').click();

      // Opponent draws
      cy.wait(1200);
      cy.drawCardOpponent();

      // Player plays the second ten for points
      cy.wait(1200);
      cy.get('[data-player-hand-card=10-3]').click();
      cy.wait(800);
      cy.get('[data-move-choice=points]').click();

      // Opponent plays an ace
      cy.wait(1200);
      cy.playOneOffOpponent(Card.ACE_OF_DIAMONDS);
      cy.wait(1200);

      // Player counters with a two
      cy.get('#counter-dialog')
        .should('be.visible')
        .get('[data-cy=counter]')
        .click();
      cy.wait(1000);
      cy.get('#choose-two-dialog')
        .should('be.visible')
        .get('[data-counter-dialog-card=2-0]')
        .click();
      cy.wait(1000);
      cy.get('#waiting-for-opponent-counter-scrim').should('be.visible');

      // Opponent counters back with their own two
      cy.counterOpponent(Card.TWO_OF_HEARTS);
      cy.wait(1200);

      // Player cannot counter again; resolves the stack, so the ace takes effect
      cy.get('#cannot-counter-dialog')
        .should('be.visible')
        .get('[data-cy=cannot-counter-resolve]')
        .click();
      cy.wait(1500);
    });

    it('7 - A hand full of options', () => {
      cy.loadGameFixture(0, {
        p0Hand: [
          Card.QUEEN_OF_SPADES, Card.JACK_OF_HEARTS, Card.SIX_OF_CLUBS,
          Card.TWO_OF_DIAMONDS, Card.NINE_OF_CLUBS, Card.TEN_OF_DIAMONDS,
        ],
        p0Points: [],
        p0FaceCards: [],
        p1Hand: [
          Card.ACE_OF_CLUBS, Card.ACE_OF_DIAMONDS, Card.ACE_OF_HEARTS, Card.ACE_OF_SPADES,
          Card.THREE_OF_CLUBS, Card.THREE_OF_DIAMONDS, Card.THREE_OF_HEARTS, Card.THREE_OF_SPADES,
        ],
        p1Points: [],
        p1FaceCards: [],
      });
      markClipStart();

      // Static display of the player's hand and options
      cy.wait(3000);
    });

    it('8 - Scuttle battle, then win with a king out', () => {
      cy.loadGameFixture(0, {
        p0Hand: [
          Card.KING_OF_CLUBS, Card.FOUR_OF_CLUBS, Card.SEVEN_OF_HEARTS,
          Card.NINE_OF_CLUBS, Card.TEN_OF_DIAMONDS,
        ],
        p0Points: [],
        p0FaceCards: [],
        p1Hand: [ Card.NINE_OF_DIAMONDS, Card.TEN_OF_SPADES, Card.THREE_OF_CLUBS, Card.THREE_OF_HEARTS ],
        p1Points: [],
        p1FaceCards: [],
      });
      markClipStart();

      cy.wait(1500);
      // START RECORDING //

      // Player plays the king
      cy.get('[data-player-hand-card=13-0]').click();
      cy.wait(800);
      cy.get('[data-move-choice=faceCard]').click();

      // Opponent draws
      cy.wait(1200);
      cy.drawCardOpponent();

      // Player plays the seven for points
      cy.wait(1200);
      cy.get('[data-player-hand-card=7-2]').click();
      cy.wait(800);
      cy.get('[data-move-choice=points]').click();

      // Opponent scuttles the seven with the nine of diamonds
      cy.wait(1200);
      cy.scuttleOpponent(Card.NINE_OF_DIAMONDS, Card.SEVEN_OF_HEARTS);

      // Player plays the nine of clubs for points
      cy.wait(1200);
      cy.get('[data-player-hand-card=9-0]').click();
      cy.wait(800);
      cy.get('[data-move-choice=points]').click();

      // Opponent scuttles the nine with the ten of spades
      cy.wait(1200);
      cy.scuttleOpponent(Card.TEN_OF_SPADES, Card.NINE_OF_CLUBS);

      // Player plays the ten of diamonds for points
      cy.wait(1200);
      cy.get('[data-player-hand-card=10-1]').click();
      cy.wait(800);
      cy.get('[data-move-choice=points]').click();

      // Opponent draws
      cy.wait(1200);
      cy.drawCardOpponent();

      // Player plays the four for the win
      cy.wait(1200);
      cy.get('[data-player-hand-card=4-0]').click();
      cy.wait(800);
      cy.get('[data-move-choice=points]').click();

      cy.get('#game-over-dialog').should('be.visible');
      cy.wait(1000);
    });
  });

  describe('Opponent perspective (P1)', () => {
    beforeEach(() => {
      cy.setupGameAsP1();
    });

    it('1 - An ace scraps two of the players tens', () => {
      cy.loadGameFixture(1, {
        p0Hand: [ Card.ACE_OF_CLUBS ],
        p0Points: [],
        p0FaceCards: [],
        p1Hand: [ Card.THREE_OF_CLUBS ],
        p1Points: [ Card.TEN_OF_SPADES, Card.TEN_OF_HEARTS ],
        p1FaceCards: [],
      });
      markClipStart();

      cy.wait(1500);
      // START RECORDING //

      // Opponent plays an ace
      cy.playOneOffOpponent(Card.ACE_OF_CLUBS);
      cy.wait(1200);

      // Player cannot counter; lets it resolve, scrapping both tens
      cy.get('#cannot-counter-dialog')
        .should('be.visible')
        .get('[data-cy=cannot-counter-resolve]')
        .click();
      cy.wait(1500);
    });

    it('2 - A six destroys two of the players kings', () => {
      cy.loadGameFixture(1, {
        p0Hand: [ Card.SIX_OF_CLUBS ],
        p0Points: [],
        p0FaceCards: [],
        p1Hand: [ Card.THREE_OF_CLUBS ],
        p1Points: [],
        p1FaceCards: [ Card.KING_OF_SPADES, Card.KING_OF_HEARTS ],
      });
      markClipStart();

      cy.wait(1500);
      // START RECORDING //

      // Opponent plays a six
      cy.playOneOffOpponent(Card.SIX_OF_CLUBS);
      cy.wait(1200);

      // Player cannot counter; lets it resolve, scrapping both kings
      cy.get('#cannot-counter-dialog')
        .should('be.visible')
        .get('[data-cy=cannot-counter-resolve]')
        .click();
      cy.wait(1500);
    });

    it('9 - Scuttle recovery: player wins behind a glasses eight', () => {
      cy.loadGameFixture(1, {
        p0Hand: [ Card.TEN_OF_HEARTS ],
        p0Points: [],
        p0FaceCards: [],
        p1Hand: [ Card.TEN_OF_CLUBS, Card.ACE_OF_CLUBS ],
        p1Points: [ Card.TEN_OF_SPADES, Card.ACE_OF_DIAMONDS ],
        p1FaceCards: [ Card.EIGHT_OF_CLUBS ],
      });
      markClipStart();

      cy.wait(1500);
      // START RECORDING //

      // Opponent scuttles the player's ace of diamonds with the ten of hearts
      cy.scuttleOpponent(Card.TEN_OF_HEARTS, Card.ACE_OF_DIAMONDS);
      cy.wait(1200);

      // Player plays the ten of clubs for points
      cy.get('[data-player-hand-card=10-0]').click();
      cy.wait(800);
      cy.get('[data-move-choice=points]').click();

      // Opponent draws
      cy.wait(1200);
      cy.drawCardOpponent();

      // Player plays the ace of clubs for the win
      cy.wait(1200);
      cy.get('[data-player-hand-card=1-0]').click();
      cy.wait(800);
      cy.get('[data-move-choice=points]').click();

      cy.get('#game-over-dialog').should('be.visible');
      cy.wait(1000);
    });
  });
});
