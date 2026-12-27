import { assertGameState, assertHistoryDrawerFollowsLog, playOutOfTurn } from '../../../support/helpers';
import { Card } from '../../../fixtures/cards';
import en from '../../../../../src/translations/en.json';
import es from '../../../../../src/translations/es.json';
import fr from '../../../../../src/translations/fr.json';
import de from '../../../../../src/translations/de.json';
import ukr from '../../../../../src/translations/ukr.json';

const { _ } = Cypress;

const overflowViewports = [
  { name: 'mobile', width: 375, height: 667 },
  { name: 'tablet', width: 700, height: 800 },
  { name: 'desktop', width: 1280, height: 800 },
];

const fullHandFixture = {
  p0Hand: [
    Card.ACE_OF_CLUBS,
    Card.TWO_OF_CLUBS,
    Card.THREE_OF_CLUBS,
    Card.FOUR_OF_CLUBS,
    Card.FIVE_OF_CLUBS,
    Card.SIX_OF_CLUBS,
    Card.SEVEN_OF_CLUBS,
    Card.EIGHT_OF_CLUBS,
  ],
  p0Points: [],
  p0FaceCards: [],
  p1Hand: [ Card.ACE_OF_SPADES ],
  p1Points: [],
  p1FaceCards: [],
  scrap: [],
};

