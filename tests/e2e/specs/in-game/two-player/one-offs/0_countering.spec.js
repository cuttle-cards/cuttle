import { assertGameState, playOutOfTurn } from '../../../../support/helpers';
import { Card } from '../../../../fixtures/cards';
import { myUser, opponentOne } from '../../../../fixtures/userFixtures';

describe('Countering One-Offs', () => {
  beforeEach(() => {
    cy.setupGameAsP1();
  });

  it('Marks previously revealed twos when choosing a counter', () => {
    cy.loadGameFixture(1, {
      p0Hand: [ Card.ACE_OF_CLUBS ],
      p0Points: [],
      p0FaceCards: [],
      p1Hand: [ Card.TWO_OF_SPADES, Card.TWO_OF_HEARTS ],
      p1Points: [],
      p1FaceCards: [],
      revealedCards: [ Card.TWO_OF_SPADES ],
    });
    cy.playOneOffOpponent(Card.ACE_OF_CLUBS);
    cy.get('[data-cy=counter]').click();
    cy.get('#choose-two-dialog').should('be.visible');
    cy.get('[data-counter-dialog-card=2-3] [data-revealed-icon]').should('exist');
    cy.get('[data-counter-dialog-card=2-2] [data-revealed-icon]').should('not.exist');
  });

  it('Shows the full stack in the counter dialogs, from the target up to the latest two', () => {
    cy.loadGameFixture(1, {
      // Opponent is P0
      p0Hand: [ Card.NINE_OF_CLUBS, Card.TWO_OF_CLUBS, Card.TWO_OF_DIAMONDS ],
      p0Points: [],
      p0FaceCards: [],
      // Player is P1
      p1Hand: [ Card.TWO_OF_HEARTS, Card.TWO_OF_SPADES ],
      p1Points: [ Card.TEN_OF_HEARTS ],
      p1FaceCards: [],
    });

    // Each card's position in the DOM is its position in the stack, since later cards paint on top
    const assertStack = (dialogSelector, expectedNames) => {
      cy.get(`${dialogSelector} [data-cy=counter-stack-cards] img`)
        .should('have.length', expectedNames.length)
        .and((images) => {
          expect([ ...images ].map((image) => image.alt)).to.deep.eq(expectedNames);
        });
    };

    const playerCounters = (two) => {
      cy.get('#counter-dialog [data-cy=counter]').click();
      cy.get(`[data-counter-dialog-card=${two.rank}-${two.suit}]`).click();
      cy.get('#waiting-for-opponent-counter-scrim').should('be.visible');
    };

    cy.playTargetedOneOffOpponent(Card.NINE_OF_CLUBS, Card.TEN_OF_HEARTS);
    assertStack('#counter-dialog', [ 'Ten of Hearts', 'Nine of Clubs' ]);

    playerCounters(Card.TWO_OF_HEARTS);
    cy.counterOpponent(Card.TWO_OF_CLUBS);
    assertStack('#counter-dialog', [ 'Ten of Hearts', 'Nine of Clubs', 'Two of Hearts', 'Two of Clubs' ]);

    playerCounters(Card.TWO_OF_SPADES);
    cy.counterOpponent(Card.TWO_OF_DIAMONDS);
    assertStack('#cannot-counter-dialog', [
      'Ten of Hearts',
      'Nine of Clubs',
      'Two of Hearts',
      'Two of Clubs',
      'Two of Spades',
      'Two of Diamonds',
    ]);
  });

  it('Displays the cannot counter modal and resolves stack when opponent plays a one-off if player has no twos', () => {
    cy.loadGameFixture(1, {
      // Opponent is P0
      p0Hand: [ Card.ACE_OF_CLUBS, Card.FOUR_OF_SPADES ],
      p0Points: [ Card.TEN_OF_SPADES, Card.ACE_OF_SPADES ],
      p0FaceCards: [ Card.KING_OF_SPADES ],
      // Player is P1
      p1Hand: [ Card.ACE_OF_HEARTS ],
      p1Points: [ Card.TEN_OF_HEARTS, Card.ACE_OF_DIAMONDS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
    });

    // Opponent plays ace of clubs
    cy.playOneOffOpponent(Card.ACE_OF_CLUBS);
    cy.get('#cannot-counter-dialog')
      .should('be.visible')
      .should('contain', 'You cannot Counter, because you do not have a two.')
      .contains(`${opponentOne.username} has played the A♣️ as a one-off`)
      .get('[data-cy=cannot-counter-resolve]')
      .click();

    assertGameState(1, {
      p0Hand: [ Card.FOUR_OF_SPADES ],
      p0Points: [],
      p0FaceCards: [ Card.KING_OF_SPADES ],
      p1Hand: [ Card.ACE_OF_HEARTS ],
      p1Points: [],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
      scrap: [
        Card.TEN_OF_SPADES,
        Card.ACE_OF_SPADES,
        Card.TEN_OF_HEARTS,
        Card.ACE_OF_DIAMONDS,
        Card.ACE_OF_CLUBS,
      ],
    });
  });

  it('Counters one-off with a two', () => {
    cy.loadGameFixture(1, {
      // Opponent is P0
      p0Hand: [ Card.ACE_OF_CLUBS, Card.FOUR_OF_SPADES ],
      p0Points: [ Card.TEN_OF_SPADES, Card.ACE_OF_SPADES ],
      p0FaceCards: [ Card.KING_OF_SPADES ],
      // Player is P1
      p1Hand: [ Card.ACE_OF_HEARTS, Card.TWO_OF_SPADES ],
      p1Points: [ Card.TEN_OF_HEARTS, Card.ACE_OF_DIAMONDS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
    });

    // Opponent plays ace of clubs as one-off
    cy.playOneOffOpponent(Card.ACE_OF_CLUBS);
    cy.get('#cannot-counter-dialog').should('not.exist');
    // Player counters
    cy.get('#counter-dialog').should('be.visible')
      .get('[data-cy=counter]')
      .click();
    cy.get('#choose-two-dialog').should('be.visible')
      .get('[data-counter-dialog-card=2-3]')
      .click();
    cy.get('#waiting-for-opponent-counter-scrim').should('be.visible');
    // Opponent resolves
    cy.resolveOpponent();

    cy.get('[data-cy=history-log]').should('contain', `${myUser.username} played the 2♠️ to counter ${opponentOne.username}'s A♣️.`);

    assertGameState(1, {
      // Opponent is P0
      p0Hand: [ Card.FOUR_OF_SPADES ],
      p0Points: [ Card.TEN_OF_SPADES, Card.ACE_OF_SPADES ],
      p0FaceCards: [ Card.KING_OF_SPADES ],
      // Player is P1
      p1Hand: [ Card.ACE_OF_HEARTS ],
      p1Points: [ Card.TEN_OF_HEARTS, Card.ACE_OF_DIAMONDS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
      scrap: [ Card.TWO_OF_SPADES, Card.ACE_OF_CLUBS ],
    });
  });

  it('Minizes counter dialogs', () => {
    cy.loadGameFixture(1, {
      // Opponent is P0
      p0Hand: [ Card.ACE_OF_CLUBS, Card.FOUR_OF_SPADES ],
      p0Points: [ Card.TEN_OF_SPADES, Card.ACE_OF_SPADES ],
      p0FaceCards: [ Card.KING_OF_SPADES ],
      // Player is P1
      p1Hand: [ Card.ACE_OF_HEARTS, Card.TWO_OF_SPADES ],
      p1Points: [ Card.TEN_OF_HEARTS, Card.ACE_OF_DIAMONDS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
    });

    // Opponent plays ace of clubs as one-off
    cy.playOneOffOpponent(Card.ACE_OF_CLUBS);
    cy.get('#cannot-counter-dialog').should('not.exist');

    // Minimize ChooseWhetherToCounterDialog, then re-open
    cy.get('#counter-dialog').should('be.visible');
    cy.get('[data-cy="minimize-dialog-button"]').click();
    cy.get('#counter-dialog').should('not.exist');
    cy.get('[data-cy="counter-dialog-activator"] button').click();
    // Player counters
    cy.get('#counter-dialog').should('be.visible')
      .get('[data-cy=counter]')
      .click();
    // Minimize ChooseTwoDialog and re-open
    cy.get('#choose-two-dialog').should('be.visible');
    cy.get('[data-cy="minimize-dialog-button"]').click();
    cy.get('#choose-two-dialog').should('not.exist');
    cy.get('[data-cy="choose-two-dialog-activator"] button').click();
    cy.get('#choose-two-dialog').should('be.visible')
      .get('[data-counter-dialog-card=2-3]')
      .click();
    cy.get('#waiting-for-opponent-counter-scrim').should('be.visible');
    // Opponent resolves
    cy.resolveOpponent();

    cy.get('[data-cy=history-log]').should('contain', `${myUser.username} played the 2♠️ to counter ${opponentOne.username}'s A♣️.`);

    assertGameState(1, {
      // Opponent is P0
      p0Hand: [ Card.FOUR_OF_SPADES ],
      p0Points: [ Card.TEN_OF_SPADES, Card.ACE_OF_SPADES ],
      p0FaceCards: [ Card.KING_OF_SPADES ],
      // Player is P1
      p1Hand: [ Card.ACE_OF_HEARTS ],
      p1Points: [ Card.TEN_OF_HEARTS, Card.ACE_OF_DIAMONDS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
      scrap: [ Card.TWO_OF_SPADES, Card.ACE_OF_CLUBS ],
    });
  });

  it('Declining option to counter resolves stack', () => {
    cy.loadGameFixture(1, {
      // Opponent is P0
      p0Hand: [ Card.ACE_OF_CLUBS, Card.FOUR_OF_SPADES ],
      p0Points: [ Card.TEN_OF_SPADES, Card.ACE_OF_SPADES ],
      p0FaceCards: [ Card.KING_OF_SPADES ],
      // Player is P1
      p1Hand: [ Card.ACE_OF_HEARTS, Card.TWO_OF_SPADES ],
      p1Points: [ Card.TEN_OF_HEARTS, Card.ACE_OF_DIAMONDS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
    });

    cy.playOneOffOpponent(Card.ACE_OF_CLUBS);
    cy.get('#cannot-counter-dialog').should('not.exist');
    cy.get('#counter-dialog').should('be.visible')
      .get('[data-cy=decline-counter-resolve]')
      .click();

    assertGameState(1, {
      p0Hand: [ Card.FOUR_OF_SPADES ],
      p0Points: [],
      p0FaceCards: [ Card.KING_OF_SPADES ],
      p1Hand: [ Card.ACE_OF_HEARTS, Card.TWO_OF_SPADES ],
      p1Points: [],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
      scrap: [
        Card.TEN_OF_SPADES,
        Card.ACE_OF_SPADES,
        Card.TEN_OF_HEARTS,
        Card.ACE_OF_DIAMONDS,
        Card.ACE_OF_CLUBS,
      ],
    });
  });

  it('Cancels decision to counter with Cancel button after choosing to counter', () => {
    // Setup
    cy.loadGameFixture(1, {
      // Opponent is P0
      p0Hand: [ Card.ACE_OF_CLUBS, Card.FOUR_OF_SPADES ],
      p0Points: [ Card.TEN_OF_SPADES, Card.ACE_OF_SPADES ],
      p0FaceCards: [ Card.KING_OF_SPADES ],
      // Player is P1
      p1Hand: [ Card.ACE_OF_HEARTS, Card.TWO_OF_SPADES ],
      p1Points: [ Card.TEN_OF_HEARTS, Card.ACE_OF_DIAMONDS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
    });

    // Opponent plays ace of clubs as one-off
    cy.playOneOffOpponent(Card.ACE_OF_CLUBS);
    cy.get('#cannot-counter-dialog').should('not.exist');

    // Player initially chooses to counter
    cy.get('#counter-dialog').should('be.visible')
      .get('[data-cy=counter]')
      .click();
    // Player then cancels decision to counter
    cy.get('#choose-two-dialog').should('be.visible')
      .get('[data-cy=cancel-counter]')
      .click();

    assertGameState(1, {
      // Opponent is P0
      p0Hand: [ Card.FOUR_OF_SPADES ],
      p0Points: [],
      p0FaceCards: [ Card.KING_OF_SPADES ],
      // Player is P1
      p1Hand: [ Card.ACE_OF_HEARTS, Card.TWO_OF_SPADES ],
      p1Points: [],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
      scrap: [
        Card.ACE_OF_CLUBS,
        Card.TEN_OF_SPADES,
        Card.ACE_OF_SPADES,
        Card.TEN_OF_HEARTS,
        Card.ACE_OF_DIAMONDS,
      ],
    });
  });

  it('Double counters successfully', () => {
    // Setup
    cy.loadGameFixture(1, {
      // Opponent is P0
      p0Hand: [ Card.ACE_OF_CLUBS, Card.TWO_OF_CLUBS ],
      p0Points: [ Card.TEN_OF_SPADES, Card.ACE_OF_SPADES ],
      p0FaceCards: [ Card.KING_OF_SPADES ],
      // Player is P1
      p1Hand: [ Card.TWO_OF_HEARTS ],
      p1Points: [ Card.TEN_OF_HEARTS, Card.ACE_OF_DIAMONDS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
    });

    // Opponent plays ace of clubs as one-off
    cy.playOneOffOpponent(Card.ACE_OF_CLUBS);
    cy.get('#cannot-counter-dialog').should('not.exist');

    // Player counters
    cy.get('#counter-dialog').should('be.visible')
      .get('[data-cy=counter]')
      .click();
    cy.get('#choose-two-dialog').should('be.visible')
      .get('[data-counter-dialog-card=2-2]')
      .click();
    cy.get('#waiting-for-opponent-counter-scrim').should('be.visible');
    // Opponent counters back
    cy.counterOpponent(Card.TWO_OF_CLUBS);

    // Player cannot counter back
    cy.get('#cannot-counter-dialog').should('be.visible')
      .get('[data-cy=cannot-counter-resolve]')
      .click();

    assertGameState(1, {
      // Opponent is P0
      p0Hand: [],
      p0Points: [],
      p0FaceCards: [ Card.KING_OF_SPADES ],
      // Player is P1
      p1Hand: [],
      p1Points: [],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
      scrap: [
        Card.ACE_OF_CLUBS,
        Card.TWO_OF_HEARTS,
        Card.TWO_OF_CLUBS,
        Card.TEN_OF_SPADES,
        Card.ACE_OF_SPADES,
        Card.TEN_OF_HEARTS,
        Card.ACE_OF_DIAMONDS,
      ],
    });
  });

  it('Triple counters successfully', () => {
    cy.loadGameFixture(1, {
      // Opponent is P0
      p0Hand: [ Card.ACE_OF_CLUBS, Card.TWO_OF_CLUBS ],
      p0Points: [ Card.TEN_OF_SPADES, Card.ACE_OF_SPADES ],
      p0FaceCards: [ Card.KING_OF_SPADES ],
      // Player is P1
      p1Hand: [ Card.TWO_OF_HEARTS, Card.TWO_OF_SPADES ],
      p1Points: [ Card.TEN_OF_HEARTS, Card.ACE_OF_DIAMONDS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
    });

    // Opponent plays ace of clubs as one-off
    cy.playOneOffOpponent(Card.ACE_OF_CLUBS);
    cy.get('#cannot-counter-dialog').should('not.exist');

    // Player counters (1st counter)
    cy.log('Player counters (1st counter)');
    cy.get('#counter-dialog').should('be.visible')
      .get('[data-cy=counter]')
      .click();
    cy.get('#choose-two-dialog').should('be.visible')
      .get('[data-counter-dialog-card=2-2]')
      .click();
    cy.get('#waiting-for-opponent-counter-scrim').should('be.visible');
    // Opponent counters back (2nd counter)
    cy.log('Opponent counters back (2nd counter)');
    cy.counterOpponent(Card.TWO_OF_CLUBS);
    // Player counters again (3rd counter)
    cy.log('Player counters again (3rd counter');
    cy.get('#counter-dialog')
      .should('be.visible')
      .contains(`${opponentOne.username} has played the 2♣️ to counter your 2♥️`, { includeShadowDom: true });
    cy.get('[data-cy=counter]').click();
    cy.get('#choose-two-dialog').should('be.visible')
      .get('[data-counter-dialog-card=2-3]')
      .click();
    cy.get('#waiting-for-opponent-counter-scrim').should('be.visible');
    // Opponent resolves
    cy.resolveOpponent();

    assertGameState(1, {
      // Opponent is P0
      p0Hand: [],
      p0Points: [ Card.TEN_OF_SPADES, Card.ACE_OF_SPADES ],
      p0FaceCards: [ Card.KING_OF_SPADES ],
      // Player is P1
      p1Hand: [],
      p1Points: [ Card.TEN_OF_HEARTS, Card.ACE_OF_DIAMONDS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
      scrap: [ Card.ACE_OF_CLUBS, Card.TWO_OF_HEARTS, Card.TWO_OF_CLUBS, Card.TWO_OF_SPADES ],
    });
  });

  it('Quadruple counters successfully', () => {
    cy.loadGameFixture(1, {
      // Opponent is P0
      p0Hand: [ Card.ACE_OF_CLUBS, Card.TWO_OF_CLUBS, Card.TWO_OF_DIAMONDS ],
      p0Points: [ Card.TEN_OF_SPADES, Card.ACE_OF_SPADES ],
      p0FaceCards: [ Card.KING_OF_SPADES ],
      // Player is P1
      p1Hand: [ Card.TWO_OF_HEARTS, Card.TWO_OF_SPADES ],
      p1Points: [ Card.TEN_OF_HEARTS, Card.ACE_OF_DIAMONDS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
    });

    // Opponent plays ace of clubs as one-off
    cy.playOneOffOpponent(Card.ACE_OF_CLUBS);
    cy.get('#cannot-counter-dialog').should('not.exist');

    // Player counters (1st counter)
    cy.get('#counter-dialog').should('be.visible')
      .get('[data-cy=counter]')
      .click();
    cy.get('#choose-two-dialog').should('be.visible')
      .get('[data-counter-dialog-card=2-2]')
      .click();
    cy.get('#waiting-for-opponent-counter-scrim').should('be.visible');
    cy.get('#waiting-for-opponent-counter-scrim [data-overlay-one-off=1-0]').should('exist');
    cy.get('#waiting-for-opponent-counter-scrim [data-overlay-counter=2-2]').should('exist');

    cy.get('[data-cy=history-log]').should('contain', `${myUser.username} played the 2♥️ to counter ${opponentOne.username}'s A♣️.`);
    // Opponent counters back (2nd counter)
    cy.counterOpponent(Card.TWO_OF_CLUBS);

    cy.get('[data-cy=history-log]').should('contain', `${opponentOne.username} played the 2♣️ to counter ${myUser.username}'s 2♥️.`);
    // Player counters again (3rd counter)
    cy.get('#counter-dialog').should('be.visible')
      .get('[data-cy=counter]')
      .click();
    cy.get('#choose-two-dialog').should('be.visible')
      .get('[data-counter-dialog-card=2-3]')
      .click();
    cy.get('#waiting-for-opponent-counter-scrim').should('be.visible');
    cy.get('#waiting-for-opponent-counter-scrim [data-overlay-one-off=1-0]').should('exist');
    cy.get('#waiting-for-opponent-counter-scrim [data-overlay-counter=2-2]').should('exist');
    cy.get('#waiting-for-opponent-counter-scrim [data-overlay-counter=2-0]').should('exist');
    // Opponent plays 4th and final counter
    cy.counterOpponent(Card.TWO_OF_DIAMONDS);

    cy.get('[data-cy=history-log]').should('contain', `${myUser.username} played the 2♠️ to counter ${opponentOne.username}'s 2♣️.`);
    // Player cannot counter back
    cy.get('#cannot-counter-dialog').should('be.visible')
      .get('[data-cy=cannot-counter-resolve]')
      .click();
    assertGameState(1, {
      // Opponent is P0
      p0Hand: [],
      p0Points: [],
      p0FaceCards: [ Card.KING_OF_SPADES ],
      // Player is P1
      p1Hand: [],
      p1Points: [],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
      scrap: [
        Card.ACE_OF_CLUBS,
        Card.TWO_OF_HEARTS,
        Card.TWO_OF_CLUBS,
        Card.TWO_OF_SPADES,
        Card.TWO_OF_DIAMONDS,
        Card.TEN_OF_SPADES,
        Card.ACE_OF_SPADES,
        Card.TEN_OF_HEARTS,
        Card.ACE_OF_DIAMONDS,
      ],
    });
  });

  it('Cannot Counter When Opponent Has Queen', () => {
    cy.loadGameFixture(1, {
      // Opponent is P0
      p0Hand: [ Card.ACE_OF_CLUBS, Card.TWO_OF_CLUBS, Card.TWO_OF_DIAMONDS ],
      p0Points: [ Card.TEN_OF_SPADES, Card.ACE_OF_SPADES ],
      p0FaceCards: [ Card.QUEEN_OF_CLUBS ],
      // Player is P1
      p1Hand: [ Card.TWO_OF_HEARTS, Card.TWO_OF_SPADES ],
      p1Points: [ Card.TEN_OF_HEARTS, Card.ACE_OF_DIAMONDS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
    });

    // Opponent plays ace of clubs as one-off
    cy.playOneOffOpponent(Card.ACE_OF_CLUBS);
    cy.get('#cannot-counter-dialog')
      .should('be.visible')
      .should('contain', `You cannot Counter, because ${opponentOne.username} has a queen.`)
      .get('[data-cy=cannot-counter-resolve]')
      .click();
  });
});

describe('Countering One-Offs P0 Perspective', () => {
  beforeEach(() => {
    cy.setupGameAsP0();
  });

  it('Increments turn when one-off fizzles', () => {
    cy.loadGameFixture(0, {
      // Player is P0
      p0Hand: [ Card.THREE_OF_CLUBS, Card.FOUR_OF_SPADES ],
      p0Points: [ Card.TEN_OF_SPADES, Card.ACE_OF_SPADES ],
      p0FaceCards: [ Card.KING_OF_SPADES ],
      // Opponent is P1
      p1Hand: [ Card.ACE_OF_HEARTS, Card.TWO_OF_SPADES, Card.SIX_OF_CLUBS ],
      p1Points: [ Card.TEN_OF_HEARTS, Card.ACE_OF_DIAMONDS ],
      p1FaceCards: [],
      scrap: [ Card.QUEEN_OF_CLUBS ],
    });

    // Player plays three of clubs as one-off
    cy.get('[data-player-hand-card=3-0]').click();
    cy.get('[data-move-choice=oneOff]').click();

    // Opponent counters and player resolves
    cy.counterOpponent(Card.TWO_OF_SPADES);
    cy.get('#cannot-counter-dialog').should('be.visible')
      .get('[data-cy=cannot-counter-resolve]')
      .click();

    // No longer player turn
    cy.get('[data-player-hand-card=4-3]').click(); // Four of Spades
    playOutOfTurn('points');

    // Opponent plays a six
    cy.playPointsOpponent(Card.SIX_OF_CLUBS);

    assertGameState(0, {
      // Player is P0
      p0Hand: [ Card.FOUR_OF_SPADES ],
      p0Points: [ Card.TEN_OF_SPADES, Card.ACE_OF_SPADES ],
      p0FaceCards: [ Card.KING_OF_SPADES ],
      // Opponent is P1
      p1Hand: [ Card.ACE_OF_HEARTS ],
      p1Points: [ Card.TEN_OF_HEARTS, Card.ACE_OF_DIAMONDS, Card.SIX_OF_CLUBS ],
      p1FaceCards: [],
      scrap: [ Card.QUEEN_OF_CLUBS, Card.THREE_OF_CLUBS, Card.TWO_OF_SPADES ],
    });
  });

  it('Quadruple counters successfully - P0 Perspective', () => {
    cy.loadGameFixture(0, {
      // Player is P0
      p0Hand: [ Card.ACE_OF_CLUBS, Card.TWO_OF_CLUBS, Card.TWO_OF_DIAMONDS ],
      p0Points: [ Card.TEN_OF_SPADES, Card.ACE_OF_SPADES ],
      p0FaceCards: [ Card.KING_OF_SPADES ],
      // Opponent is P1
      p1Hand: [ Card.TWO_OF_HEARTS, Card.TWO_OF_SPADES ],
      p1Points: [ Card.TEN_OF_HEARTS, Card.ACE_OF_DIAMONDS ],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
    });

    // Player plays ace of clubs as one-off
    cy.get('[data-player-hand-card=1-0]').click();
    cy.get('[data-move-choice=oneOff]').click();

    // Opponent counters (1st counter)
    cy.log('Opponent counters (1st counter)');
    cy.counterOpponent(Card.TWO_OF_HEARTS);

    // Player counters back (2nd counter)
    cy.log('Player counters back (2nd counter)');
    cy.get('#counter-dialog')
      .should('be.visible')
      .contains(`${opponentOne.username} has played the 2♥️ to counter your A♣️`, { includeShadowDom: true });
    cy.get('[data-cy=counter]').click();

    cy.get('#choose-two-dialog').should('be.visible')
      .get('[data-counter-dialog-card=2-0]')
      .click();

    // Opponent counters back (3rd counter)
    cy.log('Opponent counters (3rd counter)');
    cy.counterOpponent(Card.TWO_OF_SPADES);

    // Player counters (4th counter)
    cy.log('Player counters (4th counter)');
    cy.get('#counter-dialog')
      .should('be.visible')
      .contains(`${opponentOne.username} has played the 2♠️ to counter your 2♣️`, { includeShadowDom: true });
    cy.get('[data-cy=counter]').click();
    cy.get('#choose-two-dialog').should('be.visible')
      .get('[data-counter-dialog-card=2-1]')
      .click();
    cy.get('#waiting-for-opponent-counter-scrim').should('be.visible');

    cy.resolveOpponent();
    assertGameState(0, {
      // Player is P0
      p0Hand: [],
      p0Points: [],
      p0FaceCards: [ Card.KING_OF_SPADES ],
      // Opponent is P1
      p1Hand: [],
      p1Points: [],
      p1FaceCards: [ Card.KING_OF_HEARTS ],
      scrap: [
        Card.ACE_OF_CLUBS,
        Card.TWO_OF_HEARTS,
        Card.TWO_OF_CLUBS,
        Card.TWO_OF_SPADES,
        Card.TWO_OF_DIAMONDS,
        Card.TEN_OF_SPADES,
        Card.ACE_OF_SPADES,
        Card.TEN_OF_HEARTS,
        Card.ACE_OF_DIAMONDS,
      ],
    });
  });

  it('Cannot Counter When Opponent Has Queen, dialog message', () => {
    cy.loadGameFixture(0, {
      // Player is P0
      p0Hand: [ Card.ACE_OF_CLUBS, Card.TWO_OF_CLUBS, Card.TWO_OF_DIAMONDS ],
      p0Points: [ Card.TEN_OF_SPADES, Card.ACE_OF_SPADES ],
      p0FaceCards: [],
      // Opponent is P1
      p1Hand: [ Card.TWO_OF_HEARTS, Card.TWO_OF_SPADES ],
      p1Points: [ Card.TEN_OF_HEARTS, Card.ACE_OF_DIAMONDS ],
      p1FaceCards: [ Card.KING_OF_HEARTS, Card.QUEEN_OF_CLUBS ],
    });

    // Player plays ace of clubs as one-off
    cy.log('Player plays ace of clubs as one-off');
    cy.get('[data-player-hand-card=1-0]').click();
    cy.get('[data-move-choice=oneOff]').click();

    // Opponent counters
    cy.log('Opponent counters');
    cy.counterOpponent(Card.TWO_OF_HEARTS);

    // Player cannot counter because of queen
    cy.get('#cannot-counter-dialog')
      .should('be.visible')
      .should('contain', `You cannot Counter, because ${opponentOne.username} has a queen.`)
      .contains(`${opponentOne.username} has played the 2♥️ to counter your A♣️`, { includeShadowDom: true });
    cy.get('[data-cy=cannot-counter-resolve]').click();
  });
});

describe('Opponent May Counter vs Opponent Must Resolve', () => {
  beforeEach(() => {
    cy.setupGameAsP0();
  });

  describe('Opponent May Counter', () => {
    it(`Displays "${opponentOne.username} May counter" when player had neither glasses nor a queen`, () => {
      cy.loadGameFixture(0, {
        // Player is P0
        p0Hand: [ Card.ACE_OF_CLUBS ],
        p0Points: [],
        p0FaceCards: [],
        // Opponent is P1
        p1Hand: [],
        p1Points: [],
        p1FaceCards: [],
      });

      cy.window().its('cuttle.gameStore.opponents.0.username')
        .should('equal', opponentOne.username);
        
      cy.get('[data-player-hand-card=1-0]').click();
      cy.get('[data-move-choice=oneOff]').click();

      cy.get('#waiting-for-opponent-counter-scrim')
        .should('be.visible')
        .should('contain', `${opponentOne.username} May Counter`);

      // make sure drawing is not possible
      cy.window()
        .its('cuttle.gameStore')
        .then(async (store) => {
          try {
            await store.requestDrawCard();
            cy.then(() => {
              assert.fail('Expected request to draw card to error');
            });
          } catch (err) {
            const errors = [
              'Can\'t play while waiting for opponent to counter',
              'game.snackbar.global.notInMainPhase',
            ];
            expect(err).to.be.oneOf(errors);
          }
        });
    });

    it(`Displays "${opponentOne.username} May counter" when player has glasses but opponent has a two in hand`, () => {
      cy.loadGameFixture(0, {
        // Player is P0
        p0Hand: [ Card.ACE_OF_CLUBS ],
        p0Points: [],
        p0FaceCards: [ Card.EIGHT_OF_DIAMONDS ],
        // Opponent is P1
        p1Hand: [ Card.TWO_OF_SPADES ],
        p1Points: [],
        p1FaceCards: [],
      });

      cy.window().its('cuttle.gameStore.opponents.0.username')
        .should('equal', opponentOne.username);

      cy.get('[data-player-hand-card=1-0]').click();
      cy.get('[data-move-choice=oneOff]').click();

      cy.get('#waiting-for-opponent-counter-scrim')
        .should('be.visible')
        .should('contain', `${opponentOne.username} May Counter`);
    });
  });

  describe('Opponent Must Resolve', () => {
    it(`Displays "${opponentOne.username} Must Resolve" when player has a queen`, () => {
      cy.loadGameFixture(0, {
        // Player is P0
        p0Hand: [ Card.ACE_OF_CLUBS ],
        p0Points: [],
        p0FaceCards: [ Card.QUEEN_OF_HEARTS ],
        // Opponent is P1
        p1Hand: [ Card.TWO_OF_SPADES ],
        p1Points: [],
        p1FaceCards: [],
      });

      cy.window().its('cuttle.gameStore.opponents.0.username')
        .should('equal', opponentOne.username);

      cy.get('[data-player-hand-card=1-0]').click();
      cy.get('[data-move-choice=oneOff]').click();

      cy.get('#waiting-for-opponent-counter-scrim')
        .should('be.visible')
        .should('contain', `${opponentOne.username} Must Resolve`);
    });

    it(`Displays "${opponentOne.username} Must Resolve" when player has glasses while opponent does not have a two in hand`, () => {
      cy.loadGameFixture(0, {
        // Player is P0
        p0Hand: [ Card.ACE_OF_CLUBS ],
        p0Points: [],
        p0FaceCards: [ Card.EIGHT_OF_DIAMONDS ],
        // Opponent is P1
        p1Hand: [],
        p1Points: [],
        p1FaceCards: [],
      });

      cy.window().its('cuttle.gameStore.opponents.0.username')
        .should('equal', opponentOne.username);

      cy.get('[data-player-hand-card=1-0]').click();
      cy.get('[data-move-choice=oneOff]').click();

      cy.get('#waiting-for-opponent-counter-scrim')
        .should('be.visible')
        .should('contain', `${opponentOne.username} Must Resolve`);
    });

    it(`Display "${opponentOne.username} Must Resolve" when player has a queen + glasses and their opponent does not have a 2 in hand`, () => {
      cy.loadGameFixture(0, {
        // Player is P0
        p0Hand: [ Card.ACE_OF_CLUBS ],
        p0Points: [],
        p0FaceCards: [ Card.EIGHT_OF_DIAMONDS, Card.QUEEN_OF_HEARTS ],
        // Opponent is P1
        p1Hand: [ Card.TWO_OF_HEARTS ],
        p1Points: [],
        p1FaceCards: [],
      });

      cy.window().its('cuttle.gameStore.opponents.0.username')
        .should('equal', opponentOne.username);

      cy.get('[data-player-hand-card=1-0]').click();
      cy.get('[data-move-choice=oneOff]').click();

      cy.get('#waiting-for-opponent-counter-scrim')
        .should('be.visible')
        .should('contain', `${opponentOne.username} Must Resolve`);
    });
  });
});
