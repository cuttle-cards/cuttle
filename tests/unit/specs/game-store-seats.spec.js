import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import STANDARD_RULES from '../../../utils/variants/standard.json';
import CUTTHROAT_RULES from '../../../utils/variants/cutthroat.json';
import GamePhase from '../../../utils/GamePhase.json';
import GameStatus from '../../../utils/GameStatus.json';

const auth = vi.hoisted(() => ({ username: 'p0' }));
vi.mock('@/stores/auth', () => ({ useAuthStore: () => auth }));
const gameHistory = vi.hoisted(() => ({ isSpectating: false, gameStates: [] }));
vi.mock('@/stores/gameHistory', () => ({ useGameHistoryStore: () => gameHistory }));
const route = vi.hoisted(() => ({ query: {} }));
vi.mock('vue-router', () => ({ useRoute: () => route }));
const socket = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), request: vi.fn() }));
vi.mock('@/plugins/sails.js', () => ({ io: { socket } }));
vi.mock('@/plugins/sockets/inGameEvents', () => ({ handleInGameEvents: vi.fn() }));
vi.mock('@/router', () => ({ default: {}, ROUTE_NAME_VS_AI: 'vsAI' }));

const { useGameStore } = await import('@/stores/game');

const card = (id, rank, suit) => ({ id, rank, suit });
const hidden = () => ({ isHidden: true });

// A game as the server sends it: each seat's player carries its pNum, and the rule set comes whole
const threePlayerGame = (overrides = {}) => ({
  turn: 0,
  ruleSet: CUTTHROAT_RULES,
  deck: [ card(90, 2, 1) ],
  players: [ 0, 1, 2 ].map((pNum) => ({
    pNum,
    username: `p${pNum}`,
    hand: [],
    points: [],
    faceCards: [],
  })),
  ...overrides,
});

const twoPlayerGame = () => ({
  turn: 0,
  ruleSet: STANDARD_RULES,
  deck: [ card(90, 2, 1) ],
  players: [ 0, 1 ].map((pNum) => ({ pNum, username: `p${pNum}`, hand: [], points: [], faceCards: [] })),
});

