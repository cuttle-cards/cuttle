import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { SnackBarError } from '../fixtures/snackbarError';
import { myUser, playerOne, playerTwo, playerThree } from '../fixtures/userFixtures';
import { seasonFixtures } from '../fixtures/statsFixtures';

dayjs.extend(utc);

export function hasValidSuitAndRank(card) {
  if (!Object.prototype.hasOwnProperty.call(card, 'rank')) {
    return false;
  }
  if (!Object.prototype.hasOwnProperty.call(card, 'suit')) {
    return false;
  }
  if (!Number.isInteger(card.rank)) {
    return false;
  }
  if (!Number.isInteger(card.suit)) {
    return false;
  }
  if (card.rank < 1 || card.rank > 13) {
    return false;
  }
  if (card.suit < 0 || card.suit > 3) {
    return false;
  }
  return true;
}
/**
 * @returns string name of card
 * @param {suit: number, rank: number} card
 */
export function printCard(card) {
  if (card.isHidden) {
    return 'Hidden Card';
  }
  // Jokers: XR (suit 4) and XB (suit 5), dealt only in cutthroat
  if (card.rank === 14 && [ 4, 5 ].includes(card.suit)) {
    return card.suit === 4 ? 'Red Joker' : 'Black Joker';
  }

  if (!hasValidSuitAndRank(card)) {
    throw new Error('Cannot print object not shaped like card');
  }
  let res = '';
  switch (card.rank) {
    case 1:
      res += 'Ace';
      break;
    case 2:
      res += 'Two';
      break;
    case 3:
      res += 'Three';
      break;
    case 4:
      res += 'Four';
      break;
    case 5:
      res += 'Five';
      break;
    case 6:
      res += 'Six';
      break;
    case 7:
      res += 'Seven';
      break;
    case 8:
      res += 'Eight';
      break;
    case 9:
      res += 'Nine';
      break;
    case 10:
      res += 'Ten';
      break;
    case 11:
      res += 'Jack';
      break;
    case 12:
      res += 'Queen';
      break;
    case 13:
      res += 'King';
      break;
  }
  res += ' of ';
  const suits = [ '♣️', '♦️', '♥️', '♠️' ];
  res += suits[card.suit];
  return res;
}
export function printCardList(cards) {
  return cards.map(printCard).join(', ');
}
export function cardsMatch(card1, card2) {
  return card1.rank === card2.rank && card1.suit === card2.suit;
}

/**
 * @param game: game obj from $store
 * @param card: {suit: number, rank: number}
 * @returns id of specified cards
 * @throws error if card not found in game
 */
export function getCardId(game, card) {
  if (cardsMatch(card, game.topCard)) {
    return game.topCard.id;
  }
  if (cardsMatch(card, game.secondCard)) {
    return game.secondCard.id;
  }

  const foundInScrap = game.scrap.find((scrapCard) => cardsMatch(card, scrapCard));
  if (foundInScrap) {
    return foundInScrap.id;
  }

  const foundInP0Hand = game.players[0].hand.find((handCard) => cardsMatch(card, handCard));
  if (foundInP0Hand) {
    return foundInP0Hand.id;
  }

  const foundInP1Hand = game.players[1].hand.find((handCard) => cardsMatch(card, handCard));
  if (foundInP1Hand) {
    return foundInP1Hand.id;
  }

  const foundInDeck = game.deck.find((deckCard) => cardsMatch(card, deckCard));
  if (foundInDeck) {
    return foundInDeck.id;
  }

  throw new Error(
    `Could not find desired card ${card.rank} of ${card.suit} in deck, scrap, or either player's hand`,
  );
}

function cardSortComparator(card1, card2) {
  let res = card1.rank - card2.rank;
  if (res === 0) {
    res = card1.suit - card2.suit;
  }
  return res;
}
export function cardListsMatch(list1, list2) {
  if (list1.length != list2.length) {
    return false;
  }
  list1.sort(cardSortComparator);
  list2.sort(cardSortComparator);
  for (let i = 0; i < list1.length; i++) {
    if (!cardsMatch(list1[i], list2[i])) {
      return false;
    }
  }
  return true;
}
/**
 * @returns sum of ranks of list of card
 * @param cards: {suit: number, rank: number}[]
 */
function sumRanks(cards) {
  return cards.reduce((sum, nextCard) => sum + nextCard.rank, 0);
}
/**
 * @returns count of kings in list
 * @param cards: {suit: number, rank: number}[]
 */
