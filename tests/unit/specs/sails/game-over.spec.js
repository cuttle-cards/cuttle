import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { Card } from '../../fixtures/Card';
import DeckIds from '../../../../utils/DeckIds.json';
import GamePhase from '../../../../utils/GamePhase.json';
import GameStatus from '../../../../utils/GameStatus.json';
import MoveType from '../../../../utils/MoveType.json';
import { STANDARD } from '../../../../utils/variants';
import getGame from '../../../../api/controllers/game/get-game.js';

dayjs.extend(utc);

const PASSWORD = 'myPassword1';

async function signupPlayer(username) {
  const agent = request.agent(globalThis.sailsApp);
  await agent
    .post('/api/user/signup')
    .send({ username, password: PASSWORD })
    .expect(200);
  const user = await User.findOne({ username });
  return { agent, user };
}

// Ranked games are added to the match for the current week of the running season
function createRunningSeason() {
  const now = dayjs.utc();
  return Season.create({
    name: 'Test Season',
    startTime: now.subtract(1, 'day').toDate(),
    endTime: now.add(1, 'month').toDate(),
  });
}

/**
 * Builds a full game state where p0 (to move) has 11 points and the ten of spades in hand,
 * so playing it for points wins the game. Every other card goes in the deck
 */
function nearlyWonGameState(gameId, overrides = {}) {
  const p0 = {
    hand: [ Card.TEN_OF_SPADES ],
    points: [ Card.TEN_OF_HEARTS, Card.ACE_OF_CLUBS ],
    faceCards: [],
    seenCards: [],
  };
  const p1 = { hand: [ Card.ACE_OF_HEARTS, Card.ACE_OF_DIAMONDS ], points: [], faceCards: [], seenCards: [] };
  const usedIds = new Set([ ...p0.hand, ...p0.points, ...p1.hand ].map(({ id }) => id));
  const { convertStrToCard } = sails.helpers.gameStates;
  const deck = DeckIds.filter((id) => !usedIds.has(id)).map((id) => convertStrToCard(id));

  return {
    players: [ p0, p1 ],
    deck,
    scrap: [],
    twos: [],
    discardedCards: [],
    fourRevealedCards: [],
    revealedCards: [],
    oneOff: null,
    oneOffTarget: null,
    oneOffTargetType: null,
    resolved: null,
    playedCard: null,
    targetCard: null,
    gameId,
    playedBy: 1,
    moveType: MoveType.DRAW,
    turn: 2,
    phase: GamePhase.MAIN,
    ...overrides,
  };
}

async function setupGame({ isRanked = false } = {}) {
  const player0 = await signupPlayer('player0');
  const player1 = await signupPlayer('player1');
  const game = await Game.create({
    name: 'Test Game',
    status: GameStatus.STARTED,
    isRanked,
    p0: player0.user.id,
    p1: player1.user.id,
    p0Ready: true,
    p1Ready: true,
  }).fetch();
  await sails.helpers.gameStates.saveGamestate(nearlyWonGameState(game.id), STANDARD);
  return { game, player0, player1 };
}

describe('Checking a game state for a win', () => {
  it('Declares the player with enough points the winner', () => {
    const gameState = nearlyWonGameState(1);
    gameState.players[0].points = [ ...gameState.players[0].points, Card.TEN_OF_SPADES ];
    const victory = sails.helpers.gameStates.checkGameStateForWin(gameState, 0, STANDARD);
    expect(victory).toEqual({ gameOver: true, winner: 0, conceded: false, currentMatch: null });
  });

  it('Ends the game in a stalemate after three passes', () => {
    const victory = sails.helpers.gameStates.checkGameStateForWin(nearlyWonGameState(1), 3, STANDARD);
    expect(victory).toEqual({ gameOver: true, winner: null, conceded: false, currentMatch: null });
  });

  it('Does not end a game that is still in progress', () => {
    const victory = sails.helpers.gameStates.checkGameStateForWin(nearlyWonGameState(1), 2, STANDARD);
    expect(victory.gameOver).toBe(false);
  });
});

