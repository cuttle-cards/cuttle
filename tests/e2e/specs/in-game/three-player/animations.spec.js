import { Card } from '../../../fixtures/cards';
import { threePlayerSeats } from '../../../support/helpers';

// The page plays from p2, so p0 (whose turn it is first) is the next seat, in the top strip, and p1
// the previous seat, in the middle strip. On this wide window the deck and scrap sit right of your panel
const seats = threePlayerSeats(2);
const SLIDE = 32;
const UP = -SLIDE;
const DOWN = SLIDE;
const DECK = SLIDE;
const SCRAP = SLIDE;

const fixture = {
  p0Hand: [ Card.JACK_OF_CLUBS, Card.NINE_OF_CLUBS, Card.THREE_OF_CLUBS, Card.FIVE_OF_CLUBS, Card.TEN_OF_SPADES ],
  p0Points: [ Card.SIX_OF_CLUBS ],
  p0FaceCards: [],
  p1Hand: [ Card.TEN_OF_HEARTS, Card.ACE_OF_HEARTS ],
  p1Points: [ Card.SEVEN_OF_HEARTS ],
  p1FaceCards: [],
  p2Hand: [ Card.NINE_OF_DIAMONDS, Card.ACE_OF_DIAMONDS ],
  p2Points: [ Card.EIGHT_OF_DIAMONDS ],
  p2FaceCards: [],
  scrap: [ Card.FOUR_OF_SPADES ],
};

const cardSelector = (card) => `${card.rank}-${card.suit}`;
const topStrip = '[data-opponent-seat=0]';
const middleStrip = '[data-opponent-seat=1]';
const yourPanel = '#player-panel';

/**
 * Waits for the element to be mid-transition, then checks the offset it slides from (entering) or
 * toward (leaving)
 */
function assertSlide(selector, { x, y }) {
  cy.get(selector).should(([ el ]) => {
    const { style } = el;
    expect(style.getPropertyValue('--seat-dx'), `${selector} --seat-dx`).to.eq(`${x}px`);
    expect(style.getPropertyValue('--seat-dy'), `${selector} --seat-dy`).to.eq(`${y}px`);
  });
}

const enteringPointCard = (seat, card) =>
  `${seat} .point-slot.seat-move-enter-active:has([data-opponent-point-card="${cardSelector(card)}"])`;
const leavingPointCard = (seat, card, selector = 'data-opponent-point-card') =>
  `${seat} .point-slot.seat-move-leave-active:has([${selector}="${cardSelector(card)}"])`;

// The page holds no Two, so it is offered only the chance to resolve
function resolveAsPlayer() {
  cy.get('[data-cy=cannot-counter-resolve]').click();
}

// p0's one-off: p1 declines to counter, and the page, last in line, resolves
function p0OneOffResolves() {
  cy.window()
    .its('cuttle.gameStore.oneOff')
    .should('not.be.null');
  cy.recoverSessionOpponent(seats[1]);
  cy.declineCounterOpponent();
  resolveAsPlayer();
}

function opponentDraws(pNum) {
  cy.recoverSessionOpponent(seats[pNum]);
  cy.drawCardOpponent();
}