function countKings(cards) {
  return cards.reduce((kingCount, nextCard) => (nextCard.rank === 13 ? kingCount + 1 : kingCount), 0);
}
/**
 *
 * @param kingCount: number
 */
function pointsToWin(kingCount) {
  switch (kingCount) {
    case 0:
      return 21;
    case 1:
      return 14;
    case 2:
      return 10;
    case 3:
      return 5;
    case 4:
      return 0;
    default:
      throw new Error(`Cannot count points to win for invalid kingcount: ${kingCount}`);
  }
}

export function assertSnackbar(message, color = 'error') {
  cy.get(`[data-cy=global-snackbar] .v-snackbar__wrapper`)
    .should('be.visible')
    .should('have.class', `bg-${color}`)
    .find(`.v-snackbar__content`)
    .should('contain', message)
    .get('[data-cy=close-snackbar]')
    .click();
}

/**
 * Attempts to make a move out of turn and confirms that controls are disabled etc
 * Assumes a card is already selected and the move choice overlay is open
 * @param moveName: String is the name of the move event (ex 'oneOff')
 */
export function playOutOfTurn(moveName) {
  // Specified move choice should be disabled
  cy.get(`[data-move-choice=${moveName}]`)
    .should('have.class', 'v-card--disabled')
    .should('contain', 'It\'s not your turn')
    .click({ force: true });
  // Back end should fire error that move is illegal after click is forced
  assertSnackbar(SnackBarError.NOT_YOUR_TURN);
  cy.log(`Correctly prevented attempt to play ${moveName} out of turn`);
}

/**
 * Asserts the revealed cards in a hidden opponent hand render face up with the eye icon
 * @param opponentHand: fixture's list of cards in the opponent's hand
 * @param revealedCards: fixture's list of cards both players have seen (optional)
 */
function assertRevealedOpponentHandCards(opponentHand, revealedCards = []) {
  opponentHand
    .filter((card) => revealedCards.some((revealedCard) => cardsMatch(card, revealedCard)))
    .forEach((card) => {
      cy.get(`[data-opponent-hand-card=${card.rank}-${card.suit}] [data-revealed-icon]`).should('exist');
    });
}

// A pile shows its count as a badge, and no badge while it is empty
function assertPileBadge(dataCy, count) {
  if (count === 0) {
    cy.get(`[data-cy=${dataCy}]`).should('not.exist');
    return;
  }
  cy.get(`[data-cy=${dataCy}] .v-badge__badge`).invoke('text')
    .invoke('trim')
    .should('eq', `${count}`);
}

/**
 * Asserts how many cards the deck shows it has left. An empty deck shows PASS instead of a count
 * @param count: number
 */
export function assertDeckCount(count) {
  assertPileBadge('deck-count-badge', count);
  if (count === 0) {
    cy.get('#empty-deck-text').should('be.visible')
      .should('contain', 'PASS');
  } else {
    cy.get('#empty-deck-text').should('not.exist');
  }
}

/**
 * Asserts how many cards the scrap pile shows it holds
 * @param count: number
 */
export function assertScrapCount(count) {
  assertPileBadge('scrap-count-badge', count);
}

/**
 * Asserts the deck and scrap count badges each sit on the top-right corner of their pile's cards,
 * rather than off to the side. Needs at least one card in each pile
 */
export function assertPileBadgesOnCards() {
  // The deck's top card is part of bg-deck.png: anchored top-left, and 149 of the image's 171px wide
  assertBadgeOnCorner('deck-count-badge', '#deck', 149 / 171);
  assertBadgeOnCorner('scrap-count-badge', '#scrap .scrap-card');
}

// Asserts a badge is centred on the top edge of a card, within its own width of the card's right edge
function assertBadgeOnCorner(dataCy, cardSelector, cardWidthRatio = 1) {
  cy.get(`[data-cy=${dataCy}] .v-badge__badge`).should('be.visible')
    .and(([ badgeElement ]) => {
      const badge = badgeElement.getBoundingClientRect();
      const card = badgeElement.ownerDocument.querySelector(cardSelector).getBoundingClientRect();
      const cardRight = card.left + card.width * cardWidthRatio;
      const centerX = badge.left + badge.width / 2;
      const centerY = badge.top + badge.height / 2;

      expect(centerX, `${dataCy} center`).to.be.within(cardRight - badge.width, cardRight);
      expect(centerY, `${dataCy} middle`).to.be.closeTo(card.top, badge.height / 2);
    });
}

