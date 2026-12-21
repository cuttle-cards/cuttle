import { Card } from '../../fixtures/cards';
import { threePlayerSeats } from '../../support/helpers';

const cardSelector = (card) => `${card.rank}-${card.suit}`;

const viewports = [
  [ 'desktop', 1280, 800 ],
  [ 'narrow', 390, 844 ],
];

function assertScuttlingCardAboveJacks(pointCardSelector, scuttledBy) {
  cy.get(`${pointCardSelector}:has([data-scuttled-by="${scuttledBy}"])`).should(($pointCard) => {
    const [ pointCard ] = $pointCard;
    const doc = pointCard.ownerDocument;
    const win = doc.defaultView;
    const scuttlingCard = pointCard.querySelector(`[data-scuttled-by="${scuttledBy}"]`);
    const jacks = pointCard.parentElement.querySelector('.jacks-container');
    const jack = jacks?.querySelector('.jack');
    expect(jacks, 'jacks container').to.exist;
    expect(jack, 'attached jack').to.exist;
    expect(win.getComputedStyle(scuttlingCard).pointerEvents, 'scuttling card pointer events').to.equal('none');

    const scutRect = scuttlingCard.getBoundingClientRect();
    const jackRect = jack.getBoundingClientRect();

    const overlap = {
      left: Math.max(scutRect.left, jackRect.left),
      right: Math.min(scutRect.right, jackRect.right),
      top: Math.max(scutRect.top, jackRect.top),
      bottom: Math.min(scutRect.bottom, jackRect.bottom),
    };
    expect(overlap.right, 'scuttling card overlaps jack horizontally').to.be.greaterThan(overlap.left);
    expect(overlap.bottom, 'scuttling card overlaps jack vertically').to.be.greaterThan(overlap.top);

    const overlapX = (overlap.left + overlap.right) / 2;
    const overlapY = (overlap.top + overlap.bottom) / 2;

    // Temporarily restore pointer events to sample the paint order: the scuttling card must be on top.
    scuttlingCard.style.pointerEvents = 'auto';
    const topAtOverlap = doc.elementFromPoint(overlapX, overlapY);
    scuttlingCard.style.pointerEvents = '';
    expect(topAtOverlap, 'topmost element where scuttling card covers jack').to.equal(scuttlingCard);

    // Without the override, clicks at that overlap fall through to the jack.
    const clickTarget = doc.elementFromPoint(overlapX, overlapY);
    expect(jack === clickTarget || jack.contains(clickTarget), 'jack receives overlap clicks').to.equal(true);

    // A part of the jack outside the scuttling card still paints above the target card face.
    const jackPoints = [
      [ jackRect.right - 4, jackRect.top + 4 ],
      [ jackRect.left + 4, jackRect.top + 4 ],
      [ jackRect.right - 4, jackRect.bottom - 4 ],
    ];
    const outsideScut = ([ x, y ]) =>
      x < scutRect.left || x > scutRect.right || y < scutRect.top || y > scutRect.bottom;
    const visibleJackPoint = jackPoints.find(outsideScut);
    expect(visibleJackPoint, 'visible jack point outside scuttling card').to.exist;
    const jackPaintTarget = doc.elementFromPoint(...visibleJackPoint);
    expect(jack === jackPaintTarget || jack.contains(jackPaintTarget), 'jack paints above target card face')
      .to.equal(true);
  });
}

viewports.forEach(([ name, width, height ]) => {
  describe(`Scuttled card stacking at two players (${name})`, () => {
    beforeEach(() => {
      cy.viewport(width, height);
      cy.setupGameAsP0();
      cy.loadGameFixture(0, {
        p0Hand: [ Card.JACK_OF_CLUBS ],
        p0Points: [],
        p0FaceCards: [],
        p1Hand: [ Card.TEN_OF_HEARTS ],
        p1Points: [ Card.SEVEN_OF_HEARTS ],
        p1FaceCards: [],
      });
    });

    it('Renders the scuttling card above jacks attached to the target', () => {
      cy.get(`[data-player-hand-card="${cardSelector(Card.JACK_OF_CLUBS)}"]`).click();
      cy.get('[data-move-choice="jack"]').click();
      cy.get(`[data-opponent-point-card="${cardSelector(Card.SEVEN_OF_HEARTS)}"]`).click();

      cy.get(`[data-player-point-card="${cardSelector(Card.SEVEN_OF_HEARTS)}"]`).should('exist');
      cy.get(`.jacks-container [data-player-face-card="${cardSelector(Card.JACK_OF_CLUBS)}"]`).should('exist');

      cy.scuttleOpponent(Card.TEN_OF_HEARTS, Card.SEVEN_OF_HEARTS);

      assertScuttlingCardAboveJacks(
        `[data-player-point-card="${cardSelector(Card.SEVEN_OF_HEARTS)}"]`,
        cardSelector(Card.TEN_OF_HEARTS),
      );
    });
  });

  describe(`Scuttled card stacking at three players (${name})`, () => {
    const seats = threePlayerSeats(2);

    beforeEach(() => {
      cy.viewport(width, height);
      cy.setupThreePlayerGame(2);
      cy.loadGameFixture(2, {
        p0Hand: [ Card.JACK_OF_CLUBS ],
        p0Points: [],
        p0FaceCards: [],
        p1Hand: [ Card.TEN_OF_HEARTS ],
        p1Points: [ Card.SEVEN_OF_HEARTS ],
        p1FaceCards: [],
        p2Hand: [ Card.NINE_OF_DIAMONDS ],
        p2Points: [],
        p2FaceCards: [],
      });
    });

    it('Renders the scuttling card above jacks attached to the target', () => {
      const targetStrip = '[data-opponent-seat="0"]';
      const targetPoint = `${targetStrip} [data-opponent-point-card="${cardSelector(Card.SEVEN_OF_HEARTS)}"]`;
      const targetJack = `${targetStrip} .jacks-container [data-opponent-face-card="${cardSelector(Card.JACK_OF_CLUBS)}"]`;

      cy.recoverSessionOpponent(seats[0]);
      cy.playJackOpponent(Card.JACK_OF_CLUBS, Card.SEVEN_OF_HEARTS);
      cy.get(targetPoint).should('exist');
      cy.get(targetJack).should('exist');

      cy.recoverSessionOpponent(seats[1]);
      cy.scuttleOpponent(Card.TEN_OF_HEARTS, Card.SEVEN_OF_HEARTS);

      assertScuttlingCardAboveJacks(targetPoint, cardSelector(Card.TEN_OF_HEARTS));
    });
  });
});