describe('Seat-aware animations on the three-player board', () => {
  beforeEach(() => {
    cy.setupThreePlayerGame(2);
    cy.loadGameFixture(2, fixture);
  });

  describe('Steals', () => {
    it('Moves a card stolen from the middle strip up into the top strip', () => {
      cy.recoverSessionOpponent(seats[0]);
      cy.playJackOpponent(Card.JACK_OF_CLUBS, Card.SEVEN_OF_HEARTS);

      assertSlide(leavingPointCard(middleStrip, Card.SEVEN_OF_HEARTS), { x: 0, y: UP });
      assertSlide(enteringPointCard(topStrip, Card.SEVEN_OF_HEARTS), { x: 0, y: DOWN });
    });

    it('Moves a card stolen from your panel up into the thief\'s strip', () => {
      cy.recoverSessionOpponent(seats[0]);
      cy.playJackOpponent(Card.JACK_OF_CLUBS, Card.EIGHT_OF_DIAMONDS);

      assertSlide(leavingPointCard(yourPanel, Card.EIGHT_OF_DIAMONDS, 'data-player-point-card'), { x: 0, y: UP });
      assertSlide(enteringPointCard(topStrip, Card.EIGHT_OF_DIAMONDS), { x: 0, y: DOWN });
    });
  });

  describe('Scuttles', () => {
    it('Slides the scuttler in from above when the top strip scuttles the middle one', () => {
      cy.recoverSessionOpponent(seats[0]);
      cy.scuttleOpponent(Card.TEN_OF_SPADES, Card.SEVEN_OF_HEARTS);

      cy.get(`${middleStrip} [data-scuttled-by="${cardSelector(Card.TEN_OF_SPADES)}"]`)
        .should('have.class', 'scuttled-by-opponent');
    });

    it('Slides the scuttler in from above when an opponent scuttles you', () => {
      cy.recoverSessionOpponent(seats[0]);
      cy.scuttleOpponent(Card.TEN_OF_SPADES, Card.EIGHT_OF_DIAMONDS);

      cy.get(`${yourPanel} [data-scuttled-by="${cardSelector(Card.TEN_OF_SPADES)}"]`)
        .should('have.class', 'scuttled-by-opponent');
    });

    it('Slides the scuttler in from below when the middle strip scuttles the top one', () => {
      opponentDraws(0);
      cy.recoverSessionOpponent(seats[1]);
      cy.scuttleOpponent(Card.TEN_OF_HEARTS, Card.SIX_OF_CLUBS);

      cy.get(`${topStrip} [data-scuttled-by="${cardSelector(Card.TEN_OF_HEARTS)}"]`)
        .should('have.class', 'scuttled-by-player');
    });
  });

  describe('A Nine\'s topdeck leaves toward the deck', () => {
    it('From the middle strip', () => {
      cy.recoverSessionOpponent(seats[0]);
      cy.playTargetedOneOffOpponent(Card.NINE_OF_CLUBS, Card.SEVEN_OF_HEARTS);
      p0OneOffResolves();

      assertSlide(leavingPointCard(middleStrip, Card.SEVEN_OF_HEARTS), { x: DECK, y: DOWN });
    });

    it('From your panel', () => {
      cy.recoverSessionOpponent(seats[0]);
      cy.playTargetedOneOffOpponent(Card.NINE_OF_CLUBS, Card.EIGHT_OF_DIAMONDS);
      p0OneOffResolves();

      assertSlide(leavingPointCard(yourPanel, Card.EIGHT_OF_DIAMONDS, 'data-player-point-card'), {
        x: DECK,
        y: 0,
      });
    });

    it('From the top strip', () => {
      opponentDraws(0);
      opponentDraws(1);
      cy.get(`[data-player-hand-card=${cardSelector(Card.NINE_OF_DIAMONDS)}]`).click();
      cy.get('[data-move-choice=targetedOneOff]').click();
      cy.get(`${topStrip} [data-opponent-point-card=${cardSelector(Card.SIX_OF_CLUBS)}]`).click();
      // p0 declines to counter, then p1, last in line, resolves
      cy.window()
        .its('cuttle.gameStore.oneOff')
        .should('not.be.null');
      cy.recoverSessionOpponent(seats[0]);
      cy.declineCounterOpponent();
      cy.recoverSessionOpponent(seats[1]);
      cy.resolveOpponent();

      assertSlide(leavingPointCard(topStrip, Card.SIX_OF_CLUBS), { x: DECK, y: DOWN });
    });
  });

  describe('Draws', () => {
    it('Bring an opponent\'s card up from the deck below, and yours in from the deck on the right', () => {
      opponentDraws(0);
      assertSlide(`${topStrip} .hand-card.seat-move-enter-active`, { x: 0, y: DOWN });

      opponentDraws(1);
      assertSlide(`${middleStrip} .hand-card.seat-move-enter-active`, { x: 0, y: DOWN });

      cy.get('#deck').click();
      assertSlide(`${yourPanel} .hand-card.seat-move-enter-active`, { x: DECK, y: 0 });
    });

    it('Bring your card down from above on a window taller than it is wide', () => {
      cy.viewport(768, 1024);
      opponentDraws(0);
      opponentDraws(1);
      cy.get('#deck').click();
      assertSlide(`${yourPanel} .hand-card.seat-move-enter-active`, { x: 0, y: UP });
    });

    // A Nine leaves its target face up on the deck, so the code knows the card came from there. Its draw
    // still comes straight on, like any other
    it('Bring a revealed card straight up into an opponent\'s hand', () => {
      cy.recoverSessionOpponent(seats[0]);
      cy.playTargetedOneOffOpponent(Card.NINE_OF_CLUBS, Card.SEVEN_OF_HEARTS);
      p0OneOffResolves();
      cy.get(`[data-revealed-top-card=${cardSelector(Card.SEVEN_OF_HEARTS)}]`).should('be.visible');

      opponentDraws(1);
      assertSlide(
        `${middleStrip} .hand-card.seat-move-enter-active[data-opponent-hand-card="${cardSelector(Card.SEVEN_OF_HEARTS)}"]`,
        { x: 0, y: DOWN },
      );
    });

    // p1 plays the Nine, the turn before the page's, so the page is next to draw
    it('Bring a revealed card straight across into your hand', () => {
      cy.loadGameFixture(2, { ...fixture, p1Hand: [ Card.NINE_OF_SPADES, Card.ACE_OF_HEARTS ] });
      opponentDraws(0);
      cy.recoverSessionOpponent(seats[1]);
      cy.playTargetedOneOffOpponent(Card.NINE_OF_SPADES, Card.EIGHT_OF_DIAMONDS);
      // The page holds no Two and isn't last in line, so it declines; p0, last, resolves
      cy.get('[data-cy=cannot-counter-resolve]').click();
      cy.recoverSessionOpponent(seats[0]);
      cy.resolveOpponent();
      cy.get(`[data-revealed-top-card=${cardSelector(Card.EIGHT_OF_DIAMONDS)}]`).should('be.visible');

      cy.get('#deck').click();
      assertSlide(
        `${yourPanel} .hand-card.seat-move-enter-active[data-player-hand-card="${cardSelector(Card.EIGHT_OF_DIAMONDS)}"]`,
        { x: DECK, y: 0 },
      );
    });
  });

  describe('Discards and the Three', () => {
    it('Sends a Five\'s discard down from the top strip toward the scrap', () => {
      cy.recoverSessionOpponent(seats[0]);
      cy.playOneOffOpponent(Card.FIVE_OF_CLUBS);
      p0OneOffResolves();
      cy.recoverSessionOpponent(seats[0]);
      cy.resolveFiveOpponent(Card.THREE_OF_CLUBS);

      assertSlide(
        `${topStrip} .hand-card.seat-move-leave-active[data-opponent-hand-card="${cardSelector(Card.THREE_OF_CLUBS)}"]`,
        { x: SCRAP, y: DOWN },
      );
    });

    // Both opponents' strips sit above the scrap, so the card heads up for either, as toward the one
    // opponent at two players
    it('Sends the card a Three chooses up toward the opponent who chose it', () => {
      cy.recoverSessionOpponent(seats[0]);
      cy.playOneOffOpponent(Card.THREE_OF_CLUBS);
      p0OneOffResolves();
      cy.recoverSessionOpponent(seats[0]);
      cy.resolveThreeOpponent(Card.FOUR_OF_SPADES);

      cy.get(`[data-three-target="${cardSelector(Card.FOUR_OF_SPADES)}"].threes-opponent-leave-active`).should('exist');
    });
  });
});