// Asserts the deck and scrap counts, when the fixture gives them
function assertPilesMatchFixture(fixture) {
  if (fixture.scrap) {
    assertScrapCount(fixture.scrap.length);
  }
  if (typeof fixture.deckLength === 'number') {
    assertDeckCount(fixture.deckLength);
  }
}

/**
 * The three-player board's half of assertGameState. Your seat is the bottom panel and each opponent's
 * is the strip marked [data-opponent-seat=pNum], inside which the two-player selectors apply. Goals
 * come from the game's own rule set
 */
function assertThreePlayerDomMatchesFixture(pNum, fixture, spectating) {
  const seats = [ 0, 1, 2 ];
  const playerHasGlasses = fixture[`p${pNum}FaceCards`].some((card) => card.rank === 8);
  cy.window()
    .its('cuttle.gameStore.ruleSet.winThresholds')
    .then((winThresholds) => {
      seats.forEach((seat) => {
        const isPlayer = seat === pNum;
        const role = isPlayer ? 'player' : 'opponent';
        const seatSelector = isPlayer ? '#player-panel' : `[data-opponent-seat=${seat}]`;
        const points = fixture[`p${seat}Points`];
        const faceCards = fixture[`p${seat}FaceCards`];
        const hand = fixture[`p${seat}Hand`];
        const goal = winThresholds[Math.min(countKings(faceCards), winThresholds.length - 1)];

        cy.get(seatSelector).within(() => {
          cy.get(`[data-cy=${role}-score] [data-cy=point-total]`).should('have.text', `${sumRanks(points)}`);
          cy.get(`[data-cy=${role}-score] [data-cy=goal]`)
            .invoke('text')
            .should('match', new RegExp(`(^|\\D)${goal}(\\D|$)`));

          // Each stealer (jack or joker) the fixture lists sits in its base's slot, in stack order. A
          // card listed without stealers is not checked, as fixtures have long left a jack's stack out
          const assertStack = (slotSelector, card) => {
            const stealers = card.attachments ?? [];
            if (stealers.length === 0) {
              return;
            }
            cy.get(slotSelector)
              .find('.jacks-container [data-card-id]')
              .should('have.length', stealers.length)
              .each(($stealer, index) => {
                expect($stealer.attr('data-card-id')).to.eq(stealers[index].id);
              });
          };
          points.forEach((card) => {
            cy.get(`[data-${role}-point-card=${card.rank}-${card.suit}]`);
            assertStack(`.point-slot[data-card-id=${card.id}]`, card);
          });
          faceCards.forEach((card) => {
            cy.get(`[data-${role}-face-card=${card.rank}-${card.suit}]`).as('card');
            if (card.rank === 8) {
              cy.get('@card').should('have.class', 'glasses');
            }
            assertStack(`.royal-slot[data-card-id=${card.id}]`, card);
          });

          if (isPlayer) {
            hand.forEach((card) => {
              cy.get(`[data-player-hand-card=${card.rank}-${card.suit}]`);
            });
            cy.get('[data-player-hand-card]').should('have.length', hand.length);
            return;
          }
          if (hand.length > 0) {
            cy.get('[data-opponent-hand-card]').should('have.length', hand.length);
          } else {
            cy.get('[data-opponent-hand-card]').should('not.exist');
          }
          if (playerHasGlasses || spectating) {
            hand.forEach((card) => {
              cy.get(`[data-opponent-hand-card=${card.rank}-${card.suit}]`);
            });
          } else {
            assertRevealedOpponentHandCards(hand, fixture.revealedCards);
          }
        });
      });
    });
  assertPilesMatchFixture(fixture);
}