describe('Game store seats', () => {
  let store;

  beforeEach(() => {
    auth.username = 'p0';
    gameHistory.isSpectating = false;
    route.query = {};
    setActivePinia(createPinia());
    store = useGameStore();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('Opponents', () => {
    it('Lists every other seat clockwise from you, so the next to act comes first', () => {
      const expected = { p0: [ 1, 2 ], p1: [ 2, 0 ], p2: [ 0, 1 ] };
      Object.entries(expected).forEach(([ username, pNums ]) => {
        auth.username = username;
        store.updateGame(threePlayerGame());
        expect(store.opponents.map(({ pNum }) => pNum)).toEqual(pNums);
      });
    });

    it('Has one opponent in a two-player game', () => {
      store.updateGame(twoPlayerGame());
      expect(store.opponents).toHaveLength(1);
      expect(store.opponents[0].pNum).toBe(1);
    });

    it('Finds your seat by pNum in a lobby with an empty seat', () => {
      // p1 has left, so the players list has a gap and p2 sits at index 1
      auth.username = 'p2';
      store.updateGame({
        ruleSet: CUTTHROAT_RULES,
        players: [ { pNum: 0, username: 'p0' }, { pNum: 2, username: 'p2' } ],
      });
      expect(store.myPNum).toBe(2);
      expect(store.opponents.map(({ pNum }) => pNum)).toEqual([ 0 ]);
    });
  });

  describe('Reading seats by pNum, never by position', () => {
    // p1's seat is empty, so p2 is listed second
    const gappedGame = (players) => ({
      turn: 2,
      ruleSet: CUTTHROAT_RULES,
      deck: [ card(90, 2, 1) ],
      players,
    });
    const p0 = () => ({ pNum: 0, username: 'p0', hand: [ hidden(), hidden() ], points: [], faceCards: [] });
    const p2 = () => ({ pNum: 2, username: 'p2', hand: [ hidden(), hidden(), hidden() ], points: [], faceCards: [] });

    it('Finds yourself and whose turn it is when a seat is missing', () => {
      auth.username = 'p2';
      store.updateGame(gappedGame([ p0(), p2() ]));
      expect(store.myPNum).toBe(2);
      expect(store.player.username).toBe('p2');
      expect(store.whoseTurn).toBe(2);
      expect(store.isPlayersTurn).toBe(true);
    });

    it('Carries each seat\'s hand slots to the same seat when the players are listed in another order', () => {
      store.updateGame(gappedGame([ p0(), p2() ]));
      const keysOf = (pNum) => store.playerAt(pNum).hand.map(({ handKey }) => handKey);
      const before = { 0: keysOf(0), 2: keysOf(2) };

      store.updateGame(gappedGame([ p2(), p0() ]));
      expect(keysOf(0)).toEqual(before[0]);
      expect(keysOf(2)).toEqual(before[2]);
    });
  });

  describe('Turns', () => {
    it('Gives the turn to exactly one seat each turn, in order', () => {
      [ 0, 1, 2, 3, 4, 5 ].forEach((turn) => {
        const seatsOnTurn = [ 0, 1, 2 ].filter((pNum) => {
          auth.username = `p${pNum}`;
          store.updateGame(threePlayerGame({ turn }));
          return store.isPlayersTurn;
        });
        expect(seatsOnTurn).toEqual([ turn % 3 ]);
        expect(store.whoseTurn).toBe(turn % 3);
      });
    });
  });

  describe('The players a move involves', () => {
    // p0 cast a four at p2, p1 countered, and now p2 may counter
    const counteredFour = () => threePlayerGame({
      turn: 0,
      activePlayerPNum: 2,
      oneOff: card(40, 4, 0),
      oneOffTargetPNum: 2,
      twos: [ { ...card(20, 2, 1), owner: 1 } ],
    });

    it('Tells apart whoever acts next, the caster, the target and the stack\'s top player', () => {
      store.updateGame(counteredFour());
      expect(store.activePlayer.pNum).toBe(2);
      expect(store.turnPlayer.pNum).toBe(0);
      expect(store.oneOffTargetPlayer.pNum).toBe(2);
      expect(store.stackTopPNum).toBe(1);
    });

    it('Keeps each card\'s owner', () => {
      store.updateGame(counteredFour());
      expect(store.twos[0].owner).toBe(1);
    });

    it('Takes the caster as the stack\'s top player until someone counters', () => {
      store.updateGame({ ...counteredFour(), twos: [] });
      expect(store.stackTopPNum).toBe(0);
    });

    it('Finds jack targets on any other board without a Queen, but never your own', () => {
      const game = threePlayerGame();
      game.players[0].points = [ card(10, 10, 0) ];
      game.players[1].points = [ card(11, 9, 0) ];
      game.players[1].faceCards = [ card(12, 12, 0) ];
      store.updateGame(game);
      // p1's points are behind a Queen and p2 has none, so p0's own points don't count
      expect(store.hasStealTargets(0)).toBe(false);
      expect(store.hasStealTargets(2)).toBe(true);

      game.players[2].points = [ card(13, 5, 0) ];
      store.updateGame(game);
      expect(store.hasStealTargets(0)).toBe(true);
    });

    it('Finds joker targets: another board\'s Royal or top stealer, under the graded Queen rule', () => {
      const joker = card('XR', 14, 4);
      const game = threePlayerGame();
      // An unstolen point card is no Royal, and your own King doesn't count
      game.players[0].faceCards = [ card('KH', 13, 2) ];
      game.players[1].points = [ card('TH', 10, 2) ];
      store.updateGame(game);
      expect(store.hasStealTargets(0, joker)).toBe(false);

      // p1 jacked p2's Ten: the jack is on top of a stack, so it can be jokered
      game.players[1].points = [ { ...card('TH', 10, 2), attachments: [ card('JC', 11, 0) ] } ];
      store.updateGame(game);
      expect(store.hasStealTargets(0, joker)).toBe(true);

      // A lone Queen leaves only herself open, and two leave nothing
      game.players[1].faceCards = [ card('QS', 12, 3) ];
      store.updateGame(game);
      expect(store.hasStealTargets(0, joker)).toBe(true);
      game.players[1].faceCards.push(card('QD', 12, 1));
      store.updateGame(game);
      expect(store.hasStealTargets(0, joker)).toBe(false);
    });

    it('Has the Seven\'s player discard only when neither revealed card is a stealer that can be played', () => {
      const game = threePlayerGame({ deck: [ card('JC', 11, 0), card('XB', 14, 5) ] });
      game.players[1].points = [ card('TH', 10, 2) ];
      store.updateGame(game);
      // The jack has p1's Ten to take, though the joker has no Royal
      expect(store.mustDiscardFromSeven(0)).toBe(false);

      game.players[1].faceCards = [ card('QS', 12, 3) ];
      store.updateGame(game);
      // The Queen protects the Ten from the jack, but the joker can steal her
      expect(store.mustDiscardFromSeven(0)).toBe(false);

      game.players[1].faceCards.push(card('QD', 12, 1));
      store.updateGame(game);
      expect(store.mustDiscardFromSeven(0)).toBe(true);

      game.deck = [ card('JC', 11, 0), card('KH', 13, 2) ];
      store.updateGame(game);
      // A King can always be played
      expect(store.mustDiscardFromSeven(0)).toBe(false);
    });
  });

  describe('A Four\'s reveal', () => {
    // p0 Foured p1, whose hand was big enough to reveal from. The server makes the victim active
    const revealing = (overrides = {}) => threePlayerGame({
      turn: 0,
      phase: GamePhase.RESOLVING_FOUR_REVEAL,
      activePlayerPNum: 1,
      oneOff: card(40, 4, 0),
      oneOffTargetPNum: 1,
      ...overrides,
    });

    it('Asks only the victim to reveal, and has the caster and the bystander wait', () => {
      const expected = {
        p0: { revealing: false, waiting: true },
        p1: { revealing: true, waiting: false },
        // The bystander's turn it isn't either, but the Four never touched their hand
        p2: { revealing: false, waiting: true },
      };
      Object.entries(expected).forEach(([ username, { revealing: isRevealing, waiting } ]) => {
        auth.username = username;
        setActivePinia(createPinia());
        store = useGameStore();
        store.updateGame(revealing());
        expect(store.revealingForFour, username).toBe(isRevealing);
        expect(store.waitingForOpponentToRevealForFour, username).toBe(waiting);
      });
    });

    it('Asks the one opponent at two players, as before', () => {
      auth.username = 'p1';
      store.updateGame({ ...twoPlayerGame(), phase: GamePhase.RESOLVING_FOUR_REVEAL, activePlayerPNum: 1 });
      expect(store.revealingForFour).toBe(true);
      expect(store.waitingForOpponentToRevealForFour).toBe(false);
    });

    it('Asks no one while no one may act', () => {
      store.updateGame(revealing({ activePlayerPNum: null }));
      expect(store.revealingForFour).toBe(false);
      expect(store.waitingForOpponentToRevealForFour).toBe(false);
    });
  });

  describe('Counter priority', () => {
    const two = (id, owner) => ({ ...card(id, 2, 0), owner });
    // A pending one-off cast by p0, with whoever may counter now and the Twos played so far
    const countering = (activePlayerPNum, twos = []) => threePlayerGame({
      turn: 0,
      activePlayerPNum,
      oneOff: card(90, 9, 0),
      twos,
    });

    it('Is last in line only when the next seat clockwise played the top of the stack', () => {
      // End of round: p0 casts, p1 is asked first, then p2, the last in line
      store.updateGame(countering(1));
      expect(store.lastInLineToCounter).toBe(false);
      store.updateGame(countering(2));
      expect(store.lastInLineToCounter).toBe(true);
    });

    it('Starts a new round after each counter, from the seat after the counter\'s player', () => {
      // Re-open: p2 counters, so p0 is asked first, then p1, the last in line
      store.updateGame(countering(0, [ two(20, 2) ]));
      expect(store.lastInLineToCounter).toBe(false);
      store.updateGame(countering(1, [ two(20, 2) ]));
      expect(store.lastInLineToCounter).toBe(true);
    });

    it('Always makes the one opponent the last in line at two players', () => {
      store.updateGame({ ...twoPlayerGame(), activePlayerPNum: 1, oneOff: card(90, 9, 0), twos: [] });
      expect(store.lastInLineToCounter).toBe(true);
      store.updateGame({ ...twoPlayerGame(), activePlayerPNum: 0, oneOff: card(90, 9, 0), twos: [ two(20, 1) ] });
      expect(store.lastInLineToCounter).toBe(true);
    });

    it('Is nobody\'s while no one may act', () => {
      store.updateGame(countering(null));
      expect(store.lastInLineToCounter).toBe(false);
    });

    it('Sends a decline as a move', async () => {
      store.updateGame({ ...countering(1), id: 7 });
      socket.request.mockImplementationOnce((_request, respond) => respond(null, { statusCode: 200, body: {} }));
      await store.requestDeclineCounter();
      expect(socket.request).toHaveBeenLastCalledWith(
        { method: 'POST', url: '/api/game/7/move', data: { moveType: 'declineCounter' } },
        expect.any(Function),
      );
    });
  });

  describe('Rule set', () => {
    it('Reads the goals and hand limit from the rule set the game carries', () => {
      store.updateGame(threePlayerGame());
      expect(store.handLimit).toBe(7);
      expect([ 0, 1, 2, 3 ].map((kings) => store.pointsToWin(kings))).toEqual([ 14, 9, 5, 0 ]);
    });

    it('Works out each seat\'s goal from its own Kings', () => {
      const game = threePlayerGame();
      game.players[2].faceCards = [ card(13, 13, 0) ];
      store.updateGame(game);
      expect(store.pointsToWinFor(0)).toBe(14);
      expect(store.pointsToWinFor(2)).toBe(9);
    });

    it('Falls back to the standard rules until a game arrives, and again once it is reset', () => {
      expect(store.handLimit).toBe(8);
      store.updateGame(threePlayerGame());
      store.resetState();
      expect(store.handLimit).toBe(8);
    });
  });

  describe('Payload fields', () => {
    it('Keeps the third seat\'s readiness and the one-off\'s target', () => {
      store.updateGame(threePlayerGame({ p2Ready: true, oneOffTargetPNum: 2 }));
      expect(store.p2Ready).toBe(true);
      expect(store.isReady(2)).toBe(true);
      expect(store.oneOffTargetPNum).toBe(2);
    });

    it('Keeps who privately knows each card in your hand', () => {
      const game = threePlayerGame();
      game.players[0].hand = [ { ...card(1, 5, 2), knownBy: [ 2 ] }, card(2, 7, 0) ];
      store.updateGame(game);
      const knownBy = Object.fromEntries(store.player.hand.map(({ id, knownBy }) => [ id, knownBy ]));
      expect(knownBy).toEqual({ 1: [ 2 ], 2: undefined });
    });
  });

  describe('Scuttling', () => {
    it('Animates the scuttled card out of the board it was on', async () => {
      const game = threePlayerGame({ turn: 1 });
      game.players[1].hand = [ card(10, 10, 3) ];
      game.players[0].points = [ card(9, 9, 2) ];
      game.players[2].points = [ card(19, 9, 3) ];
      store.updateGame(game);

      vi.useFakeTimers();
      const scuttling = store.processScuttle({
        game: threePlayerGame({ turn: 2 }),
        playedCard: card(10, 10, 3),
        targetCard: card(19, 9, 3),
        playedBy: 1,
      });

      // Mid-animation, p2's nine is marked and p0's is untouched
      expect(store.playerAt(2).points[0].scuttledBy.id).toBe(10);
      expect(store.playerAt(0).points[0].scuttledBy).toBeUndefined();
      expect(store.playerAt(1).hand).toHaveLength(0);
      await vi.advanceTimersByTimeAsync(1000);
      await scuttling;
    });
  });

  describe('Discards', () => {
    it('Animates a four\'s discards out of the victim\'s hand', async () => {
      const game = threePlayerGame({ oneOffTargetPNum: 2 });
      game.players[1].hand = [ hidden(), hidden() ];
      game.players[2].hand = [ hidden(), hidden(), hidden() ];
      store.updateGame(game);

      vi.useFakeTimers();
      const resolving = store.processFours([ card(1, 1, 0), card(2, 2, 0) ], threePlayerGame());

      expect(store.playerAt(2).hand.map(({ id }) => id)).toEqual([ undefined, 1, 2 ]);
      expect(store.playerAt(1).hand).toHaveLength(2);
      await vi.advanceTimersByTimeAsync(1000);
      await resolving;
    });
  });

  describe('Lobby', () => {
    const lobby = () => ({
      ruleSet: CUTTHROAT_RULES,
      p0Ready: true,
      p1Ready: true,
      p2Ready: true,
      players: [ 0, 1, 2 ].map((pNum) => ({ pNum, username: `p${pNum}` })),
    });

    it('Removes only the seat that left, and clears only its readiness', () => {
      store.updateGame(lobby());
      store.playerLeft(2);

      expect(store.players.map(({ pNum }) => pNum)).toEqual([ 0, 1 ]);
      expect([ store.p0Ready, store.p1Ready, store.p2Ready ]).toEqual([ true, true, false ]);
      expect(store.opponents.map(({ pNum }) => pNum)).toEqual([ 1 ]);
    });

    it('Seats a player who joins in pNum order, and toggles any seat\'s readiness', () => {
      store.updateGame({ ...lobby(), players: [ { pNum: 0, username: 'p0' }, { pNum: 2, username: 'p2' } ] });
      store.playerJoined({ pNum: 1, username: 'p1' });
      expect(store.players.map(({ pNum }) => pNum)).toEqual([ 0, 1, 2 ]);

      store.updateReady(2);
      expect(store.p2Ready).toBe(false);
      expect(store.allPlayersReady).toBe(false);
      store.updateReady(2);
      expect(store.allPlayersReady).toBe(true);
    });
  });

  describe('Rematch', () => {
    it('Reads every seat\'s answer from the payload', () => {
      store.updateGame(threePlayerGame({ p0Rematch: true, p1Rematch: null, p2Rematch: false }));

      expect([ 0, 1, 2 ].map((pNum) => store.rematchOf(pNum))).toEqual([ true, null, false ]);
    });

    it('Rematches only once every seat accepts', () => {
      store.updateGame(threePlayerGame({ p0Rematch: true, p1Rematch: true }));
      expect(store.everyoneWantsRematch).toBe(false);

      store.setRematch({ pNum: 2, rematch: true });
      expect(store.everyoneWantsRematch).toBe(true);
      expect(store.someoneDeclinedRematch).toBe(false);
    });

    it('Tells you when the third seat declines, even with the second seat accepting', () => {
      store.updateGame(threePlayerGame({ p0Rematch: true, p1Rematch: true }));
      store.setRematch({ pNum: 2, rematch: false });

      expect(store.iWantRematch).toBe(true);
      expect(store.otherPlayerDeclinedRematch).toBe(true);
      expect(store.someoneDeclinedRematch).toBe(true);
    });

    it('Does not count your own decline as another player\'s', () => {
      auth.username = 'p2';
      store.updateGame(threePlayerGame({ p2Rematch: false }));

      expect(store.iWantRematch).toBe(false);
      expect(store.otherPlayerDeclinedRematch).toBe(false);
      expect(store.someoneDeclinedRematch).toBe(true);
    });

    it('Sets and clears every seat at once', () => {
      store.updateGame(threePlayerGame());
      store.setEveryRematch(true);
      expect(store.everyoneWantsRematch).toBe(true);

      store.setEveryRematch(null);
      expect([ store.p0Rematch, store.p1Rematch, store.p2Rematch ]).toEqual([ null, null, null ]);
    });

    it('Needs only both seats at two players', () => {
      store.updateGame({ ...twoPlayerGame(), p0Rematch: true, p1Rematch: true });

      expect(store.everyoneWantsRematch).toBe(true);
    });
  });
});

describe('Spectating from a seat', () => {
  // The mocked route isn't reactive, so each case reads the seat from a fresh store
  function spectatedSeat(game, pNum, { username = 'spectator', status = GameStatus.STARTED } = {}) {
    auth.username = username;
    gameHistory.isSpectating = true;
    route.query = pNum === undefined ? {} : { pNum };
    setActivePinia(createPinia());
    const store = useGameStore();
    store.updateGame({ ...game, status });
    return store.myPNum;
  }

  afterEach(() => {
    gameHistory.isSpectating = false;
    route.query = {};
  });

  it('Watches from any of the three seats', () => {
    [ 0, 1, 2 ].forEach((pNum) => {
      expect(spectatedSeat(threePlayerGame(), String(pNum))).toBe(pNum);
    });
  });

  it('Falls back to the first seat for a seat the game does not have', () => {
    [ '3', '-1', '1.5', 'abc', undefined ].forEach((pNum) => {
      expect(spectatedSeat(threePlayerGame(), pNum)).toBe(0);
    });
    expect(spectatedSeat(twoPlayerGame(), '2')).toBe(0);
  });

  it('Shows a player rewatching their own finished game from their seat', () => {
    const rewatch = { username: 'p2', status: GameStatus.FINISHED };
    expect(spectatedSeat(threePlayerGame(), undefined, rewatch)).toBe(2);
    expect(spectatedSeat(threePlayerGame(), '3', rewatch)).toBe(2);
  });
});