describe('Game View Layout', () => {
  beforeEach(() => {
    cy.setupGameAsP0();
  });

  it('Hides navbar on gameview page', () => {
    cy.get('[data-cy=nav-drawer]').should('not.exist');
  });

  it('Should display usernames of player and opponent', () => {
    cy.get('[data-cy=opponent-username]').should('be.visible');
    cy.get('[data-cy=player-username]').should('be.visible');
  });

  overflowViewports.forEach(({ name, width, height }) => {
    it(`Does not overflow horizontally at ${name} width`, () => {
      cy.viewport(width, height);
      cy.loadGameFixture(0, fullHandFixture);

      cy.document().then((document) => {
        const visibleWidth = document.documentElement.clientWidth;

        expect(document.documentElement.scrollWidth).to.equal(visibleWidth);
        [ '#game-view-wrapper', '#player-hand-cards', '[data-cy=hand-size-badge]' ]
          .forEach((selector) => {
            const { right } = document.querySelector(selector).getBoundingClientRect();
            expect(right, `${selector} right edge`).to.be.at.most(visibleWidth);
          });
      });
    });
  });

  overflowViewports.forEach(({ name, width, height }) => {
    it(`Shows the deck and scrap counts as badges at ${name} width`, () => {
      cy.viewport(width, height);
      cy.loadGameFixture(0, {
        ...fullHandFixture,
        scrap: [ Card.ACE_OF_HEARTS, Card.TEN_OF_HEARTS, Card.TEN_OF_SPADES ],
        deck: [ Card.JACK_OF_CLUBS, Card.QUEEN_OF_CLUBS, Card.KING_OF_CLUBS ],
      });

      cy.get('[data-cy=deck-count-badge] .v-badge__badge').should('be.visible');
      cy.get('[data-cy=scrap-count-badge] .v-badge__badge').should('be.visible');
      cy.get('#scrap-header').should('be.visible');

      cy.document().then((document) => {
        const visibleWidth = document.documentElement.clientWidth;
        const rectOf = (selector) => document.querySelector(selector).getBoundingClientRect();

        [ '[data-cy=deck-count-badge]', '[data-cy=scrap-count-badge]' ].forEach((selector) => {
          expect(rectOf(selector).right, `${selector} right edge`).to.be.at.most(visibleWidth);
        });
        expect(rectOf('#scrap-header').width, 'scrap header width')
          .to.be.at.most(rectOf('#scrap').width);
      });
    });
  });

  it('Fits the pass label on an empty deck in every language', () => {
    cy.loadGameFixture(0, { ...fullHandFixture, deck: [] });

    Object.entries({ en, es, fr, de, ukr }).forEach(([ locale, messages ]) => {
      cy.window().then((window) => window.localStorage.setItem('preferredLocale', locale));
      cy.reload();

      overflowViewports.forEach(({ name, width, height }) => {
        cy.viewport(width, height);
        cy.get('#empty-deck-text span').should('have.text', messages.game.pass)
          .and(([ label ]) => {
            const text = label.getBoundingClientRect();
            const deck = label.closest('#deck').getBoundingClientRect();
            expect(text.left, `${locale} label left edge at ${name} width`).to.be.at.least(deck.left);
            expect(text.right, `${locale} label right edge at ${name} width`).to.be.at.most(deck.right);
            expect(label.getClientRects().length, `${locale} label lines at ${name} width`).to.eq(1);
          });
      });
    });
  });

  it('Fits a full hidden opponent hand on a phone without scrolling', () => {
    cy.viewport(375, 667);
    cy.loadGameFixture(0, {
      ...fullHandFixture,
      p0Hand: [ Card.ACE_OF_CLUBS ],
      p1Hand: [
        Card.ACE_OF_SPADES,
        Card.TWO_OF_SPADES,
        Card.THREE_OF_SPADES,
        Card.FOUR_OF_SPADES,
        Card.FIVE_OF_SPADES,
        Card.SIX_OF_SPADES,
        Card.SEVEN_OF_SPADES,
        Card.EIGHT_OF_SPADES,
      ],
    });

    cy.get('[data-opponent-hand-card]').should('have.length', 8);
    cy.get('#opponent-hand-cards .v-slide-group__next').should('not.exist');
    cy.get('#opponent-hand-cards').then(($strip) => {
      const strip = $strip[0].getBoundingClientRect();
      cy.get('[data-opponent-hand-card]').each(($card, index) => {
        const { left, right } = $card[0].getBoundingClientRect();
        expect(left, `card ${index} left edge`).to.be.at.least(strip.left);
        expect(right, `card ${index} right edge`).to.be.at.most(strip.right);
      });
    });
  });

  it('Keeps the newest entry in view in the history drawer on a phone', () => {
    cy.viewport(375, 667);
    assertHistoryDrawerFollowsLog();
  });

  it('Three dialogs', () => {
    // Set Up
    cy.loadGameFixture(0, {
      p0Hand: [ Card.THREE_OF_CLUBS ],
      p0Points: [],
      p0FaceCards: [],
      p1Hand: [ Card.TEN_OF_DIAMONDS ],
      p1Points: [ Card.ACE_OF_HEARTS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
      scrap: [ Card.ACE_OF_SPADES, Card.TEN_OF_HEARTS, Card.TEN_OF_SPADES ],
    });

    // Player plays three
    cy.get('[data-player-hand-card=3-0]').click(); // three of clubs
    cy.get('[data-move-choice=oneOff]').click();

    cy.get('#waiting-for-opponent-counter-scrim').should('be.visible');

    cy.resolveOpponent();

    cy.get('#waiting-for-opponent-counter-scrim').should('not.exist');

    cy.get('#three-dialog').should('be.visible');
    // resolve button should be disabled
    cy.get('[data-cy=three-resolve').should('be.disabled');

    // Player selects a card from scrap
    cy.get('[data-three-dialog-card=10-2]').click();
    cy.get('[data-cy=three-resolve').should('not.be.disabled')
      .click();

    assertGameState(0, {
      p0Hand: [ Card.TEN_OF_HEARTS ],
      p0Points: [],
      p0FaceCards: [],
      p1Hand: [ Card.TEN_OF_DIAMONDS ],
      p1Points: [ Card.ACE_OF_HEARTS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
      scrap: [ Card.ACE_OF_SPADES, Card.THREE_OF_CLUBS, Card.TEN_OF_SPADES ],
    });

    // Player attempts to play out of turn
    cy.get('[data-player-hand-card=10-2]').click(); // ten of hearts
    playOutOfTurn('points');

    cy.playPointsOpponent(Card.TEN_OF_DIAMONDS);

    assertGameState(0, {
      p0Hand: [ Card.TEN_OF_HEARTS ],
      p0Points: [],
      p0FaceCards: [],
      p1Hand: [],
      p1Points: [ Card.ACE_OF_HEARTS, Card.TEN_OF_DIAMONDS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
      scrap: [ Card.ACE_OF_SPADES, Card.THREE_OF_CLUBS, Card.TEN_OF_SPADES ],
    });
  });

  it('Click the scrap to view contents', () => {
    // Given-- the initial game state with 3 cards in the scrap
    const scrap = [
      Card.ACE_OF_SPADES,
      Card.TEN_OF_HEARTS,
      Card.TEN_OF_SPADES,
      Card.FOUR_OF_CLUBS,
      Card.TWO_OF_HEARTS,
      Card.EIGHT_OF_SPADES,
      Card.TWO_OF_CLUBS,
      Card.ACE_OF_CLUBS,
      Card.TWO_OF_DIAMONDS,
    ];
    cy.loadGameFixture(0, {
      p0Hand: [ Card.THREE_OF_CLUBS ],
      p0Points: [],
      p0FaceCards: [],
      p1Hand: [ Card.TEN_OF_DIAMONDS ],
      p1Points: [ Card.ACE_OF_HEARTS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
      scrap,
    });

    // When-- Click the scrap
    cy.log('Clicking scrap');
    cy.get('#scrap').click();

    // Then-- Assert that the overlay that should show up does
    cy.get('#scrap-dialog').should('be.visible');

    // Make sure that the three cards in the scrap are shown
    cy.get('[data-scrap-dialog-card]').should('have.length', 9);
    cy.get('[data-scrap-dialog-card=1-3]').should('be.visible');
    cy.get('[data-scrap-dialog-card=10-2]').should('be.visible');
    cy.get('[data-scrap-dialog-card=10-3]').should('be.visible');

    // Given-- the scrap is currently open
    // When-- Close it with X
    cy.log('Closing scrap with X');
    cy.get('[data-cy=close-scrap-dialog-x]').click();
    // Then-- Scrap should be closed
    cy.get('#scrap-dialog').should('not.be.visible');

    // Given-- the scrap is currently open
    cy.get('#scrap').click();
    cy.get('#scrap-dialog').should('be.visible');
    // When-- Close it with the close button
    cy.log('Closing scrap with button');
    cy.get('[data-cy=close-scrap-dialog-button]').click();
    // Then-- Scrap should be closed
    cy.get('#scrap-dialog').should('not.be.visible');

    // Given -- the scrap is currently open
    cy.get('#scrap').click();
    cy.get('#scrap-dialog').should('be.visible');

    // Then-- All cards should be in ascending rank order
    const mapElementsToRank = (elements) => {
      return _.map(elements, (element) => {
        return Number(element.attributes['data-scrap-dialog-card'].value.split('-')[0]);
      });
    };
    cy.get('[data-scrap-dialog-card]')
      .then(mapElementsToRank)
      .then((elementRanks) => {
        const sortedScrapRanksFromFixture = _.sortBy(scrap, 'rank').map((card) => card.rank);
        expect(elementRanks).to.deep.equal(sortedScrapRanksFromFixture);
      });
  });

  it('Clicking the scrap while empty shows that it is empty', () => {
    // Given-- the initial game state with 3 cards in the scrap
    cy.loadGameFixture(0, {
      p0Hand: [ Card.THREE_OF_CLUBS ],
      p0Points: [],
      p0FaceCards: [],
      p1Hand: [ Card.TEN_OF_DIAMONDS ],
      p1Points: [ Card.ACE_OF_HEARTS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
      scrap: [],
    });

    // When-- Click the scrap
    cy.log('Clicking scrap');
    cy.get('#scrap').click();

    // Then-- Assert that the overlay that should show up does and that there are no cards in it
    cy.get('#scrap-dialog').should('be.visible')
      .should('contain', 'There are no cards in the scrap pile.');
  });
});

describe('Four dialogs layout', () => {
  beforeEach(() => {
    cy.setupGameAsP1();
  });

  it('Four dialogs', () => {
    cy.loadGameFixture(1, {
      p0Hand: [ Card.FOUR_OF_CLUBS, Card.ACE_OF_HEARTS ],
      p0Points: [],
      p0FaceCards: [],
      p1Hand: [ Card.FOUR_OF_SPADES, Card.ACE_OF_DIAMONDS, Card.TEN_OF_HEARTS, Card.KING_OF_HEARTS ],
      p1Points: [],
      p1FaceCards: [],
    });

    // Opponent plays four
    cy.playOneOffOpponent(Card.FOUR_OF_CLUBS);
    // Player cannot counter
    cy.get('#cannot-counter-dialog').should('be.visible')
      .get('[data-cy=cannot-counter-resolve]')
      .click();

    // Reveal Dialog appears (you must reveal three cards)
    cy.get('#four-reveal-dialog').should('be.visible');
    cy.log('Choosing three cards to reveal');
    cy.get('[data-cy=submit-four-reveal-dialog]').should('be.disabled'); // can't prematurely submit
    cy.get('[data-four-reveal-card=4-3]').click(); // four of spades
    cy.get('[data-four-reveal-card=1-1]').click(); // ace of diamonds
    cy.get('[data-four-reveal-card=10-2]').click(); // ten of hearts
    // A fourth selection replaces the earliest one
    cy.get('[data-four-reveal-card=13-2]').click(); // king of hearts
    cy.get('[data-four-reveal-card=4-3]').should('not.have.class', 'is-selected');
    cy.get('[data-four-reveal-card=13-2]').should('have.class', 'is-selected');
    cy.get('[data-cy=submit-four-reveal-dialog]').click(); // submit choice to reveal

    // Opponent chooses two of the revealed cards
    cy.get('#waiting-for-opponent-choose-four-discards-scrim').should('be.visible');
    cy.get('[data-overlay-revealed-card=4-3]').should('not.exist');
    cy.discardFourOpponent(Card.ACE_OF_DIAMONDS, Card.KING_OF_HEARTS);

    assertGameState(1, {
      p0Hand: [ Card.ACE_OF_HEARTS ],
      p0Points: [],
      p0FaceCards: [],
      p1Hand: [ Card.FOUR_OF_SPADES, Card.TEN_OF_HEARTS ],
      p1Points: [],
      p1FaceCards: [],
      scrap: [ Card.FOUR_OF_CLUBS, Card.ACE_OF_DIAMONDS, Card.KING_OF_HEARTS ],
    });
  });
});

describe.skip('Aesthetic tests', () => {
  beforeEach(() => {
    cy.setupGameAsP0();
  });

  it('Many cards on field', () => {
    // Set Up
    cy.loadGameFixture(0, {
      p0Hand: [ Card.EIGHT_OF_SPADES, Card.QUEEN_OF_DIAMONDS ],
      p0Points: [ Card.ACE_OF_SPADES, Card.ACE_OF_CLUBS, Card.ACE_OF_DIAMONDS, Card.ACE_OF_HEARTS ],
      p0FaceCards: [ Card.KING_OF_HEARTS, Card.KING_OF_DIAMONDS, Card.KING_OF_CLUBS, Card.EIGHT_OF_HEARTS ],
      p1Hand: [ Card.SIX_OF_HEARTS, Card.QUEEN_OF_HEARTS, Card.EIGHT_OF_CLUBS ],
      p1Points: [],
      p1FaceCards: [],
    });
  });

  it('Quadruple jacks with a few cards', () => {
    // Set Up
    cy.loadGameFixture(0, {
      p0Hand: [ Card.ACE_OF_SPADES, Card.JACK_OF_CLUBS, Card.KING_OF_SPADES, Card.JACK_OF_HEARTS ],
      p0Points: [ Card.TEN_OF_SPADES ],
      p0FaceCards: [],
      p1Hand: [ Card.ACE_OF_HEARTS, Card.ACE_OF_DIAMONDS, Card.JACK_OF_DIAMONDS, Card.JACK_OF_SPADES ],
      p1Points: [ Card.TEN_OF_HEARTS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
    });

    // Play jack of clubs on ten of hearts
    cy.get('[data-player-hand-card=11-0]').click();
    cy.get('[data-move-choice=jack]').click();
    cy.get('[data-opponent-point-card=10-2]').click();

    assertGameState(0, {
      p0Hand: [ Card.ACE_OF_SPADES, Card.KING_OF_SPADES, Card.JACK_OF_HEARTS ],
      p0Points: [ Card.TEN_OF_SPADES, Card.TEN_OF_HEARTS ],
      p0FaceCards: [],
      p1Hand: [ Card.ACE_OF_HEARTS, Card.ACE_OF_DIAMONDS, Card.JACK_OF_DIAMONDS, Card.JACK_OF_SPADES ],
      p1Points: [],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
      scrap: [],
    });

    cy.get('[data-player-hand-card]').should('have.length', 3);
    cy.get('#turn-indicator').contains('OPPONENT\'S TURN');

    // opponent plays 2nd Jack
    cy.playJackOpponent(Card.JACK_OF_DIAMONDS, Card.TEN_OF_HEARTS);

    assertGameState(0, {
      p0Hand: [ Card.ACE_OF_SPADES, Card.KING_OF_SPADES, Card.JACK_OF_HEARTS ],
      p0Points: [ Card.TEN_OF_SPADES ],
      p0FaceCards: [],
      p1Hand: [ Card.ACE_OF_HEARTS, Card.ACE_OF_DIAMONDS, Card.JACK_OF_SPADES ],
      p1Points: [ Card.TEN_OF_HEARTS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
      scrap: [],
    });

    // Player plays 3rd jack
    cy.get('[data-player-hand-card=11-2]').click();
    cy.get('[data-move-choice=jack]').click();
    cy.get('[data-opponent-point-card=10-2]').click({ force: true });

    assertGameState(0, {
      p0Hand: [ Card.ACE_OF_SPADES, Card.KING_OF_SPADES ],
      p0Points: [ Card.TEN_OF_SPADES, Card.TEN_OF_HEARTS ],
      p0FaceCards: [],
      p1Hand: [ Card.ACE_OF_HEARTS, Card.ACE_OF_DIAMONDS, Card.JACK_OF_SPADES ],
      p1Points: [],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
      scrap: [],
    });

    cy.get('#turn-indicator').contains('OPPONENT\'S TURN');

    // Opponent plays 4th jack
    cy.playJackOpponent(Card.JACK_OF_SPADES, Card.TEN_OF_HEARTS);

    assertGameState(0, {
      p0Hand: [ Card.ACE_OF_SPADES, Card.KING_OF_SPADES ],
      p0Points: [ Card.TEN_OF_SPADES ],
      p0FaceCards: [],
      p1Hand: [ Card.ACE_OF_HEARTS, Card.ACE_OF_DIAMONDS ],
      p1Points: [ Card.TEN_OF_HEARTS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
      scrap: [],
    });
  });

  it('Triple jacks on a card with multiple other cards', () => {
    // Set Up
    cy.loadGameFixture(0, {
      p0Hand: [ Card.ACE_OF_SPADES, Card.JACK_OF_CLUBS, Card.KING_OF_SPADES, Card.JACK_OF_HEARTS ],
      p0Points: [ Card.ACE_OF_CLUBS, Card.TWO_OF_SPADES, Card.TWO_OF_CLUBS ],
      p0FaceCards: [],
      p1Hand: [ Card.ACE_OF_HEARTS, Card.ACE_OF_DIAMONDS, Card.JACK_OF_DIAMONDS, Card.JACK_OF_SPADES ],
      p1Points: [ Card.TEN_OF_HEARTS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
    });

    // Play jack of clubs on ten of hearts
    cy.get('[data-player-hand-card=11-0]').click();
    cy.get('[data-move-choice=jack]').click();
    cy.get('[data-opponent-point-card=10-2]').click();

    assertGameState(0, {
      p0Hand: [ Card.ACE_OF_SPADES, Card.KING_OF_SPADES, Card.JACK_OF_HEARTS ],
      p0Points: [ Card.ACE_OF_CLUBS, Card.TWO_OF_SPADES, Card.TEN_OF_HEARTS, Card.TWO_OF_CLUBS ],
      p0FaceCards: [],
      p1Hand: [ Card.ACE_OF_HEARTS, Card.ACE_OF_DIAMONDS, Card.JACK_OF_DIAMONDS, Card.JACK_OF_SPADES ],
      p1Points: [],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
      scrap: [],
    });

    cy.get('[data-player-hand-card]').should('have.length', 3);
    cy.get('#turn-indicator').contains('OPPONENT\'S TURN');

    // Opponent plays 2nd jack
    cy.playJackOpponent(Card.JACK_OF_DIAMONDS, Card.TEN_OF_HEARTS);

    assertGameState(0, {
      p0Hand: [ Card.ACE_OF_SPADES, Card.KING_OF_SPADES, Card.JACK_OF_HEARTS ],
      p0Points: [ Card.ACE_OF_CLUBS, Card.TWO_OF_SPADES, Card.TWO_OF_CLUBS ],
      p0FaceCards: [],
      p1Hand: [ Card.ACE_OF_HEARTS, Card.ACE_OF_DIAMONDS, Card.JACK_OF_SPADES ],
      p1Points: [ Card.TEN_OF_HEARTS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
      scrap: [],
    });

    // Player plays 3rd jack
    cy.get('[data-player-hand-card=11-2]').click();
    cy.get('[data-move-choice=jack]').click();
    cy.get('[data-opponent-point-card=10-2]').click({ force: true });

    assertGameState(0, {
      p0Hand: [ Card.ACE_OF_SPADES, Card.KING_OF_SPADES ],
      p0Points: [ Card.ACE_OF_CLUBS, Card.TWO_OF_SPADES, Card.TEN_OF_HEARTS, Card.TWO_OF_CLUBS ],
      p0FaceCards: [],
      p1Hand: [ Card.ACE_OF_HEARTS, Card.ACE_OF_DIAMONDS, Card.JACK_OF_SPADES ],
      p1Points: [],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
      scrap: [],
    });
  });

  it('Four cards, each with a jack', () => {
    // Set Up
    cy.loadGameFixture(0, {
      p0Hand: [ Card.JACK_OF_CLUBS, Card.JACK_OF_HEARTS, Card.JACK_OF_DIAMONDS, Card.JACK_OF_SPADES ],
      p0Points: [],
      p0FaceCards: [],
      p1Hand: [ Card.ACE_OF_SPADES, Card.ACE_OF_DIAMONDS, Card.ACE_OF_CLUBS ],
      p1Points: [ Card.ACE_OF_HEARTS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
    });

    // Play jack of clubs on ace of hearts
    cy.get('[data-player-hand-card=11-0]').click();
    cy.get('[data-move-choice=jack]').click();
    cy.get('[data-opponent-point-card=1-2]').click();

    cy.playPointsOpponent(Card.ACE_OF_SPADES);

    assertGameState(0, {
      p0Hand: [ Card.JACK_OF_HEARTS, Card.JACK_OF_DIAMONDS, Card.JACK_OF_SPADES ],
      p0Points: [ Card.ACE_OF_HEARTS ],
      p0FaceCards: [],
      p1Hand: [ Card.ACE_OF_DIAMONDS, Card.ACE_OF_CLUBS ],
      p1Points: [ Card.ACE_OF_SPADES ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
    });

    // Play jack
    cy.get('[data-player-hand-card=11-1]').click();
    cy.get('[data-move-choice=jack]').click();
    cy.get('[data-opponent-point-card=1-3]').click();

    cy.playPointsOpponent(Card.ACE_OF_DIAMONDS);

    assertGameState(0, {
      p0Hand: [ Card.JACK_OF_HEARTS, Card.JACK_OF_SPADES ],
      p0Points: [ Card.ACE_OF_HEARTS, Card.ACE_OF_SPADES ],
      p0FaceCards: [],
      p1Hand: [ Card.ACE_OF_CLUBS ],
      p1Points: [ Card.ACE_OF_DIAMONDS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
    });

    // Play jack
    cy.get('[data-player-hand-card=11-2]').click();
    cy.get('[data-move-choice=jack]').click();
    cy.get('[data-opponent-point-card=1-1]').click();

    cy.playPointsOpponent(Card.ACE_OF_CLUBS);

    assertGameState(0, {
      p0Hand: [ Card.JACK_OF_SPADES ],
      p0Points: [ Card.ACE_OF_HEARTS, Card.ACE_OF_SPADES, Card.ACE_OF_DIAMONDS ],
      p0FaceCards: [],
      p1Hand: [],
      p1Points: [ Card.ACE_OF_CLUBS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
    });

    // Play jack of spades on ace of clubs
    cy.get('[data-player-hand-card=11-3]').click();
    cy.get('[data-move-choice=jack]').click();
    cy.get('[data-opponent-point-card=1-0]').click();

    assertGameState(0, {
      p0Hand: [],
      p0Points: [ Card.ACE_OF_HEARTS, Card.ACE_OF_SPADES, Card.ACE_OF_DIAMONDS, Card.ACE_OF_CLUBS ],
      p0FaceCards: [],
      p1Hand: [],
      p1Points: [],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
    });
  });
});