function assertDomMatchesFixture(pNum, fixture, spectating) {
  if (fixture.p2Hand) {
    assertThreePlayerDomMatchesFixture(pNum, fixture, spectating);
    return;
  }
  const expectedP0Points = sumRanks(fixture.p0Points);
  const expectedP0PointsToWin = pointsToWin(countKings(fixture.p0FaceCards));
  const expectedP1Points = sumRanks(fixture.p1Points);
  const expectedP1PointsToWin = pointsToWin(countKings(fixture.p1FaceCards));
  let p0Role;
  let p1Role;
  if (pNum === 0) {
    p0Role = 'player';
    p1Role = 'opponent';
  } else if (pNum === 1) {
    p0Role = 'opponent';
    p1Role = 'player';
  } else {
    throw new Error(`Cannot check whether DOM matches fixture for invalid pNum ${pNum}`);
  }
  // Test scores
  cy.get(`#${p0Role}-score`)
    .should('contain', `POINTS: ${expectedP0Points}`)
    .should('contain', `GOAL: ${expectedP0PointsToWin}`);
  cy.get(`#${p1Role}-score`)
    .should('contain', `POINTS: ${expectedP1Points}`)
    .should('contain', `GOAL: ${expectedP1PointsToWin}`);

  let playerHasGlasses = false;

  // Test Point Cards
  fixture.p0Points.forEach((card) => {
    cy.get(`[data-${p0Role}-point-card=${card.rank}-${card.suit}]`);
  });
  fixture.p1Points.forEach((card) => {
    cy.get(`[data-${p1Role}-point-card=${card.rank}-${card.suit}]`);
  });
  // Test Face Cards
  fixture.p0FaceCards.forEach((card) => {
    cy.get(`[data-${p0Role}-face-card=${card.rank}-${card.suit}]`).as('card');
    if (card.rank === 8) {
      cy.get('@card').should('have.class', 'glasses');
      if (pNum === 0) {
        playerHasGlasses = true;
      }
    }
  });
  fixture.p1FaceCards.forEach((card) => {
    cy.get(`[data-${p1Role}-face-card=${card.rank}-${card.suit}]`).as('card');
    if (card.rank === 8) {
      cy.get('@card').should('have.class', 'glasses');
      if (pNum === 1) {
        playerHasGlasses = true;
      }
    }
  });
  // Test Hands
  if (pNum === 0) {
    // Player Hand
    fixture.p0Hand.forEach((card) => {
      cy.get(`[data-player-hand-card=${card.rank}-${card.suit}]`);
    });
    // Opponent Hand
    if (fixture.p1Hand.length > 0) {
      cy.get('[data-opponent-hand-card]').should('have.length', fixture.p1Hand.length);
    } else {
      cy.get('[data-opponent-hand-card]').should('not.exist');
    }
    if (playerHasGlasses || spectating || fixture.topCard === null) {
      fixture.p1Hand.forEach((card) => {
        cy.get(`[data-opponent-hand-card=${card.rank}-${card.suit}]`);
      });
    } else {
      assertRevealedOpponentHandCards(fixture.p1Hand, fixture.revealedCards);
    }
  } else if (pNum === 1) {
    // Player hand
    fixture.p1Hand.forEach((card) => {
      cy.get(`[data-player-hand-card=${card.rank}-${card.suit}]`);
    });
    // Opponent Hand
    if (fixture.p0Hand.length > 0) {
      cy.get('[data-opponent-hand-card]').should('have.length', fixture.p0Hand.length);
    } else {
      cy.get('[data-opponent-hand-card]').should('not.exist');
    }
    if (playerHasGlasses || fixture.topCard === null) {
      fixture.p0Hand.forEach((card) => {
        cy.get(`[data-opponent-hand-card=${card.rank}-${card.suit}]`);
      });
    } else {
      assertRevealedOpponentHandCards(fixture.p0Hand, fixture.revealedCards);
    }
  }
  assertPilesMatchFixture(fixture);
}

export function setupSeasons() {
  cy.wipeDatabase();
  cy.visit('/');

  // Set up season
  const [ , diamondsSeason ] = seasonFixtures;
  diamondsSeason.startTime = dayjs.utc().subtract(2, 'week')
    .subtract(1, 'day')
    .toDate();
  diamondsSeason.endTime = dayjs.utc().add(11, 'weeks')
    .toDate();
  cy.loadSeasonFixture([ diamondsSeason ]);
  // Sign up to players and store their id's for comparison to match data
  cy.signupOpponent(playerOne).as('playerOneId');
  cy.signupOpponent(playerThree).as('playerThreeId');
  // Opponent will be player 2 (the last one we log in as)
  cy.signupOpponent(playerTwo)
    .as('playerTwoId')
    .then(function () {
      // Create match from last week, which current games don't count towards
      const oldMatchBetweenPlayers = {
        player1: this.playerOneId,
        player2: this.playerTwoId,
        winner: this.playerOneId,
        startTime: dayjs.utc().subtract(1, 'week')
          .subtract(1, 'day')
          .toDate(),
        endTime: dayjs.utc().subtract(1, 'week')
          .subtract(1, 'day')
          .toDate(),
      };

      const currentMatchWithDifferentOpponent = {
        player1: this.playerOneId,
        player2: this.playerThreeId,
        winner: null,
        startTime: dayjs.utc().subtract(1, 'hour')
          .toDate(),
        endTime: dayjs.utc().subtract(1, 'hour')
          .toDate(),
      };

      cy.loadMatchFixtures([ oldMatchBetweenPlayers, currentMatchWithDifferentOpponent ]);
    });
}

