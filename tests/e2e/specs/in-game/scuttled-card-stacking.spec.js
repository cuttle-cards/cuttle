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
    const scuttlingCard = pointCard.querySelector(`[data-scuttled-by="${scuttledBy}"]`);
    const jacks = pointCard.parentElement.querySelector('.jacks-container');
    expect(jacks, 'jacks container').to.exist;
    expect(jacks.querySelector('.jack'), 'attached jack').to.exist;

    const win = pointCard.ownerDocument.defaultView;
    const zIndex = (element) => {
      const value = Number(win.getComputedStyle(element).zIndex);
      return Number.isNaN(value) ? 0 : value;
    };
    expect(zIndex(pointCard), 'point card stacking order').to.be.greaterThan(zIndex(jacks));
    expect(win.getComputedStyle(scuttlingCard).pointerEvents, 'scuttling card pointer events').to.equal('none');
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