describe('Counting passes', () => {
  const pass = (id) => ({ id, moveType: MoveType.PASS });
  const draw = (id) => ({ id, moveType: MoveType.DRAW });

  it('Counts three passes in a row ending at the given game state', () => {
    const { countPasses } = sails.helpers.gameStates;
    const gameStates = [ draw(1), pass(2), pass(3), pass(4), draw(5) ];
    expect(countPasses(gameStates, { id: 4 })).toBe(3);
    expect(countPasses(gameStates, { id: 5 })).toBeLessThan(3);
    expect(countPasses([ pass(1), draw(2), pass(3) ], { id: 3 })).toBeLessThan(3);
  });

  it('Counts the current streak of passes after another move', () => {
    const { countPasses } = sails.helpers.gameStates;
    const gameStates = [ pass(1), draw(2), pass(3), pass(4), draw(5) ];
    expect(countPasses(gameStates, { id: 2 })).toBe(0);
    expect(countPasses(gameStates, { id: 3 })).toBe(1);
    expect(countPasses(gameStates, { id: 4 })).toBe(2);
    expect(countPasses(gameStates, { id: 5 })).toBe(0);
  });

  it('Skips over rejected stalemate requests between passes', () => {
    const { countPasses } = sails.helpers.gameStates;
    const stalemateRequest = (id) => ({ id, moveType: MoveType.STALEMATE_REQUEST });
    const stalemateReject = (id) => ({ id, moveType: MoveType.STALEMATE_REJECT });
    const gameStates = [
      draw(1),
      pass(2),
      stalemateRequest(3),
      stalemateReject(4),
      pass(5),
      stalemateRequest(6),
      stalemateReject(7),
      pass(8),
    ];
    const counts = gameStates.map((gameState) => countPasses(gameStates, gameState));
    expect(counts).toEqual([ 0, 1, 1, 1, 2, 2, 2, 3 ]);
  });
});

describe('Ending a game', () => {
  beforeEach(async () => {
    await sails.helpers.wipeDatabase();
  });

  it('Records the winner when a move wins a casual game', async () => {
    const { game, player0 } = await setupGame();

    await player0.agent
      .post(`/api/game/${game.id}/move`)
      .send({ moveType: MoveType.POINTS, cardId: Card.TEN_OF_SPADES.id })
      .expect(200);

    const updatedGame = await Game.findOne({ id: game.id });
    expect(updatedGame.status).toBe(GameStatus.FINISHED);
    expect(updatedGame.winner).toBe(player0.user.id);
  });

  it('Adds a ranked game to its match when a move wins it', async () => {
    await createRunningSeason();
    const { game, player0 } = await setupGame({ isRanked: true });

    await player0.agent
      .post(`/api/game/${game.id}/move`)
      .send({ moveType: MoveType.POINTS, cardId: Card.TEN_OF_SPADES.id })
      .expect(200);

    const updatedGame = await Game.findOne({ id: game.id });
    expect(updatedGame.status).toBe(GameStatus.FINISHED);
    expect(updatedGame.winner).toBe(player0.user.id);
    expect(updatedGame.match).not.toBeNull();

    const match = await Match.findOne({ id: updatedGame.match }).populate('games');
    expect(match.games.map(({ id }) => id)).toEqual([ game.id ]);
  });

  it('Leaves the game in progress when a move does not end it', async () => {
    const { game, player0 } = await setupGame();

    await player0.agent
      .post(`/api/game/${game.id}/move`)
      .send({ moveType: MoveType.DRAW })
      .expect(200);

    const updatedGame = await Game.findOne({ id: game.id });
    expect(updatedGame.status).toBe(GameStatus.STARTED);
    expect(updatedGame.winner).toBeNull();
  });

  it('Does not record anything when creating socket events for a winning game state', async () => {
    await createRunningSeason();
    const { game } = await setupGame({ isRanked: true });
    const wonGameState = nearlyWonGameState(game.id, {
      playedBy: 0,
      moveType: MoveType.POINTS,
      turn: 3,
    });
    wonGameState.players[0].hand = [];
    wonGameState.players[0].points = [ ...wonGameState.players[0].points, Card.TEN_OF_SPADES ];
    const gameStateRow = await sails.helpers.gameStates.saveGamestate(wonGameState, STANDARD);

    const fullGame = await Game.findOne({ id: game.id })
      .populate('p0')
      .populate('p1')
      .populate('gameStates', { sort: 'createdAt ASC' });
    const { spectatorState } = await sails.helpers.gameStates.createSocketEvents(
      fullGame,
      { ...wonGameState, id: gameStateRow.id },
    );

    // The socket event reports the win...
    expect(spectatorState.victory.gameOver).toBe(true);
    expect(spectatorState.victory.winner).toBe(0);
    // ...but the game is only recorded as finished by the move endpoint
    const unchangedGame = await Game.findOne({ id: game.id });
    expect(unchangedGame.status).toBe(GameStatus.STARTED);
    expect(unchangedGame.winner).toBeNull();
    expect(unchangedGame.match).toBeNull();
    expect(await Match.count()).toBe(0);
  });
});