/**
 * @param fixture:
 * {
 * 	 p0Hand: {suit: number, rank: number}[],
 *   p0Points: {suit: number, rank: number}[],
 *   p0FaceCards: {suit: number, rank: number}[],
 *   p1Hand: {suit: number, rank: number}[],
 *   p1Points: {suit: number, rank: number}[],
 *   p1FaceCards: {suit: number, rank: number}[],
 *   p2Hand?, p2Points?, p2FaceCards?: as above, for a three-player game
 *   revealedCards?: {suit: number, rank: number}[] - cards everyone has seen
 *   p<n>SeenCards?: {suit: number, rank: number}[] - cards elsewhere that only player n has seen
 * }
 * @param pNum: the seat the game is viewed from
 */
export function assertStoreMatchesFixture(pNum, fixture, isSpectating = false) {
  cy.window()
    .its('cuttle.gameStore')
    .then((game) => {
      // An empty deck shows every hand only where the rule set says so; cutthroat's doesn't
      const handsShownOnEmptyDeck = fixture.deck?.length === 0 && game.ruleSet.revealHandsOnEmptyDeck;
      const playerShouldHaveGlasses = fixture[`p${pNum}FaceCards`].some((card) => card.rank === 8);
      for (const gamePlayer of game.players) {
        const i = gamePlayer.pNum;

        const fixturePlayer = {
          hand: fixture[`p${i}Hand`],
          points: fixture[`p${i}Points`],
          faceCards: fixture[`p${i}FaceCards`],
        };

        // Check Hand
        const checkingCurrentPlayer = i === pNum;
        const handShouldBeRevealed =
          checkingCurrentPlayer || playerShouldHaveGlasses || handsShownOnEmptyDeck || isSpectating;
        if (handShouldBeRevealed) {
          expect(cardListsMatch(gamePlayer.hand, fixturePlayer.hand)).to.eq(
            true,
            `P${i} Hand should match fixture, but actual: ${printCardList(
              gamePlayer.hand,
            )} did not match fixture: ${printCardList(fixturePlayer.hand)}`,
          );
        } else {
          expect(gamePlayer.hand.length).to.eq(
            fixturePlayer.hand.length,
            `P${i} hand should have length ${fixturePlayer.hand.length}, 
              but actually had length: ${gamePlayer.hand.length}
          `,
          );

          // Cards everyone has seen, and those the viewer has seen privately, stay face up in an
          // otherwise hidden hand. Only the cards everyone has seen are marked as revealed
          const revealedCards = fixture.revealedCards ?? [];
          const seenCards = fixture[`p${pNum}SeenCards`] ?? [];
          const isIn = (cards) => (card) => cards.some((listedCard) => cardsMatch(card, listedCard));
          const faceUpCards = gamePlayer.hand.filter((card) => !card.isHidden);
          const expectedFaceUpCards = fixturePlayer.hand.filter(isIn([ ...revealedCards, ...seenCards ]));
          expect(cardListsMatch(faceUpCards, expectedFaceUpCards)).to.eq(
            true,
            `P${i} Hand should show only its revealed and seen cards ${printCardList(expectedFaceUpCards)},
            but actual hand showed: ${printCardList(faceUpCards)}`,
          );
          expect(faceUpCards.every((card) => Boolean(card.isRevealed) === isIn(revealedCards)(card))).to.eq(
            true,
            `P${i} Hand should mark only ${printCardList(revealedCards)} as revealed,
            but actual hand showed: ${printCardList(faceUpCards)}`,
          );

          const allOthersHidden = gamePlayer.hand
            .filter((card) => card.isHidden)
            .every((card) => !card.id && !card.rank && !card.suit);
          expect(allOthersHidden).to.eq(
            true,
            `All unrevealed cards in P${i} Hand should be hidden, 
            but actual hand included known cards: ${printCardList(gamePlayer.hand)}`,
          );
        }

        // Points
        expect(cardListsMatch(gamePlayer.points, fixturePlayer.points)).to.eq(
          true,
          `P${i} Points should match fixture, but actual: ${printCardList(
            gamePlayer.points,
          )} did not match fixture: ${printCardList(fixturePlayer.points)}`,
        );

        // Face Cards
        expect(cardListsMatch(gamePlayer.faceCards, fixturePlayer.faceCards)).to.eq(
          true,
          `P${i} Face Cards should match fixture, but actual: ${printCardList(
            gamePlayer.faceCards,
          )} did not match fixture: ${printCardList(fixturePlayer.faceCards)}`,
        );
      } // End loop through players

      // Scrap (if specified)
      if (fixture.scrap) {
        expect(
          fixture.scrap.every((card) => game.scrap.some((scrapCard) => cardsMatch(card, scrapCard))),
        ).to.eq(
          true,
          `Scrap should match fixture, but actual ${printCardList(
            game.scrap,
          )} did not contain: ${printCardList(fixture.scrap)}`,
        );
      }

      // Deck size if specified. Only the size is assertable from a player's perspective:
      // create-socket-events' hideDeck() replaces every deck card with { isHidden: true }
      // except while resolving a seven or once revealed, so the cards are otherwise unknowable here.
      if (typeof fixture.deckLength === 'number') {
        expect(game.deck.length).to.eq(
          fixture.deckLength,
          `Expected deck to hold ${fixture.deckLength} cards, but it held ${game.deck.length}`,
        );
      }

      // Top Card if specified
      if (fixture.topCard) {
        expect(cardsMatch(game.topCard, fixture.topCard)).to.eq(
          true,
          `Expected top card ${printCard(game.topCard)} to match fixture topcard: ${printCard(
            fixture.topCard,
          )}`,
        );
      }

      if (fixture.secondCard) {
        expect(cardsMatch(game.secondCard, fixture.secondCard)).to.eq(
          true,
          `Expected second card ${printCard(game.secondCard)} to match fixture second card: ${printCard(
            fixture.secondCard,
          )}`,
        );
      }
    });
}

