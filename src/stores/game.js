import { ref, computed, nextTick } from 'vue';
import { defineStore } from 'pinia';
import { useAuthStore } from '@/stores/auth';
import { useGameHistoryStore } from '@/stores/gameHistory';
import { useRoute } from 'vue-router';
import { cloneDeep } from 'lodash';
import { io } from '@/plugins/sails.js';
import MoveType from '../../utils/MoveType.json';
import GameStatus from '../../utils/GameStatus.json';
import GamePhase from '../../utils/GamePhase.json';
import STANDARD_RULES from '../../utils/variants/standard.json';
import { sleep } from '../util/sleep';
import { handleInGameEvents } from '@/plugins/sockets/inGameEvents';
import { ROUTE_NAME_VS_AI } from '@/router';
import { stealTargetIds } from '@/routes/game/three-player/seats';

/**
 * @returns number of queens a given player has
 * @param player is the player object
 */
function queenCount(player) {
  if (!player?.faceCards) {
    return 0;
  }
  return player?.faceCards?.reduce((queenCount, card) => queenCount + (card.rank === 12 ? 1 : 0), 0) ?? 0;
}

const kingCount = (player) => player?.faceCards?.filter((card) => card.rank === 13).length ?? 0;
const pointTotal = (player) => player?.points?.reduce((total, card) => total + card.rank, 0) || 0;

const compareByRankThenSuit = (card1, card2) => card1.rank - card2.rank || card1.suit - card2.suit;

/**
 * Leaves a hand holding hidden cards in the order the server sent it. Hidden cards have no rank
 * or suit, so there is no ordering that covers a partly revealed hand: sorting one would compare
 * the revealed cards to each other while every comparison against a hidden card came back equal,
 * and adjacent revealed cards would jump position at the moment they were revealed.
 */
const sortCards = (cards) => {
  if (cards?.some(({ isHidden }) => isHidden)) {
    return cards;
  }
  return cards?.sort(compareByRankThenSuit);
};

const setPlayers = (player) => {
  return {
    ...player,
    // updateBoard sorts the hand, once it knows whose hand it is
    hand: player.hand?.map((card) => createGameCard(card)),
    points: sortCards(player.points)?.map((card) => createGameCard(card)),
    faceCards: sortCards(player.faceCards)?.map((card) => createGameCard(card)),
  };
};

class GameCard {
  constructor(card) {
    const str_rank =
      {
        1: 'A',
        11: 'J',
        12: 'Q',
        13: 'K',
      }[card.rank] ?? card.rank;
    const str_suit = [ '♣️', '♦️', '♥️', '♠️' ][card.suit];
    this.createdAt = card.createdAt;
    this.updatedAt = card.updatedAt;
    this.id = card.id;
    this.suit = card.suit;
    this.rank = card.rank;
    this.isFrozen = card.isFrozen;
    // The pNum of the player who played the card, e.g. whose Two a counter is
    this.owner = card.owner;
    // Both players have seen this card, so it shows face up in a hidden hand or on the deck
    this.isRevealed = card.isRevealed;
    // The pNums of the players who have privately seen this card, through Glasses. Only sent for your
    // own hand (every hand for a spectator), and never at two players
    this.knownBy = card.knownBy;
    this.name = str_rank + str_suit;
    this.attachments = card.attachments?.map((attachment) => createGameCard(attachment));
  }
}
const createGameCard = (card) => {
  if (!card) {
    return null;
  }
  // Short-circuit hidden cards to leave them as-is
  if (card.isHidden) {
    return card;
  }
  return new GameCard(card);
};