/**
 * Loads a game the way a player re-opening it does (GET /api/game/:gameId?gameStateIndex=-1).
 * get-game only accepts socket requests, so call the controller directly
 */
async function loadGame(gameId, userId) {
  let response;
  const res = {
    ok: (body) => { response = { status: 200, body }; },
    serverError: (body) => { response = { status: 500, body }; },
    status: (status) => ({ json: (body) => { response = { status, body }; } }),
  };
  await getGame({ params: { gameId }, query: { gameStateIndex: -1 }, session: { usr: userId } }, res);
  return response;
}

/**
 * Delays creating a Match, widening the window between findOrCreateCurrentMatch looking up the
 * players' match and creating it, so concurrent requests would both create one
 */
function widenMatchCreationRace() {
  const createMatch = Match.create.bind(Match);
  return vi.spyOn(Match, 'create').mockImplementation((values) => ({
    fetch: async () => {
      await new Promise((resolve) => setTimeout(resolve, 300));
      return createMatch(values).fetch();
    },
  }));
}

/**
 * Plays the winning move with adding the game to its match failing, so the game ends up
 * finished but not in its match
 */
async function winWithoutRecordingMatch(game, player0) {
  const addGameToMatchSpy = vi
    .spyOn(sails.helpers, 'addGameToMatch')
    .mockImplementation(() => Promise.reject(new Error('Simulated database failure')));
  try {
    await player0.agent
      .post(`/api/game/${game.id}/move`)
      .send({ moveType: MoveType.POINTS, cardId: Card.TEN_OF_SPADES.id })
      .expect(500);
  } finally {
    addGameToMatchSpy.mockRestore();
  }
}

