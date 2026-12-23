import { Card } from '../../../fixtures/cards';

const cards = '[data-opponent-hand-card]';
const hiddenCards = '[data-opponent-hand-card=""]';
const fixture = {
  p0Hand: [ Card.EIGHT_OF_SPADES, Card.ACE_OF_CLUBS ],
  p0Points: [],
  p0FaceCards: [],
  p1Hand: [ Card.THREE_OF_CLUBS, Card.NINE_OF_DIAMONDS, Card.KING_OF_HEARTS ],
  p1Points: [],
  p1FaceCards: [],
};

// Fixture changes exercise both directions without changing the game's rule that
// cards already seen through glasses remain public after those glasses are scrapped.
for (const [ width, height ] of [ [ 1280, 800 ], [ 390, 844 ] ]) {
  describe(`Opponent hand transitions at ${width}px`, () => {
    beforeEach(() => {
      cy.viewport(width, height);
      cy.setupGameAsP0();
    });

    it('Flips both ways on the same fixed-size card slots', () => {
      cy.loadGameFixture(0, fixture);
      cy.get(hiddenCards).should('have.length', 3);
      cy.get(`${cards} .opponent-card-back`).should('have.length', 3);
      cy.get(cards).then(($cards) => {
        const nodes = [ ...$cards ];
        const sizes = nodes.map((node) => node.getBoundingClientRect());
        const turns = [];
        cy.document().then((doc) => {
          doc.addEventListener('transitionrun', (event) => {
            if (event.target.closest('.opponent-card-surface')) {
              turns.push({ classes: event.target.className, property: event.propertyName });
            }
          });
        });
        const checkSlots = () => {
          cy.get(cards).should(($current) => {
            expect([ ...$current ]).to.deep.equal(nodes);
            [ ...$current ].forEach((node, index) => {
              const size = node.getBoundingClientRect();
              expect(size.width).to.be.closeTo(sizes[index].width, 1);
              expect(size.height).to.be.closeTo(sizes[index].height, 1);
            });
          });
        };

        cy.loadGameFixture(0, { ...fixture, p0FaceCards: [ Card.EIGHT_OF_HEARTS ] });
        cy.get(`${cards} .face-card`).should('have.length', 3);
        cy.get('.opponent-card-flip-enter-active, .opponent-card-flip-leave-active').should('not.exist');
        checkSlots();

        cy.loadGameFixture(0, fixture);
        cy.get(hiddenCards).should('have.length', 3);
        cy.get(`${cards} .opponent-card-back`).should('have.length', 3);
        cy.get(`${cards} .face-card`).should('not.exist');
        cy.get('.opponent-card-flip-enter-active, .opponent-card-flip-leave-active').should('not.exist');
        checkSlots();
        cy.window().then((win) => {
          // Reduce Motion turns the flip off, so the faces swap without running any transitions
          if (win.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            expect(turns).to.deep.equal([]);
            return;
          }
          for (const face of [ 'opponent-card-back', 'face-card' ]) {
            for (const phase of [ 'enter-active', 'leave-active' ]) {
              expect(turns.some(({ classes }) => classes.includes(face) && classes.includes(phase))).to.equal(true);
            }
          }
          expect(turns.every(({ property }) => property === 'transform')).to.equal(true);
        });
      });
    });

    it('Fades in the eye after a glasses reveal and keeps the already-revealed eye visible', () => {
      cy.loadGameFixture(0, { ...fixture, revealedCards: [ Card.KING_OF_HEARTS ] });
      const newlyRevealed = '[data-opponent-hand-card="3-0"]';
      const knownEye = '[data-opponent-hand-card="13-2"] [data-revealed-icon]';
      const phases = [];
      cy.get(knownEye).should('have.css', 'opacity', '1');
      cy.document().then((doc) => {
        const opacity = (element) => doc.defaultView.getComputedStyle(element).opacity;
        doc.addEventListener('transitionstart', ({ target, propertyName }) => {
          const card = target.closest(newlyRevealed);
          if (!card) {
            return;
          }
          if (propertyName === 'transform' && target.matches('img')) {
            const eye = card.querySelector('[data-revealed-icon]');
            const side = target.matches('.opponent-card-back') ? 'back' : 'face';
            phases.push([ side, eye ? opacity(eye) : '0', opacity(doc.querySelector(knownEye)) ]);
          } else if (propertyName === 'opacity' && target.matches('[data-revealed-icon]')) {
            const flipping = card.querySelector('.opponent-card-flip-enter-active, .opponent-card-flip-leave-active');
            phases.push([ 'eye', Boolean(flipping) ]);
          }
        });
      });
      cy.get('[data-player-hand-card="8-3"]').click();
      cy.get('[data-move-choice="faceCard"]').click();
      cy.get(`${newlyRevealed} [data-revealed-icon]`).should('have.css', 'opacity', '1');
      cy.window().then((win) => {
        const reducedMotion = win.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const expected = [ [ 'back', '0', '1' ], [ 'face', '0', '1' ], [ 'eye', false ] ];
        expect(phases).to.deep.equal(reducedMotion ? [] : expected);
      });
    });

    it('Reveals the opponent hand in place when the deck is exhausted', () => {
      cy.loadGameFixture(0, fixture);
      cy.get(hiddenCards).should('have.length', 3);
      cy.get(cards).then(($cards) => {
        const nodes = [ ...$cards ];
        cy.loadGameFixture(0, { ...fixture, deck: [] });
        cy.get(`${cards} .face-card`).should('have.length', 3);
        cy.get(cards).should(($current) => expect([ ...$current ]).to.deep.equal(nodes));
      });
    });
  });
}