export const useGameStore = defineStore('game', () => {
  // State
  let pendingSpectateLoads = 0;
  const id = ref(null);
  const chat = ref([]);
  const deck = ref([]);
  const log = ref([]);
  const name = ref(null);
  const p0Ready = ref(false);
  const p1Ready = ref(false);
  const p2Ready = ref(false);
  const p0Rematch = ref(null);
  const p1Rematch = ref(null);
  const p2Rematch = ref(null);
  const rematchGameId = ref(null);
  const phase = ref(null);
  const passes = ref(0);
  const players = ref([]);
  const spectatingUsers = ref([]);
  const scrap = ref([]);
  const turn = ref(0);
  // Who may move next, as the server reports it
  const activePlayerPNum = ref(null);
  const twos = ref([]);
  const oneOff = ref(null);
  const oneOffTarget = ref(null);
  // The pNum a pending Two, Four or Nine acts on. Stays set while a four's victim reveals and discards
  const oneOffTargetPNum = ref(null);
  // Cards the victim of a four revealed, from which the four's player chooses two to discard
  const fourRevealedCards = ref([]);
  const isRanked = ref(false);
  // The rule set the server resolved for this game, or null until a game arrives
  const gameRuleSet = ref(null);

  // Threes
  const lastEventPlayerChoosing = ref(false);
  const lastEventThreeTarget = ref(null);

  // Last Event
  const lastEventChange = ref(null);
  const lastEventOneOffRank = ref(null);
  // Set only while a nine's topdeck animation is in flight. Drives both the face-down flip
  // (GameCard renders its back when suit/rank are withheld) and the toward-the-deck exit.
  const topdeckedCard = ref(null);
  // Which list the topdecked card sat in, captured before the server state lands so the row
  // it leaves from animates toward the deck while the others keep their usual direction:
  // 'playerPoints' | 'playerFaceCards' | 'playerJacks' | 'opponent...' equivalents.
  const topdeckedCardZone = ref(null);
  const lastEventPlayedBy = ref(null);
  // GameOver
  const gameIsOver = ref(false);
  const winnerPNum = ref(null);
  const conceded = ref(false);
  const currentMatch = ref(null);
  const iWantToContinueSpectating = ref(false);
  const status = ref(GameStatus.ARCHIVED);

  // Stores
  const authStore = useAuthStore();
  const gameHistoryStore = useGameHistoryStore();
  const route = useRoute();

  // Computed (getters)
  const isVsAi = computed(() => route.name === ROUTE_NAME_VS_AI);

  // The rule set this game is played under, as the server resolved it. Standard until a game arrives
  const ruleSet = computed(() => gameRuleSet.value ?? STANDARD_RULES);
  const handLimit = computed(() => ruleSet.value.handLimit);
  // How many seats the game has, filled or not
  const seatCount = computed(() => ruleSet.value.playerCount);

  /**
   * Points a player with kingCount Kings needs to win. A player with more Kings than the win table
   * covers needs its last entry. Mirrors pointsToWin in utils/variants
   */
  function pointsToWin(kingCount) {
    const { winThresholds } = ruleSet.value;
    return winThresholds[Math.min(kingCount, winThresholds.length - 1)];
  }

  /**
   * The player in seat pNum, or null if the seat is empty. Seats are read from each player's pNum,
   * which every payload sends, never from their place in players: a lobby with an empty seat lists
   * only the seated players
   */
  function playerAt(pNum) {
    return players.value.find((seatedPlayer) => seatedPlayer.pNum === pNum) ?? null;
  }
  function pointTotalOf(pNum) {
    return pointTotal(playerAt(pNum));
  }
  function queenCountOf(pNum) {
    return queenCount(playerAt(pNum));
  }
  // Points the player in seat pNum needs to win, with the Kings they have now
  function pointsToWinFor(pNum) {
    return pointsToWin(kingCount(playerAt(pNum)));
  }

  // Whether pNum names one of this game's seats, filled or not. Spectators pick their seat with it
  function isValidSeat(pNum) {
    return Number.isInteger(pNum) && pNum >= 0 && pNum < seatCount.value;
  }

  const myPNum = computed(() => {
    const userPNum = players.value.find(({ username }) => username === authStore.username)?.pNum ?? -1;

    if (gameHistoryStore.isSpectating) {
      const queryPNum = Number(route.query.pNum);
      // A spectator watches from the seat the URL names, if the game has it
      if (isValidSeat(queryPNum)) {
        return queryPNum;
      }

      const userWasPlayer = userPNum !== -1;
      const gameIsComplete = [ GameStatus.FINISHED, GameStatus.ARCHIVED ].includes(status.value);

      // Check if a completed game is viewed by a player
      if (userWasPlayer && gameIsComplete) {
        return userPNum;
      }
      return 0;
    }

    return userPNum > -1 ? userPNum : null;
  });
  const player = computed(() => playerAt(myPNum.value) ?? undefined);
  const playerPointTotal = computed(() => pointTotal(player.value));
  const playerQueenCount = computed(() => queenCount(player.value));
  const playerUsername = computed(() => player.value?.username ?? null);
  /**
   * Every other seated player, clockwise from you, so opponents[0] acts next after you. At two
   * players it holds the sole opponent once they have joined
   */
  const opponents = computed(() => {
    if (myPNum.value === null) {
      return [];
    }
    const seatsAfterMe = (pNum) => (pNum - myPNum.value + seatCount.value) % seatCount.value;
    return players.value
      .filter(({ pNum }) => pNum !== myPNum.value)
      .sort((a, b) => seatsAfterMe(a.pNum) - seatsAfterMe(b.pNum));
  });
  // Each seat's readiness in the lobby, by pNum
  const readiness = [ p0Ready, p1Ready, p2Ready ];
  function isReady(pNum) {
    return readiness[pNum]?.value ?? false;
  }
  const allPlayersReady = computed(() =>
    Array.from({ length: seatCount.value }, (_, pNum) => pNum).every((pNum) => isReady(pNum)),
  );
  // Each seat's answer to a rematch, by pNum: true to play again, false to leave, null until they answer
  const rematchAnswers = [ p0Rematch, p1Rematch, p2Rematch ];
  function rematchOf(pNum) {
    return rematchAnswers[pNum]?.value ?? null;
  }
  // Sets every seat's rematch answer at once, e.g. when the server starts the rematch
  function setEveryRematch(rematch) {
    rematchAnswers.forEach((answer) => {
      answer.value = rematch;
    });
  }
  const seatPNums = computed(() => Array.from({ length: seatCount.value }, (_, pNum) => pNum));
  // A rematch starts only once every seat accepts, and is off once any seat declines
  const everyoneWantsRematch = computed(() => seatPNums.value.every((pNum) => rematchOf(pNum) === true));
  const someoneDeclinedRematch = computed(() => seatPNums.value.some((pNum) => rematchOf(pNum) === false));
  const playerWins = computed(() => gameIsOver.value && winnerPNum.value === myPNum.value);
  const resolvingSeven = computed(() => phase.value === GamePhase.RESOLVING_SEVEN);
  const showingSevenReveal = ref(false);
  const firstCardRevealed = ref(true);
  const secondCardRevealed = ref(true);
  // The pNum of the player whose turn it is, as on the server: p0 always starts and turns pass to every
  // seat in order. Counts the seats from the rule set, not the players listed. Null until a game arrives
  const whoseTurn = computed(() => (players.value.length ? turn.value % seatCount.value : null));
  const isPlayersTurn = computed(() => whoseTurn.value !== null && whoseTurn.value === myPNum.value);

  // The players a move involves. The overlays and dialogs both boards share read these rather than a
  // single opponent, since at three players they can be different people

  // Who may move next, as the server reports it: whom a waiting overlay names
  const activePlayer = computed(() => playerAt(activePlayerPNum.value));
  // Whoever's turn it is, which makes them the caster of a pending one-off
  const turnPlayer = computed(() => playerAt(whoseTurn.value));
  // Who a pending Two, Four or Nine acts on, such as the four's victim
  const oneOffTargetPlayer = computed(() => playerAt(oneOffTargetPNum.value));
  /**
   * Who played the top of the stack: the owner of the last Two, or the one-off's caster when nobody
   * has countered. Their Queens decide whether a counter is allowed, as the server checks
   */
  const stackTopPNum = computed(() => twos.value.at(-1)?.owner ?? whoseTurn.value);
  /**
   * Whether the player in seat pNum could play a stealer: some other seat has a card it may target.
   * A jack needs a point card on a board with no Queen; a joker needs a Royal or the top stealer of a
   * stack, under the graded Queen rule
   * @param {number} pNum the seat that would play it
   * @param {{ rank: number }} stealer the jack or joker; a jack when omitted
   */
  function hasStealTargets(pNum, stealer = { rank: 11 }) {
    return players.value.some(
      (seatedPlayer) => seatedPlayer.pNum !== pNum && stealTargetIds(seatedPlayer, stealer).length > 0,
    );
  }
  /**
   * Whether the player in seat pNum, resolving a Seven, can play neither revealed card, and so must
   * scrap one. Every other card can at least be played for points or as a Royal, so only stealers
   * (jacks and jokers) can be unplayable, as the server's seven-discard checks
   */
  function mustDiscardFromSeven(pNum) {
    const revealed = [ topCard.value, secondCard.value ].filter(Boolean);
    return (
      revealed.length > 0 &&
      revealed.every((card) => [ 11, 14 ].includes(card.rank) && !hasStealTargets(pNum, card))
    );
  }
  const hasGlassesEight = computed(() => {
    const faceCards = player.value?.faceCards ?? [];
    return faceCards.some((card) => card.rank === 8);
  });
  const iWantRematch = computed(() => {
    if (myPNum.value === null) {
      return false;
    }
    return rematchOf(myPNum.value);
  });
  // Whether any other player has left rather than rematch, which ends the rematch for you too
  const otherPlayerDeclinedRematch = computed(() =>
    seatPNums.value.some((pNum) => pNum !== myPNum.value && rematchOf(pNum) === false),
  );
  // Counter priority passes clockwise, which the server works out from the stack and the last mover
  const waitingForOpponentToCounter = computed(() => {
    const counteringPhase = phase.value === GamePhase.COUNTERING;
    return counteringPhase && activePlayerPNum.value !== null && activePlayerPNum.value !== myPNum.value;
  });
  const myTurnToCounter = computed(() => {
    const counteringPhase = phase.value === GamePhase.COUNTERING;
    return counteringPhase && activePlayerPNum.value !== null && activePlayerPNum.value === myPNum.value;
  });
  /**
   * Whether whoever may counter now is the last in line, so that passing resolves the one-off rather
   * than declining it to the next player. Mirrors counterPriority in utils/variants: candidates are
   * asked clockwise from whoever played the top of the stack, who is never asked, so the holder is
   * last when the next seat clockwise is that player. Always true at two players
   */
  const lastInLineToCounter = computed(() => {
    if (activePlayerPNum.value === null) {
      return false;
    }
    return (activePlayerPNum.value + 1) % seatCount.value === stackTopPNum.value;
  });
  const waitingForOpponentToPickFromScrap = computed(
    () => phase.value === GamePhase.RESOLVING_THREE && !isPlayersTurn.value,
  );
  const pickingFromScrap = computed(() => phase.value === GamePhase.RESOLVING_THREE && isPlayersTurn.value);
  // Legacy: no live game enters RESOLVING_FOUR as of rules 3.0.0 (fours resolve through
  // RESOLVING_FOUR_REVEAL and RESOLVING_FOUR_DISCARD since 4.0.0), but replaying a stored game
  // that did still renders the dialog.
  const showResolveFour = computed(() => phase.value === GamePhase.RESOLVING_FOUR && !isPlayersTurn.value);
  const waitingForOpponentToDiscard = computed(() => {
    switch (phase.value) {
      case GamePhase.RESOLVING_FOUR:
        return isPlayersTurn.value;
      case GamePhase.RESOLVING_FIVE:
      case GamePhase.DISCARDING_TO_HAND_LIMIT:
        return !isPlayersTurn.value;
      default:
        return false;
    }
  });
  // A four's victim reveals three cards on the four player's turn. The server makes the victim the
  // active player, so everyone else waits: the four's player and, at three players, the bystander,
  // whose turn it isn't either but whose hand the four never touched...
  const revealingForFour = computed(
    () =>
      phase.value === GamePhase.RESOLVING_FOUR_REVEAL &&
      activePlayerPNum.value !== null &&
      activePlayerPNum.value === myPNum.value,
  );
  const waitingForOpponentToRevealForFour = computed(
    () =>
      phase.value === GamePhase.RESOLVING_FOUR_REVEAL &&
      activePlayerPNum.value !== null &&
      activePlayerPNum.value !== myPNum.value,
  );
  // ...then the four's player chooses two of them for the victim to discard
  const choosingFourDiscards = computed(
    () => phase.value === GamePhase.RESOLVING_FOUR_DISCARD && isPlayersTurn.value,
  );
  const waitingForOpponentToChooseFourDiscards = computed(
    () => phase.value === GamePhase.RESOLVING_FOUR_DISCARD && !isPlayersTurn.value,
  );
  const showResolveFive = computed(() => phase.value === GamePhase.RESOLVING_FIVE && isPlayersTurn.value);
  const showDiscardToHandLimit = computed(
    () => phase.value === GamePhase.DISCARDING_TO_HAND_LIMIT && isPlayersTurn.value
  );
  const playingFromDeck = computed(() => phase.value === GamePhase.RESOLVING_SEVEN && isPlayersTurn.value);
  const waitingForOpponentToPlayFromDeck = computed(
    () => phase.value === GamePhase.RESOLVING_SEVEN && !isPlayersTurn.value,
  );
  const waitingForOpponentToStalemate = computed(
    () => phase.value === GamePhase.CONSIDERING_STALEMATE && lastEventPlayedBy.value === myPNum.value,
  );
  const consideringOpponentStalemateRequest = computed(
    () => phase.value === GamePhase.CONSIDERING_STALEMATE && lastEventPlayedBy.value !== myPNum.value,
  );
  const topCard = computed(() => deck.value[0] ?? null);
  const secondCard = computed(() => deck.value[1] ?? null);

  const showOpponentHand = computed(
    () => gameHistoryStore.isSpectating || hasGlassesEight.value || !topCard.value,
  );

  // Actions
  /**
   * Everything that describes the position on screen. A spectator paused behind the live edge skips
   * this, so incoming moves can't redraw the board they deliberately stopped on.
   */
  function updateBoard(newGame) {
    const wasShowingOpponentHand = showOpponentHand.value;
    lastEventChange.value = newGame.lastEvent?.change ?? null;
    lastEventOneOffRank.value = newGame.lastEvent?.oneOff?.rank ?? null;
    const lastEventPlayer = newGame.lastEvent?.pNum;
    lastEventPlayerChoosing.value =
      typeof lastEventPlayer === 'number' && myPNum.value !== null ? lastEventPlayer === myPNum.value : null;
    lastEventThreeTarget.value = null;
    lastEventPlayedBy.value = newGame.lastEvent?.pNum ?? null;
    id.value = newGame.id ?? id.value;
    turn.value = newGame.turn ?? turn.value;
    activePlayerPNum.value = newGame.activePlayerPNum ?? null;
    deck.value = newGame.deck?.map((card) => createGameCard(card)) ?? deck.value;
    scrap.value = newGame.scrap?.map((card) => createGameCard(card)) ?? scrap.value;
    name.value = newGame.name ?? name.value;
    p0Ready.value = newGame.p0Ready ?? p0Ready.value;
    p1Ready.value = newGame.p1Ready ?? p1Ready.value;
    p2Ready.value = newGame.p2Ready ?? p2Ready.value;
    gameRuleSet.value = newGame.ruleSet ?? gameRuleSet.value;
    passes.value = newGame.passes ?? passes.value;
    if (newGame.players) {
      // Each seat's hand before the update, by pNum, so its slots carry over to the same seat
      const previousHands = new Map(players.value.map(({ pNum, hand }) => [ pNum, hand ?? [] ]));
      players.value = newGame.players.map((player) => setPlayers(player));
      // A seated player sees the opponent's hand in the server's order, so a revealed card never
      // jumps. Their own hand, and both hands for a spectator, stay sorted
      const isSeated = !gameHistoryStore.isSpectating && pendingSpectateLoads === 0 && myPNum.value !== null;
      const turnedFaceDown = wasShowingOpponentHand && !showOpponentHand.value;
      // Both hands get keys, since a spectator's opponent can switch seats once the spectate url loads
      players.value.forEach((player) => {
        if (player.hand) {
          const hand = isSeated && player.pNum !== myPNum.value ? player.hand : sortCards(player.hand);
          player.hand = assignHandKeys(previousHands.get(player.pNum) ?? [], hand, turnedFaceDown);
        }
      });
    }
    twos.value = newGame.twos?.map((card) => createGameCard(card)) ?? twos.value;
    oneOff.value = createGameCard(newGame.oneOff) ?? null;
    oneOffTarget.value = createGameCard(newGame.oneOffTarget) ?? null;
    oneOffTargetPNum.value = newGame.oneOffTargetPNum ?? null;
    fourRevealedCards.value = newGame.fourRevealedCards?.map((card) => createGameCard(card)) ?? [];
    isRanked.value = newGame.isRanked ?? isRanked.value;
    currentMatch.value = newGame.currentMatch ?? currentMatch.value;
    gameIsOver.value = newGame.gameIsOver ?? false;
    phase.value = newGame.phase ?? GamePhase.MAIN;
  }
  /**
   * Everything about the game around the position, which keeps tracking the live game even for a
   * spectator paused in the past: the full log (gameHistoryStore slices it to the viewed index), the
   * states available to navigate to, who else is watching, and whether the game is still running.
   */
  function updateGameMetadata(newGame) {
    log.value = cloneDeep(newGame.log) ?? log.value;
    spectatingUsers.value = newGame.spectatingUsers ?? spectatingUsers.value;
    rematchAnswers.forEach((answer, pNum) => {
      answer.value = newGame[`p${pNum}Rematch`] ?? null;
    });
    rematchGameId.value = newGame.rematchGame ?? null;
    status.value = newGame.status ?? GameStatus.ARCHIVED;
    gameHistoryStore.gameStates = newGame.gameStates ?? [];
    // Only the spectator payloads of finished games carry matchGames, so hold onto
    // the last list rather than clearing it on every live move event
    gameHistoryStore.matchGames = newGame.matchGames ?? gameHistoryStore.matchGames;
  }
  // Board first, so the fields that read myPNum (and therefore status) still see the previous status
  function updateGame(newGame) {
    updateBoard(newGame);
    updateGameMetadata(newGame);
  }
  function playerJoined(newPlayer) {
    players.value.push(cloneDeep(newPlayer));
    players.value.sort((player, opponent) => player.pNum - opponent.pNum);
  }
  function removeSpectator(username) {
    spectatingUsers.value = spectatingUsers.value.filter((spectator) => spectator !== username);
  }
  function resetState() {
    id.value = null;
    chat.value = [];
    deck.value = [];
    log.value = [];
    name.value = null;
    p0Ready.value = false;
    p1Ready.value = false;
    p2Ready.value = false;
    gameRuleSet.value = null;
    setEveryRematch(null);
    rematchGameId.value = null;
    phase.value = null;
    passes.value = 0;
    players.value = [];
    spectatingUsers.value = [];
    scrap.value = [];
    turn.value = 0;
    activePlayerPNum.value = null;
    twos.value = [];
    oneOff.value = null;
    oneOffTarget.value = null;
    oneOffTargetPNum.value = null;
    fourRevealedCards.value = [];
    isRanked.value = false;
    lastEventPlayerChoosing.value = false;
    lastEventChange.value = null;
    lastEventOneOffRank.value = null;
    topdeckedCard.value = null;
    topdeckedCardZone.value = null;
    lastEventPlayedBy.value = null;
    lastEventThreeTarget.value = null;
    gameIsOver.value = false;
    winnerPNum.value = null;
    conceded.value = false;
    currentMatch.value = null;
    iWantToContinueSpectating.value = false;
    status.value = GameStatus.ARCHIVED;
    gameHistoryStore.matchGames = [];
    gameHistoryStore.isPlaying = false;
  }
  function updateReady(pNumArg) {
    const seatReady = readiness[pNumArg];
    if (seatReady) {
      seatReady.value = !seatReady.value;
    }
  }
  // Empties seat pNum: its player leaves players, and its readiness clears
  function playerLeft(pNum) {
    if (readiness[pNum]) {
      readiness[pNum].value = false;
    }
    players.value = players.value.filter((seatedPlayer) => seatedPlayer.pNum !== pNum);
  }
  async function setGameOver({ gameOver, conceded: c, winner, currentMatch: cm }) {
    await sleep(1000);
    gameIsOver.value = gameOver;
    conceded.value = c;
    winnerPNum.value = winner;
    currentMatch.value = cm;
  }
  function setRematch({ pNum: p, rematch }) {
    if (rematchAnswers[p]) {
      rematchAnswers[p].value = rematch;
    }
  }
  async function processScuttle({ game, playedCard, targetCard, playedBy }) {
    if (!player.value) {
      updateGame(game);
      return;
    }
    const scuttlingPlayer = playerAt(playedBy);
    // The victim is whoever holds the target card, which a scuttle at three seats can take from either opponent
    const scuttledPlayer = players.value.find(({ points }) => points?.some((card) => card.id === targetCard.id));
    if (!scuttlingPlayer || !scuttledPlayer) {
      updateGame(game);
      return;
    }
    const playedCardIndex = scuttlingPlayer.hand.findIndex((card) => card.id === playedCard.id);
    const targetCardIndex = scuttledPlayer.points.findIndex((card) => card.id === targetCard.id);

    if (playedCardIndex !== -1) {
      scuttlingPlayer.hand.splice(playedCardIndex, 1);
    }

    const targetCardOnField = scuttledPlayer.points[targetCardIndex];
    targetCardOnField.scuttledBy = playedCard;
    await sleep(1000);
    updateGame(game);
  }
  /**
   * Finds which list a card currently sits in, so the row it leaves from can animate toward
   * the deck while every other row keeps its usual direction.
   */
  function findFieldZone(cardId) {
    // Every opponent's rows share the opponent zone names; a seat-based board scopes them to its seat
    const sides = [ [ 'player', player.value ], ...opponents.value.map((opponent) => [ 'opponent', opponent ]) ];
    for (const [ side, fieldPlayer ] of sides) {
      if (!fieldPlayer) {
        continue;
      }
      if (fieldPlayer.faceCards?.some(({ id }) => id === cardId)) {
        return `${side}FaceCards`;
      }
      if (fieldPlayer.points?.some(({ id }) => id === cardId)) {
        return `${side}Points`;
      }
      // A stealer (jack or joker) in a stack, on a point card or a Royal
      const stacks = [ ...(fieldPlayer.points ?? []), ...(fieldPlayer.faceCards ?? []) ];
      if (stacks.some(({ attachments }) => attachments?.some(({ id }) => id === cardId))) {
        return `${side}Jacks`;
      }
    }
    return null;
  }

  /**
   * Removes a card from any player's points or face cards, including stealers (jacks and jokers)
   * attached to either. Lets a card play its exit before the server state is applied.
   */
  function removeCardFromField(cardId) {
    players.value.forEach((fieldPlayer) => {
      if (!fieldPlayer) {
        return;
      }
      const faceCardIndex = fieldPlayer.faceCards?.findIndex(({ id }) => id === cardId) ?? -1;
      if (faceCardIndex > -1) {
        fieldPlayer.faceCards.splice(faceCardIndex, 1);
        return;
      }

      const pointIndex = fieldPlayer.points?.findIndex(({ id }) => id === cardId) ?? -1;
      if (pointIndex > -1) {
        fieldPlayer.points.splice(pointIndex, 1);
        return;
      }

      [ ...(fieldPlayer.points ?? []), ...(fieldPlayer.faceCards ?? []) ].forEach((base) => {
        const stealerIndex = base.attachments?.findIndex(({ id }) => id === cardId) ?? -1;
        if (stealerIndex > -1) {
          base.attachments.splice(stealerIndex, 1);
        }
      });
    });
  }

  /**
   * Animates a nine putting its target on top of the deck, in three stages.
   *
   * The exit and the knock-on move could share a render -- a topdecked jack leaves through
   * the jacks list while its point card goes home through the points list, and those are
   * separate TransitionGroups, so the directions do not compete. They are kept apart on
   * purpose: giving the card its own beat to reach the deck before the point card comes
   * home reads better than both moving at once.
   */
  async function processNines(targetCard, game) {
    if (!targetCard || !player.value) {
      updateGame(game);
      return;
    }

    // Drop out of the countering phase up front, the way processThrees and processFives do.
    // The authoritative state does not land until stage 3, so without this the "waiting for
    // opponent to counter" scrim covers the whole animation.
    phase.value = GamePhase.MAIN;

    // Stage 1: the target flips face down where it sits. Matches CARD_FLIP's --duration-slow
    // so the flip finishes before the card starts moving.
    topdeckedCardZone.value = findFieldZone(targetCard.id);
    topdeckedCard.value = targetCard;
    await sleep(1000);

    // Stage 2: the card leaves for the deck on its own, and the deck grows to match
    removeCardFromField(targetCard.id);
    deck.value.unshift({ isHidden: true });
    await sleep(1000);

    // Stage 3: the server state lands, bringing a topdecked jack's point card home
    topdeckedCard.value = null;
    topdeckedCardZone.value = null;
    updateGame(game);
  }

  async function processThrees(chosenCard, game) {
    phase.value = GamePhase.MAIN;
    const three = game.resolved;
    // Add three to scrap
    scrap.value.push(three);
    await sleep(1000);

    // Put selected card on top of scrap
    lastEventThreeTarget.value = chosenCard;
    await sleep(1200);
    // Finish update (moving card from scrap to hand)
    updateGame(game);
  }
  let nextHandKey = 0;
  /**
   * Carries the identity of each slot in a hand across an update, so a card keeps the same DOM
   * node -- and so its transitions play on it -- for as long as it stays in the hand.
   *
   * Keying on the cards themselves cannot do this. A face-down card is an anonymous placeholder
   * with no id to key on, and a card gains one at the moment it is revealed, so its key would
   * change exactly when it should be flipping in place. Keying on position instead breaks the
   * other way: the hand closes up when a card leaves, and every card after it would shift onto
   * its neighbour's node.
   *
   * So the slots are carried instead. A card that was already in the hand keeps the slot it held,
   * which covers the cards that stay put while others leave. Everything else -- a card that has
   * just been revealed, or just been drawn -- takes a slot that held a face-down card, which is
   * what lets a revealed card keep the node its placeholder occupied, and a hand turned face down
   * again keeps its slots too. Slots left over belonged to
   * cards that are now gone, and releasing them is what animates those cards out of the hand.
   */
  function assignHandKeys(previousHand, nextHand, turnedFaceDown = false) {
    const taken = new Set();
    const keptKeys = nextHand.map((card) => {
      const previous =
        card.id === undefined ? null : previousHand.find(({ id }) => id !== undefined && id === card.id);
      if (previous?.handKey !== undefined) {
        taken.add(previous.handKey);
        return previous.handKey;
      }
      return null;
    });
    // Read the free keys out before assigning any, since a hand can be rebuilt from its own cards
    const vacated = previousHand.filter(({ handKey }) => handKey !== undefined && !taken.has(handKey));
    // When the hand stops being shown (e.g. a fixture removes the glasses), its face-down cards reuse
    // the face-up slots. Matching counts alone would also catch a revealed card leaving as one is drawn
    const unkeyed = nextHand.filter((card, index) => keptKeys[index] === null);
    const turnedOver = turnedFaceDown
      && unkeyed.length === vacated.length
      && unkeyed.every(({ isHidden }) => isHidden);
    const freeKeys = vacated
      .filter(({ isHidden }) => turnedOver || isHidden)
      .map(({ handKey }) => handKey);
    nextHand.forEach((card, index) => {
      card.handKey = keptKeys[index] ?? freeKeys.shift() ?? `hand_${nextHandKey++}`;
    });
    return nextHand;
  }
  /**
   * Swaps an opponent's discarded cards into their hand so they can animate out of it. A revealed
   * card is already face up in the hand, so it is left where it sits and animates out from there;
   * any other discard takes the place of one of the anonymous hidden cards, which only ever come
   * off the end of the hand.
   */
  function showOpponentDiscards(pNum, discardedCards) {
    // Legacy rows of a four can lack its target, which at two players is always the sole opponent
    const soleOpponent = opponents.value.length === 1 ? opponents.value[0] : null;
    const discardingPlayer = (pNum ?? null) === null ? soleOpponent : playerAt(pNum);
    if (!discardingPlayer?.hand) {
      return;
    }
    const hand = [ ...discardingPlayer.hand ];
    const hiddenDiscards = [];
    discardedCards.forEach((discardedCard) => {
      if (hand.some(({ id }) => id === discardedCard.id)) {
        return;
      }
      const hiddenIndex = hand.map(({ isHidden }) => isHidden).lastIndexOf(true);
      if (hiddenIndex > -1) {
        hand.splice(hiddenIndex, 1);
      }
      hiddenDiscards.push(discardedCard);
    });
    discardingPlayer.hand = assignHandKeys(discardingPlayer.hand, [ ...hand, ...hiddenDiscards ]);
  }
  async function processFours(discardedCards, game) {
    // The four's victim, read before the resolved state lands: the server clears it once the four resolves
    const victimPNum = oneOffTargetPNum.value;
    phase.value = GamePhase.MAIN;
    // A four against an empty hand discards nothing, and create-socket-events sends null
    // rather than an empty array, so this has to guard the way processFives does
    if (discardedCards?.length && !showOpponentHand.value) {
      showOpponentDiscards(victimPNum, discardedCards);
      await sleep(1000);
    }
    updateGame(game);
  }
  // fivePlayerPNum is the five's caster, who discards from their own hand
  async function processFives(discardedCards, game, fivePlayerPNum) {
    phase.value = GamePhase.MAIN;
    if (discardedCards?.length && !showOpponentHand.value) {
      await sleep(1000);
      showOpponentDiscards(fivePlayerPNum, discardedCards);
      await sleep(1000);
    }
    updateGame(game);
  }
  async function processSevens(game) {
    showingSevenReveal.value = true;
    firstCardRevealed.value = false;
    secondCardRevealed.value = false;
    updateGame(game);
    await nextTick(); // card 1 entry animation
    firstCardRevealed.value = true; // card 1 flips
    await sleep(500); // card 2 starts while card 1 still flipping (0.3s overlap at --duration-slow 0.8s)
    secondCardRevealed.value = true; // card 2 flips + rotates back
    await sleep(800); // wait for card 2's sevenWrapperRotateOut (--duration-slow 0.8s) to finish
    showingSevenReveal.value = false;
  }
  function handleGameResponse(jwres, resolve, reject, returnFullResponse = false) {
    switch (jwres.statusCode) {
      case 200:
        return resolve(jwres);
      case 401:
        authStore.mustReauthenticate = true;
        return reject(returnFullResponse ? jwres : jwres.body.message);
      default:
        return reject(returnFullResponse ? jwres : jwres.body.message);
    }
  }
  function transformGameUrl(slug) {
    switch (slug) {
      case 'draw':
      case 'points':
      case 'faceCard':
      case 'scuttle':
      case 'untargetedOneOff':
      case 'targetedOneOff':
      case 'jack':
      case 'joker':
      case 'counter':
      case 'declineCounter':
      case 'resolve':
      case 'resolveThree':
      case 'resolveFour':
      case 'resolveFive':
      case 'revealFour':
      case 'discardFour':
      case 'discardToHandLimit':
      case 'seven/points':
      case 'seven/scuttle':
      case 'seven/faceCard':
      case 'seven/jack':
      case 'seven/joker':
      case 'seven/untargetedOneOff':
      case 'seven/targetedOneOff':
      case 'pass':
      case 'concede':
      case 'stalemate':
      case 'stalemate-accept':
      case 'stalemate-reject':
        return `/api/game/${id.value}/move`;
      case 'rematch':
        return `/api/game/${id.value}/rematch`;
      case 'move/ai':
        return `/api/game/${id.value}/move/ai`;
      default:
        return `/api/game/${slug}`;
    }
  }
  function makeSocketRequest(slug, data, method = 'POST', returnFullResponse = false) {
    const url = transformGameUrl(slug);
    return new Promise((resolve, reject) => {
      io.socket.request(
        {
          method,
          url,
          data,
        },
        (_res, jwres) => {
          return handleGameResponse(jwres, resolve, reject, returnFullResponse);
        },
      );
    });
  }
  async function requestSubscribe(gameId) {
    return new Promise((resolve, reject) => {
      io.socket.post(`/api/game/${gameId}/join`, (res, jwres) => {
        if (jwres.statusCode === 200) {
          resetState();
          updateGame(res.game);
          return resolve(res);
        }
        const message = res.message ?? 'error subscribing';
        return reject(new Error(message));
      });
    });
  }
  function requestGameState(gameId, gameStateIndex = -1, route = null, resetStateBeforeUpdate = false) {
    return new Promise((resolve, reject) => {
      io.socket.get(`/api/game/${gameId}?gameStateIndex=${gameStateIndex}`, (res, jwres) => {
        switch (jwres.statusCode) {
          case 200:
            if (resetStateBeforeUpdate) {
              resetState();
              updateGame(res.game);
            }
            return handleInGameEvents(res, route).then(() => {
              return resolve(res);
            });
          case 401:
            authStore.mustReauthenticate = true;
            // Resolve without a game state; ReauthenticateDialog handles recovery
            return resolve(null);
          default:
            return reject(jwres.body.message);
        }
      });
    });
  }
  async function requestSpectate(gameId, gameStateIndex = 0, route = null) {
    const slug = `${gameId}/spectate?gameStateIndex=${gameStateIndex}`;
    pendingSpectateLoads++;
    try {
      resetState();
      const res = await makeSocketRequest(slug, {}, 'POST', true);
      updateGame(res.body.game);
      // Follow a live game only when entering at its latest state, matching the index the server
      // defaults to. A link to an earlier move, a finished game, or a reconnect while paused all
      // land paused where they asked to be. The route hasn't committed yet during the spectate
      // guard, so this reads the requested index rather than gameHistoryStore's view of the url
      const isValidGameStateIndex = Number.isInteger(gameStateIndex) && gameStateIndex >= -1;
      const entersAtLiveEdge = !isValidGameStateIndex || gameStateIndex === -1;
      gameHistoryStore.isPlaying = status.value === GameStatus.STARTED && entersAtLiveEdge;
      // The event handler can update the board again before the route commits.
      return await handleInGameEvents(res.body, route);
    } catch (err) {
      if (authStore.mustReauthenticate) {
        id.value = gameId;
        return;
      }
      // Failed to join as spectator becuase currently playing
      if (err?.statusCode === 409) {
        throw err;
      }
      const message = err?.message ?? err?.body?.message ?? err ?? `Unable to spectate game ${gameId}`;
      throw new Error(message);
    } finally {
      pendingSpectateLoads--;
    }
  }
  async function requestSpectateLeave() {
    return new Promise((resolve, reject) => {
      io.socket.delete(`/api/game/${id.value}/spectate`, (_res, jwres) => {
        if (jwres.statusCode === 200) {
          resetState();
          return resolve();
        }
        return reject(new Error('Error leaving game as spectator'));
      });
    });
  }
  async function requestLeaveLobby() {
    return new Promise((resolve, reject) => {
      io.socket.post(`/api/game/${id.value}/leave`, (res, jwres) => {
        if (jwres.statusCode === 200) {
          resetState();
          return resolve();
        }
        return reject(new Error('Error leaving lobby'));
      });
    });
  }
  async function requestReady() {
    return new Promise((resolve, reject) => {
      io.socket.post(`/api/game/${id.value}/ready`, (res, jwres) => {
        if (jwres.statusCode === 200) {
          return resolve();
        }
        if (jwres.statusCode === 409) {
          return reject({ message: res.message, gameId: id.value, code: res.code });
        }
        return reject(new Error(res.message ?? 'Error readying for game'));
      });
    });
  }
  async function requestSetIsRanked({ isRanked: isRankedArg }) {
    return new Promise((resolve, reject) => {
      io.socket.patch(
        `/api/game/${id.value}/is-ranked`,
        {
          isRanked: isRankedArg,
        },
        (res, jwres) => {
          if (jwres.statusCode === 200) {
            return resolve(res);
          }
          const modeName = isRankedArg ? 'ranked' : 'casual';
          return reject(new Error(`Unable to change game to ${modeName}`));
        },
      );
    });
  }

  async function requestMakeAiMove() {
    await makeSocketRequest('move/ai', {});
  }

  async function requestDrawCard() {
    const moveType = MoveType.DRAW;
    await makeSocketRequest('draw', { moveType });
  }
  async function requestPlayPoints(cardIdArg) {
    const moveType = MoveType.POINTS;
    await makeSocketRequest('points', { moveType, cardId: cardIdArg });
  }
  async function requestPlayFaceCard(cardIdArg) {
    const moveType = MoveType.FACE_CARD;
    await makeSocketRequest('faceCard', { moveType, cardId: cardIdArg });
  }
  async function requestScuttle(cardData) {
    const moveType = MoveType.SCUTTLE;
    const { cardId, targetId } = cardData;
    await makeSocketRequest('scuttle', { moveType, cardId, targetId });
  }
  // targetPNum names a four's victim, and is left out for every other untargeted one-off
  async function requestPlayOneOff(cardIdArg, targetPNum) {
    const moveType = MoveType.ONE_OFF;
    await makeSocketRequest('untargetedOneOff', {
      moveType,
      cardId: cardIdArg,
      ...(targetPNum !== undefined && { targetPNum }),
    });
    return Promise.resolve();
  }
  async function requestPlayTargetedOneOff({ cardId, targetId }) {
    const moveType = MoveType.ONE_OFF;
    await makeSocketRequest('targetedOneOff', { moveType, cardId, targetId });
  }
  async function requestPlayJack({ cardId, targetId }) {
    const moveType = MoveType.JACK;
    await makeSocketRequest('jack', { moveType, cardId, targetId });
  }
  async function requestPlayJoker({ cardId, targetId }) {
    await makeSocketRequest('joker', { moveType: MoveType.JOKER, cardId, targetId });
  }
  // Legacy: only reachable from the four-discard dialog, which only appears when replaying a
  // pre-3.0.0 game. The server no longer accepts the move and answers 400.
  async function requestDiscard({ cardId1, cardId2 }) {
    const moveType = MoveType.RESOLVE_FOUR;
    const reqData = cardId2 ? { moveType, cardId1, cardId2 } : { moveType, cardId1 };
    await makeSocketRequest('resolveFour', reqData);
  }
  async function requestRevealFour(cardIds) {
    await makeSocketRequest('revealFour', {
      moveType: MoveType.REVEAL_FOUR,
      fourRevealedCards: cardIds,
    });
  }
  async function requestDiscardFour(cardIds) {
    await makeSocketRequest('discardFour', {
      moveType: MoveType.DISCARD_FOUR,
      discardedCards: cardIds,
    });
  }
  async function requestDiscardToHandLimit(cardIds) {
    await makeSocketRequest('discardToHandLimit', {
      moveType: MoveType.DISCARD_TO_HAND_LIMIT,
      discardedCards: cardIds,
    });
  }
  async function requestResolve() {
    const moveType = MoveType.RESOLVE;
    await makeSocketRequest('resolve', { moveType });
  }
  async function requestResolveThree(cardIdArg) {
    const moveType = MoveType.RESOLVE_THREE;
    await makeSocketRequest('resolveThree', { moveType, cardId: cardIdArg });
  }
  async function requestResolveFive(cardIdArg) {
    const moveType = MoveType.RESOLVE_FIVE;
    await makeSocketRequest('resolveFive', { moveType, cardId: cardIdArg });
  }
  async function requestCounter(twoId) {
    const moveType = MoveType.COUNTER;
    await makeSocketRequest('counter', { moveType, cardId: twoId });
  }
  // Passes the chance to counter to the next in line. Only someone before the last in line may decline
  async function requestDeclineCounter() {
    const moveType = MoveType.DECLINE_COUNTER;
    await makeSocketRequest('declineCounter', { moveType });
  }
  async function requestPlayPointsSeven({ cardId, index }) {
    await makeSocketRequest('seven/points', { moveType: MoveType.SEVEN_POINTS, cardId, index });
  }
  async function requestScuttleSeven({ cardId, index, targetId }) {
    await makeSocketRequest('seven/scuttle', { moveType: MoveType.SEVEN_SCUTTLE, cardId, index, targetId });
  }
  async function requestPlayJackSeven({ cardId, index, targetId }) {
    await makeSocketRequest('seven/jack', { moveType: MoveType.SEVEN_JACK, cardId, index, targetId });
  }
  async function requestPlayJokerSeven({ cardId, index, targetId }) {
    await makeSocketRequest('seven/joker', { moveType: MoveType.SEVEN_JOKER, cardId, index, targetId });
  }
  async function requestResolveSevenDoubleJacks({ cardId, index }) {
    await makeSocketRequest('seven/jack', { moveType: MoveType.SEVEN_DISCARD, cardId, index });
  }
  async function requestPlayFaceCardSeven({ index, cardId }) {
    await makeSocketRequest('seven/faceCard', { moveType: MoveType.SEVEN_FACE_CARD, cardId, index });
  }
  async function requestPlayOneOffSeven({ cardId, index, targetPNum }) {
    await makeSocketRequest('seven/untargetedOneOff', {
      moveType: MoveType.SEVEN_ONE_OFF,
      cardId,
      index,
      ...(targetPNum !== undefined && { targetPNum }),
    });
  }
  async function requestPlayTargetedOneOffSeven({ cardId, index, targetId }) {
    await makeSocketRequest('seven/targetedOneOff', {
      moveType: MoveType.SEVEN_ONE_OFF,
      cardId,
      targetId,
      index,
    });
  }
  async function requestPass() {
    const moveType = MoveType.PASS;
    await makeSocketRequest('pass', { moveType });
  }
  async function requestConcede() {
    await makeSocketRequest('concede', { moveType: MoveType.CONCEDE });
  }
  async function requestStalemate() {
    await makeSocketRequest('stalemate', { moveType: MoveType.STALEMATE_REQUEST });
  }
  async function acceptStalemate() {
    await makeSocketRequest('stalemate-accept', { moveType: MoveType.STALEMATE_ACCEPT });
  }
  async function rejectStalemate() {
    await makeSocketRequest('stalemate-reject', { moveType: MoveType.STALEMATE_REJECT });
  }
  async function requestRematch({ gameId: gameIdArg, rematch = true }) {
    await makeSocketRequest('rematch', { gameId: gameIdArg, rematch });
  }

  function addSpectator(username) {
    if (!username) {
      return;
    }
    if (!spectatingUsers.value.includes(username)) {
      spectatingUsers.value.push(username);
    }
  }

  return {
    // State
    id,
    chat,
    deck,
    log,
    name,
    p0Ready,
    p1Ready,
    p2Ready,
    p0Rematch,
    p1Rematch,
    p2Rematch,
    rematchGameId,
    phase,
    passes,
    players,
    spectatingUsers,
    scrap,
    turn,
    twos,
    topCard,
    secondCard,
    oneOff,
    oneOffTarget,
    oneOffTargetPNum,
    fourRevealedCards,
    isRanked,
    lastEventPlayerChoosing,
    lastEventThreeTarget,
    lastEventChange,
    lastEventOneOffRank,
    topdeckedCard,
    topdeckedCardZone,
    lastEventPlayedBy,
    gameIsOver,
    winnerPNum,
    conceded,
    currentMatch,
    iWantToContinueSpectating,
    status,
    // Getters
    isVsAi,
    ruleSet,
    handLimit,
    pointsToWin,
    myPNum,
    player,
    playerPointTotal,
    playerQueenCount,
    playerUsername,
    seatCount,
    isValidSeat,
    playerAt,
    pointTotalOf,
    queenCountOf,
    pointsToWinFor,
    opponents,
    isReady,
    allPlayersReady,
    rematchOf,
    everyoneWantsRematch,
    playerWins,
    resolvingSeven,
    showingSevenReveal,
    firstCardRevealed,
    secondCardRevealed,
    whoseTurn,
    isPlayersTurn,
    activePlayer,
    turnPlayer,
    oneOffTargetPlayer,
    stackTopPNum,
    hasStealTargets,
    mustDiscardFromSeven,
    hasGlassesEight,
    iWantRematch,
    otherPlayerDeclinedRematch,
    someoneDeclinedRematch,
    waitingForOpponentToCounter,
    myTurnToCounter,
    lastInLineToCounter,
    waitingForOpponentToPickFromScrap,
    pickingFromScrap,
    showResolveFour,
    waitingForOpponentToDiscard,
    revealingForFour,
    waitingForOpponentToRevealForFour,
    choosingFourDiscards,
    waitingForOpponentToChooseFourDiscards,
    showResolveFive,
    showDiscardToHandLimit,
    playingFromDeck,
    waitingForOpponentToPlayFromDeck,
    waitingForOpponentToStalemate,
    consideringOpponentStalemateRequest,
    showOpponentHand,
    // Actions
    updateGame,
    updateBoard,
    updateGameMetadata,
    playerJoined,
    removeSpectator,
    resetState,
    updateReady,
    playerLeft,
    setGameOver,
    setRematch,
    setEveryRematch,
    processScuttle,
    processNines,
    processThrees,
    processFours,
    processFives,
    processSevens,
    handleGameResponse,
    transformGameUrl,
    makeSocketRequest,
    requestSubscribe,
    requestGameState,
    requestSpectate,
    requestSpectateLeave,
    requestLeaveLobby,
    requestReady,
    requestSetIsRanked,
    requestMakeAiMove,
    requestDrawCard,
    requestPlayPoints,
    requestPlayFaceCard,
    requestScuttle,
    requestPlayOneOff,
    requestPlayTargetedOneOff,
    requestPlayJack,
    requestPlayJoker,
    requestDiscard,
    requestRevealFour,
    requestDiscardFour,
    requestDiscardToHandLimit,
    requestResolve,
    requestResolveThree,
    requestResolveFive,
    requestCounter,
    requestDeclineCounter,
    requestPlayPointsSeven,
    requestScuttleSeven,
    requestPlayJackSeven,
    requestPlayJokerSeven,
    requestResolveSevenDoubleJacks,
    requestPlayFaceCardSeven,
    requestPlayOneOffSeven,
    requestPlayTargetedOneOffSeven,
    requestPass,
    requestConcede,
    requestStalemate,
    acceptStalemate,
    rejectStalemate,
    requestRematch,
    addSpectator,
  };
});
// End game store