describe('Re-opening a game whose end was not fully recorded', () => {
  beforeEach(async () => {
    await sails.helpers.wipeDatabase();
    // get-game joins the requesting socket to the game's room; these requests have no socket
    vi.spyOn(sails.sockets, 'join').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('Adds a ranked game to its match if the winning move failed to', async () => {
    await createRunningSeason();
    const { game, player0 } = await setupGame({ isRanked: true });
    await winWithoutRecordingMatch(game, player0);

    const partlyRecordedGame = await Game.findOne({ id: game.id });
    expect(partlyRecordedGame.status).toBe(GameStatus.FINISHED);
    expect(partlyRecordedGame.match).toBeNull();

    const { status, body } = await loadGame(game.id, player0.user.id);
    expect(status).toBe(200);
    expect(body.victory.gameOver).toBe(true);
    expect(body.victory.currentMatch.games.map(({ id }) => id)).toEqual([ game.id ]);

    const recordedGame = await Game.findOne({ id: game.id });
    expect(recordedGame.match).not.toBeNull();
    const match = await Match.findOne({ id: recordedGame.match }).populate('games');
    expect(match.games.map(({ id }) => id)).toEqual([ game.id ]);
  });

  it('Marks the game finished if the winning move failed to', async () => {
    const { game, player0 } = await setupGame();
    const wonGameState = nearlyWonGameState(game.id, { playedBy: 0, moveType: MoveType.POINTS, turn: 3 });
    wonGameState.players[0].hand = [];
    wonGameState.players[0].points = [ ...wonGameState.players[0].points, Card.TEN_OF_SPADES ];
    await sails.helpers.gameStates.saveGamestate(wonGameState, STANDARD);

    const { status } = await loadGame(game.id, player0.user.id);
    expect(status).toBe(200);

    const recordedGame = await Game.findOne({ id: game.id });
    expect(recordedGame.status).toBe(GameStatus.FINISHED);
    expect(recordedGame.winner).toBe(player0.user.id);
  });

  it('Does not record anything again for a game that is fully recorded', async () => {
    await createRunningSeason();
    const { game, player0 } = await setupGame({ isRanked: true });
    await player0.agent
      .post(`/api/game/${game.id}/move`)
      .send({ moveType: MoveType.POINTS, cardId: Card.TEN_OF_SPADES.id })
      .expect(200);
    const recordedGame = await Game.findOne({ id: game.id });

    const finishGameSpy = vi.spyOn(sails.helpers.gameStates, 'finishGame');
    try {
      const { status, body } = await loadGame(game.id, player0.user.id);
      expect(status).toBe(200);
      expect(body.victory.currentMatch.id).toBe(recordedGame.match);
      expect(finishGameSpy).not.toHaveBeenCalled();
    } finally {
      finishGameSpy.mockRestore();
    }
    expect(await Match.count()).toBe(1);
  });

  it('Adds the game to only one match when both players re-open it at once', async () => {
    await createRunningSeason();
    const { game, player0, player1 } = await setupGame({ isRanked: true });
    await winWithoutRecordingMatch(game, player0);
    widenMatchCreationRace();

    const responses = await Promise.all([
      loadGame(game.id, player0.user.id),
      loadGame(game.id, player1.user.id),
      loadGame(game.id, player0.user.id),
    ]);

    expect(responses.map(({ status }) => status)).toEqual([ 200, 200, 200 ]);
    expect(await Match.count()).toBe(1);
    const recordedGame = await Game.findOne({ id: game.id });
    expect(recordedGame.lock).toBeNull();
    for (const { body } of responses) {
      expect(body.victory.currentMatch.id).toBe(recordedGame.match);
    }
  });

  it('Adds the game to only one match when it is re-opened during the winning move', async () => {
    await createRunningSeason();
    const { game, player0, player1 } = await setupGame({ isRanked: true });
    widenMatchCreationRace();

    const movePromise = player0.agent
      .post(`/api/game/${game.id}/move`)
      .send({ moveType: MoveType.POINTS, cardId: Card.TEN_OF_SPADES.id })
      .then((response) => response);
    // Re-open the game once the winning state is saved, while the move is still recording it
    await vi.waitFor(async () => {
      expect(await GameStateRow.count({ gameId: game.id })).toBe(2);
    }, { timeout: 5000, interval: 10 });
    const loads = await Promise.all([
      loadGame(game.id, player1.user.id),
      loadGame(game.id, player0.user.id),
    ]);
    const moveResponse = await movePromise;

    expect(moveResponse.status).toBe(200);
    expect(loads.map(({ status }) => status)).toEqual([ 200, 200 ]);
    expect(await Match.count()).toBe(1);
    const recordedGame = await Game.findOne({ id: game.id });
    expect(recordedGame.status).toBe(GameStatus.FINISHED);
    expect(recordedGame.lock).toBeNull();
    const match = await Match.findOne({ id: recordedGame.match }).populate('games');
    expect(match.games.map(({ id }) => id)).toEqual([ game.id ]);
  });
});