export function assertVictory(score = null) {
  cy.log('Asserting player victory');
  cy.get('#game-over-dialog').should('be.visible')
    .get('[data-cy=victory-heading]')
    .should('be.visible');
  cy.window()
    .its('cuttle.gameStore')
    .then((game) => {
      if (game.isRanked) {
        const matchWinner = game.currentMatch.winner;
        cy.get('#game-over-dialog')
          .should('be.visible')
          .should('contain', matchWinner ? 'Gottem!' : 'You Won');

        cy.get('[data-cy=continue-match-banner]')
          .should('be.visible')
          .should('contain', matchWinner ? 'Good Match!' : 'Continue Match?')
          .find('[data-cy=ranked-icon]');
      } else {
        cy.get('#game-over-dialog').find('[data-cy=victory-heading]')
          .should('contain', 'You Won');

        cy.get('[data-cy=continue-match-banner]')
          .should('be.visible')
          .should('contain', 'Rematch?')
          .find('[data-cy=casual-icon]');
      }

      if (!score) {
        return;
      }
      const { wins, losses, stalemates } = score;

      cy.get('[data-cy=match-score-counter]').should('be.visible');
      cy.get('[data-cy=match-score-counter-wins]')
        .should('contain', `W: ${wins}`)
        .should('have.class', 'selected');
      cy.get('[data-cy=match-score-counter-losses]')
        .should('contain', `L: ${losses}`)
        .should('not.have.class', 'selected');
      cy.get('[data-cy=match-score-counter-stalemates]')
        .should('contain', `T: ${stalemates}`)
        .should('not.have.class', 'selected');
    });
}

export function assertLoss(score = null) {
  cy.log('Asserting player loss');
  cy.get('#game-over-dialog').should('be.visible')
    .get('[data-cy=loss-heading]')
    .should('be.visible');
  cy.window()
    .its('cuttle.gameStore')
    .then((game) => {
      if (game.isRanked) {
        const matchWinner = game.currentMatch.winner;
        cy.get('#game-over-dialog')
          .should('be.visible')
          .should('contain', matchWinner ? 'Outmatched...' : 'You Lose');

        cy.get('[data-cy=continue-match-banner]')
          .should('be.visible')
          .should('contain', matchWinner ? 'Good Match!' : 'Continue Match?')
          .find('[data-cy=ranked-icon]');
      } else {
        cy.get('#game-over-dialog').find('[data-cy=loss-heading]')
          .should('contain', 'You Lose');

        cy.get('[data-cy=continue-match-banner]')
          .should('be.visible')
          .should('contain', 'Rematch?')
          .find('[data-cy=casual-icon]');
      }

      if (!score) {
        return;
      }

      const { wins, losses, stalemates } = score;

      cy.get('[data-cy=match-score-counter]').should('be.visible');
      cy.get('[data-cy=match-score-counter-wins]')
        .should('contain', `W: ${wins}`)
        .should('not.have.class', 'selected');
      cy.get('[data-cy=match-score-counter-losses]')
        .should('contain', `L: ${losses}`)
        .should('have.class', 'selected');
      cy.get('[data-cy=match-score-counter-stalemates]')
        .should('contain', `T: ${stalemates}`)
        .should('not.have.class', 'selected');
    });
}

export function assertStalemate(score = null) {
  cy.log('Asserting stalemate');
  cy.get('#game-over-dialog')
    .should('be.visible')
    .get('[data-cy=stalemate-heading]')
    .should('be.visible')
    .should('contain', 'Stalemate');

  cy.window()
    .its('cuttle.gameStore')
    .then((game) => {
      if (game.isRanked) {
        cy.get('#game-over-dialog').should('be.visible');

        cy.get('[data-cy=continue-match-banner]')
          .should('be.visible')
          .should('contain', 'Continue Match?')
          .find('[data-cy=ranked-icon]');
      } else {
        cy.get('#game-over-dialog').find('[data-cy=stalemate-heading]')
          .should('contain', 'Stalemate');

        cy.get('[data-cy=continue-match-banner]')
          .should('be.visible')
          .should('contain', 'Rematch?')
          .find('[data-cy=casual-icon]');
      }

      if (!score) {
        return;
      }
      const { wins, losses, stalemates } = score;
      cy.get('[data-cy=match-score-counter]').should('be.visible');
      cy.get('[data-cy=match-score-counter-wins]')
        .should('contain', `W: ${wins}`)
        .should('not.have.class', 'selected');
      cy.get('[data-cy=match-score-counter-losses]')
        .should('contain', `L: ${losses}`)
        .should('not.have.class', 'selected');
      cy.get('[data-cy=match-score-counter-stalemates]')
        .should('contain', `T: ${stalemates}`)
        .should('have.class', 'selected');
    });
}

/**
 * Who sits in each seat of a game set up with cy.setupThreePlayerGame(pNum): myUser in seat pNum,
 * and playerOne then playerTwo in the other seats, lowest first. To act as an opponent, log the
 * test's socket in as them with cy.recoverSessionOpponent(threePlayerSeats(pNum)[opponentPNum])
 * @param pNum: 0 | 1 | 2 - the seat the page plays in
 * @param opponents: userFixture[] - the two opponents, in the order they take the other seats
 * @returns userFixture[] indexed by pNum
 */
export function threePlayerSeats(pNum, opponents = [ playerOne, playerTwo ]) {
  const remaining = [ ...opponents ];
  return [ 0, 1, 2 ].map((seat) => (seat === pNum ? myUser : remaining.shift()));
}

/**
 * Opens the History drawer of a board on a small screen, checks that it shows the newest entry of a
 * log too long to fit and follows new entries, then closes it. Overwrites the page's log
 */
export function assertHistoryDrawerFollowsLog() {
  const assertNewestLogInView = (text) => {
    cy.get('[data-cy=history-drawer] [data-cy=history-log]').last()
      .should('have.text', text)
      .and(($log) => {
        const list = $log[0].parentElement;
        expect(list.scrollHeight, 'log is too long to fit').to.be.greaterThan(list.clientHeight);
        const { top, bottom } = $log[0].getBoundingClientRect();
        expect(top, 'newest entry top').to.be.at.least(list.getBoundingClientRect().top);
        expect(bottom, 'newest entry bottom').to.be.at.most(Cypress.config('viewportHeight'));
      });
  };

  cy.window().its('cuttle.gameStore')
    .then((gameStore) => {
      gameStore.log = Array.from({ length: 40 }, (_, index) => `Entry ${index + 1}`);
    });
  cy.get('[data-cy=history-drawer-button]').click();
  cy.get('[data-cy=close-history-drawer]').should('be.visible');
  assertNewestLogInView('Entry 40');

  cy.window().its('cuttle.gameStore')
    .then((gameStore) => {
      gameStore.log = [ ...gameStore.log, 'Entry 41' ];
    });
  assertNewestLogInView('Entry 41');

  cy.get('[data-cy=close-history-drawer]').click();
  cy.get('[data-cy=history-drawer]').should('not.be.visible');
}

export function setupGameBetweenTwoUnseenPlayers(gameName, isRanked = false) {
  cy.createGameOpponent(gameName, isRanked).then(({ gameId }) => {
    cy.wrap(gameId).as(`${gameName}GameId`);
    cy.recoverSessionOpponent(playerOne);
    cy.subscribeOpponent(gameId);
    cy.readyOpponent(gameId);
    cy.recoverSessionOpponent(playerTwo);
    cy.subscribeOpponent(gameId);
    cy.readyOpponent(gameId);
  });
}

export function assertGameOverAsSpectator({
  p1Wins,
  p2Wins,
  stalemates,
  winner,
  isRanked,
  rematchWasDeclined,
}) {
  let headingDataCy;
  let headingText;
  let selectedScore;
  let matchIsOver = false;
  switch (winner) {
    case 'p1':
      headingDataCy = 'p1-wins-heading';
      headingText = 'P1 Wins';
      if (isRanked && p1Wins >= 2) {
        matchIsOver = true;
        headingText += ' Match';
      }
      selectedScore = '[data-cy=match-score-counter-wins]';
      break;
    case 'p2':
      headingDataCy = 'p2-wins-heading';
      headingText = 'P2 Wins';
      if (isRanked && p2Wins >= 2) {
        matchIsOver = true;
        headingText += ' Match';
      }
      selectedScore = '[data-cy=match-score-counter-losses]';
      break;
    default:
      headingDataCy = 'stalemate-heading';
      headingText = 'Stalemate';
      selectedScore = '[data-cy=match-score-counter-stalemates]';
      break;
  }
  cy.log('Asserting P0 Win as Stalemate');
  cy.get('#game-over-dialog')
    .should('be.visible')
    .get(`[data-cy=${headingDataCy}]`)
    .should('be.visible')
    .should('contain', headingText);

  cy.get('[data-cy=match-score-counter]').should('be.visible');
  cy.get('[data-cy=match-score-counter-wins]').should('contain', `P1: ${p1Wins}`);
  cy.get('[data-cy=match-score-counter-losses]').should('contain', `P2: ${p2Wins}`);
  cy.get('[data-cy=match-score-counter-stalemates]').should('contain', `T: ${stalemates}`);

  cy.get(selectedScore).should('have.class', 'selected');

  const isRankedIcon = isRanked ? 'ranked-icon' : 'casual-icon';
  const rankedIconVisibility = rematchWasDeclined ? 'not.exist' : 'be.visible';
  const bannerMessage = rematchWasDeclined
    ? 'Player left - click to go home.'
    : matchIsOver
      ? 'Good Match!'
      : 'Continue Spectating?';
  cy.get('[data-cy=continue-match-banner]')
    .should('be.visible')
    .should('contain', bannerMessage)
    .find(`[data-cy=${isRankedIcon}]`)
    .should(rankedIconVisibility);
}

export function rematchPlayerAsSpectator(userFixture, rematch = true) {
  // Identify whether userFixture is for originalP0 or originalP1
  cy.window()
    .its('cuttle.gameStore')
    .then((gameStore) => {
      const firstGame = gameStore.currentMatch?.games[0] ?? null;
      const [ opponent ] = gameStore.opponents;
      const originalP0 = firstGame?.p0 === opponent.id ? opponent : gameStore.player;
      const cardSelector = originalP0.username === userFixture.username ? 'my' : 'opponent';

      cy.wrap(cardSelector).as('whichPlayer');
    });
  cy.recoverSessionOpponent(userFixture);

  cy.wait(1000);
  cy.url().then((url) => {
    const oldGameId = Number(url.split('/').pop());
    cy.get('@whichPlayer').then((whichPlayer) => {
      cy.rematchOpponent({ gameId: oldGameId, rematch, whichPlayer });
    });
  });
}

/**
 * @param fixture:
 * {
 * 	 p0Hand: {suit: number, rank: number}[],
 *   p0Points: {suit: number, rank: number}[],
 *   p0FaceCards: {suit: number, rank: number}[],
 *   p1Hand: {suit: number, rank: number}[],
 *   p1Points: {suit: number, rank: number}[],
 *   p1FaceCards: {suit: number, rank: number}[],
 *   p2Hand?, p2Points?, p2FaceCards?: as above, for a three-player game
 *   deckLength?: number - asserts how many cards remain in the deck
 * }
 * @param pNum: int [0, 1], or [0, 2] in a three-player game
 */
export function assertGameState(pNum, fixture, spectating = false) {
  cy.log('Asserting game state:', fixture);
  assertDomMatchesFixture(pNum, fixture, spectating);
  assertStoreMatchesFixture(pNum, fixture, spectating);
}
