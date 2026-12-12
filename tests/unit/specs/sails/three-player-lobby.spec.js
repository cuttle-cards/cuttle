import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import { createRequire } from 'node:module';
import { Card } from '../../fixtures/Card';
import GamePhase from '../../../../utils/GamePhase.json';
import GameStatus from '../../../../utils/GameStatus.json';
import MoveType from '../../../../utils/MoveType.json';
import { seatsOf, seatOf, canBeRanked, resolveRuleSet, STANDARD, CUTTHROAT } from '../../../../utils/variants';

const require = createRequire(import.meta.url);
const leaveLobby = require('../../../../api/controllers/game/leave-lobby');
const getGame = require('../../../../api/controllers/game/get-game');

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

async function createGame(agent, body) {
  const { body: { gameId } } = await agent
    .post('/api/game')
    .send({ gameName: 'Test Game', ...body })
    .expect(200);
  return Game.findOne({ id: gameId });
}

describe('Seats and rule sets', () => {
  it('Reads the seats from the game, defaulting to two', () => {
    expect(seatsOf({ playerCount: 3 })).to.deep.eq([ 0, 1, 2 ]);
    expect(seatsOf({})).to.deep.eq([ 0, 1 ]);
  });

  describe('Finding a user\'s seat', () => {
    it('Finds every seat, whether it holds a populated user or an id', () => {
      const populated = { playerCount: 3, p0: { id: 10 }, p1: { id: 11 }, p2: { id: 12 } };
      const ids = { playerCount: 3, p0: 10, p1: 11, p2: 12 };
      for (const game of [ populated, ids ]) {
        expect([ 10, 11, 12 ].map((userId) => seatOf(game, userId))).to.deep.eq([ 0, 1, 2 ]);
      }
    });

    it('Seats nobody who is not in the game', () => {
      expect(seatOf({ playerCount: 3, p0: 10, p1: 11, p2: 12 }, 99)).to.eq(null);
    });

    it('Seats no missing user, even in an empty seat', () => {
      const game = { playerCount: 3, p0: 10, p1: null };
      for (const userId of [ undefined, null, 0 ]) {
        expect(seatOf(game, userId)).to.eq(null);
      }
    });

    it('Ignores a third seat column on a two-player game', () => {
      expect(seatOf({ playerCount: 2, p0: 10, p1: 11, p2: 12 }, 12)).to.eq(null);
      expect(seatOf({ p0: 10, p1: 11, p2: 12 }, 12)).to.eq(null);
    });
  });

  it('Only lets two-player games be ranked', () => {
    expect(canBeRanked({ playerCount: 2 })).to.eq(true);
    expect(canBeRanked({ playerCount: 3 })).to.eq(false);
  });

  it('Resolves the rule set from the number of seats', () => {
    expect(resolveRuleSet({ playerCount: 2 })).to.eq(STANDARD);
    expect(resolveRuleSet({ playerCount: 3 })).to.eq(CUTTHROAT);
    expect(() => resolveRuleSet({ playerCount: 4 })).to.throw('No rule set seats 4 players');
  });
});

describe('Three-player lobby', () => {
  let players;

  beforeEach(async () => {
    await sails.helpers.wipeDatabase();
    // join joins the requesting socket to the game's room; these requests have no socket
    vi.spyOn(sails.sockets, 'join').mockImplementation(() => {});
    vi.spyOn(sails.sockets, 'blast').mockImplementation(() => {});
    players = [];
    for (const username of [ 'player0', 'player1', 'player2', 'player3' ]) {
      players.push(await signupPlayer(username));
    }
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function fillGame(playerCount = 3) {
    const game = await createGame(players[0].agent, { playerCount });
    for (const { agent } of players.slice(0, playerCount)) {
      await agent.post(`/api/game/${game.id}/join`).expect(200);
    }
    return game;
  }

  describe('Creating a game', () => {
    it('Creates a three-player game', async () => {
      const game = await createGame(players[0].agent, { playerCount: 3 });
      expect(game.playerCount).to.eq(3);
      expect(game.isRanked).to.eq(false);
    });

    it('Creates a two-player game when no player count is given', async () => {
      const game = await createGame(players[0].agent, {});
      expect(game.playerCount).to.eq(2);
    });

    it('Rejects invalid and unsupported player counts', async () => {
      for (const playerCount of [ 1, 4, 2.5, '3' ]) {
        await players[0].agent
          .post('/api/game')
          .send({ gameName: 'Test Game', playerCount })
          .expect(400);
      }
      expect(await Game.count()).to.eq(0);
    });
  });

  describe('Joining', () => {
    it('Seats three players in order and refuses a fourth', async () => {
      const game = await createGame(players[0].agent, { playerCount: 3 });

      for (const [ pNum, { agent } ] of players.slice(0, 3).entries()) {
        const { body } = await agent.post(`/api/game/${game.id}/join`).expect(200);
        expect(body.pNum).to.eq(pNum);
      }
      await players[3].agent.post(`/api/game/${game.id}/join`).expect(403);

      const fullGame = await Game.findOne({ id: game.id });
      expect([ fullGame.p0, fullGame.p1, fullGame.p2 ]).to.deep.eq(players.slice(0, 3).map(({ user }) => user.id));
      expect(sails.helpers.isGameFull(fullGame)).to.be.ok;
    });

    it('Is not full with an empty third seat', async () => {
      const game = await createGame(players[0].agent, { playerCount: 3 });
      await players[0].agent.post(`/api/game/${game.id}/join`).expect(200);
      await players[1].agent.post(`/api/game/${game.id}/join`).expect(200);

      const gameWithTwo = await Game.findOne({ id: game.id });
      expect(sails.helpers.isGameFull(gameWithTwo)).to.not.be.ok;
    });

    it('Rejoins a seated third player to their own seat', async () => {
      const game = await fillGame();
      const { body } = await players[2].agent.post(`/api/game/${game.id}/join`).expect(200);
      expect(body.pNum).to.eq(2);
      expect(body.game.players.map(({ pNum }) => pNum)).to.deep.eq([ 0, 1, 2 ]);
    });
  });

  describe('Readying', () => {
    it('Starts once every seat is ready, dealing five cards each from the cutthroat deck', async () => {
      const game = await fillGame();

      await players[2].agent.post(`/api/game/${game.id}/ready`).expect(200);
      await players[0].agent.post(`/api/game/${game.id}/ready`).expect(200);
      expect((await Game.findOne({ id: game.id })).status).to.eq(GameStatus.CREATED);
      await players[1].agent.post(`/api/game/${game.id}/ready`).expect(200);

      const startedGame = await Game.findOne({ id: game.id }).populate('gameStates');
      expect(startedGame.status).to.eq(GameStatus.STARTED);
      expect([ startedGame.p0Ready, startedGame.p1Ready, startedGame.p2Ready ]).to.deep.eq([ true, true, true ]);
      expect(startedGame.lock).to.eq(null);
      expect(startedGame.gameStates).to.have.length(1);

      const dealt = sails.helpers.gameStates.unpackGamestate(startedGame.gameStates[0], CUTTHROAT);
      expect(dealt.players.map(({ hand }) => hand.length)).to.deep.eq([ 5, 5, 5 ]);
      expect(dealt.deck).to.have.length(54 - 15);
      const dealtIds = [ ...dealt.players.flatMap(({ hand }) => hand), ...dealt.deck ].map(({ id }) => id);
      expect(dealtIds.toSorted()).to.deep.eq(CUTTHROAT.deckIds.toSorted());
      // The last seat deals, so p0, on the dealer's left, plays first
      expect(dealt.playedBy).to.eq(2);
      expect(dealt.turn).to.eq(0);
    });

    it('Lets the third player unready', async () => {
      const game = await fillGame();
      await players[2].agent.post(`/api/game/${game.id}/ready`).expect(200);
      await players[2].agent.post(`/api/game/${game.id}/ready`).expect(200);

      const updatedGame = await Game.findOne({ id: game.id });
      expect(updatedGame.p2Ready).to.eq(false);
    });

    it('Refuses a user who has no seat', async () => {
      const game = await fillGame();
      await players[3].agent.post(`/api/game/${game.id}/ready`).expect(403);
    });

    it('Still starts a two-player game once both players are ready, dealing 5 and 6', async () => {
      const game = await fillGame(2);
      await players[0].agent.post(`/api/game/${game.id}/ready`).expect(200);
      await players[1].agent.post(`/api/game/${game.id}/ready`).expect(200);

      const startedGame = await Game.findOne({ id: game.id }).populate('gameStates');
      expect(startedGame.status).to.eq(GameStatus.STARTED);
      expect(startedGame.gameStates).to.have.length(1);

      const dealt = sails.helpers.gameStates.unpackGamestate(startedGame.gameStates[0], STANDARD);
      expect(dealt.players.map(({ hand }) => hand.length)).to.deep.eq([ 5, 6 ]);
      expect(dealt.deck).to.have.length(52 - 11);
      expect(dealt.playedBy).to.eq(1);
    });
  });

  describe('Leaving the lobby', () => {
    async function leave(game, userId) {
      const req = { params: { gameId: game.id }, session: { usr: userId } };
      const res = { ok: vi.fn(), forbidden: vi.fn(), badRequest: vi.fn() };
      vi.spyOn(Game, 'unsubscribe').mockImplementation(() => {});
      await leaveLobby(req, res);
      return res;
    }

    it('Frees the third seat', async () => {
      const game = await fillGame();
      await players[2].agent.post(`/api/game/${game.id}/ready`).expect(200);

      const res = await leave(game, players[2].user.id);
      expect(res.ok).toHaveBeenCalled();

      const updatedGame = await Game.findOne({ id: game.id });
      expect(updatedGame.p2).to.eq(null);
      expect(updatedGame.p2Ready).to.eq(false);
      expect(updatedGame.p0).to.eq(players[0].user.id);
    });

    it('Tells the lobby which seat left', async () => {
      const game = await fillGame();
      await leave(game, players[1].user.id);
      expect(sails.sockets.blast).toHaveBeenCalledWith('leftGame', { id: game.id, pNum: 1 }, expect.anything());
    });

    it('Refuses a user who has no seat', async () => {
      const game = await fillGame();
      const res = await leave(game, players[3].user.id);
      expect(res.forbidden).toHaveBeenCalled();
    });
  });

  describe('Sending the rule set with every game', () => {
    // As the client receives it, over JSON
    const asSent = (ruleSet) => JSON.parse(JSON.stringify(ruleSet));

    it('Announces a new game with its rule set', async () => {
      const broadcast = vi.spyOn(sails.sockets, 'broadcast').mockImplementation(() => {});
      await createGame(players[0].agent, { playerCount: 3 });
      await createGame(players[0].agent, {});

      const announced = broadcast.mock.calls
        .filter(([ room, event ]) => room === 'GameList' && event === 'gameCreated')
        .map(([ , , payload ]) => payload.ruleSet);
      expect(announced).to.deep.eq([ CUTTHROAT, STANDARD ]);
    });

    it('Sends the rule set with the lobby when a player joins or rejoins', async () => {
      const game = await createGame(players[0].agent, { playerCount: 3 });
      const { body: joined } = await players[0].agent.post(`/api/game/${game.id}/join`).expect(200);
      const { body: rejoined } = await players[0].agent.post(`/api/game/${game.id}/join`).expect(200);
      expect(joined.game.ruleSet).to.deep.eq(asSent(CUTTHROAT));
      expect(rejoined.game.ruleSet).to.deep.eq(asSent(CUTTHROAT));
    });

    it('Sends the rule set with a game that has not started', async () => {
      const game = await createGame(players[0].agent, { playerCount: 3 });
      await players[0].agent.post(`/api/game/${game.id}/join`).expect(200);
      // get-game only answers sockets, so call it directly
      const req = { params: { gameId: game.id }, session: { usr: players[0].user.id }, query: {} };
      const res = { ok: vi.fn(), status: vi.fn(), serverError: vi.fn() };
      await getGame(req, res);
      expect(res.ok).toHaveBeenCalledOnce();
      expect(res.ok.mock.calls[0][0].ruleSet).to.deep.eq(CUTTHROAT);
    });

    it('Lists open games with their rule sets', async () => {
      const threePlayerGame = await createGame(players[0].agent, { playerCount: 3 });
      const twoPlayerGame = await createGame(players[0].agent, {});

      const openGames = await sails.helpers.findOpenGames();
      const ruleSetOf = (game) => openGames.find(({ id }) => id === game.id).ruleSet;
      expect(ruleSetOf(threePlayerGame)).to.deep.eq(CUTTHROAT);
      expect(ruleSetOf(twoPlayerGame)).to.deep.eq(STANDARD);
    });
  });

  describe('Ranked mode', () => {
    it('Rejects creating a ranked three-player game', async () => {
      const { body } = await players[0].agent
        .post('/api/game')
        .send({ gameName: 'Test Game', playerCount: 3, isRanked: true })
        .expect(400);
      expect(body.message).to.eq('lobby.error.rankedRequiresTwoPlayers');
      expect(await Game.count()).to.eq(0);
    });

    it('Rejects making a three-player game ranked', async () => {
      const game = await fillGame();
      const { body } = await players[0].agent
        .patch(`/api/game/${game.id}/is-ranked`)
        .send({ isRanked: true })
        .expect(400);
      expect(body.message).to.eq('lobby.error.rankedRequiresTwoPlayers');

      const updatedGame = await Game.findOne({ id: game.id });
      expect(updatedGame.isRanked).to.eq(false);
    });

    it('Still lets a three-player game be set to casual', async () => {
      const game = await fillGame();
      await players[0].agent.patch(`/api/game/${game.id}/is-ranked`).send({ isRanked: false })
        .expect(200);
    });

    it('Still lets two-player games be ranked', async () => {
      const game = await createGame(players[0].agent, { playerCount: 2, isRanked: true });
      expect(game.isRanked).to.eq(true);

      const casualGame = await fillGame(2);
      await players[0].agent.patch(`/api/game/${casualGame.id}/is-ranked`).send({ isRanked: true })
        .expect(200);
      expect((await Game.findOne({ id: casualGame.id })).isRanked).to.eq(true);
    });

    it('Rejects a ranked three-player game created outside the controller', async () => {
      const gameAPI = sails.hooks['customgamehook'];
      await expect(gameAPI.createGame('Test Game', true, 3)).rejects.toEqual({
        message: 'lobby.error.rankedRequiresTwoPlayers',
      });
    });
  });
});

describe('Storing a three-player game state', () => {
  beforeEach(async () => {
    await sails.helpers.wipeDatabase();
  });

  // A whole deck dealt to three players, since saving checks every card in the rule set's deck is
  // accounted for
  function threePlayerState(gameId, ruleSet = CUTTHROAT) {
    const deck = ruleSet.deckIds.map((id) => sails.helpers.gameStates.convertStrToCard(id));
    const players = [ 0, 1, 2 ].map(() => ({ hand: deck.splice(0, 5), points: [], faceCards: [] }));
    return {
      gameId,
      players,
      deck,
      scrap: [],
      twos: [],
      discardedCards: [],
      fourRevealedCards: [],
      revealedCards: [],
      oneOff: null,
      oneOffTarget: null,
      oneOffTargetType: null,
      oneOffTargetPNum: null,
      resolved: null,
      playedCard: null,
      targetCard: null,
      playedBy: 2,
      moveType: MoveType.DRAW,
      turn: 3,
      phase: GamePhase.MAIN,
    };
  }

  const ids = (cards) => cards.map(({ id }) => id);

  it('Keeps the third seat and every player\'s seenCards across a save and reload', async () => {
    const game = await Game.create({ name: 'Test Game', status: GameStatus.STARTED, playerCount: 3 }).fetch();
    const state = threePlayerState(game.id);
    // p0 has seen a card in p1's hand and one in p2's; p2 has seen the top of the deck
    state.players[0].seenCards = [ state.players[1].hand[0], state.players[2].hand[3] ];
    state.players[2].seenCards = [ state.deck[0] ];
    state.players[2].points = [ state.players[2].hand.pop() ];

    const row = await sails.helpers.gameStates.saveGamestate(state, CUTTHROAT);
    const reloaded = sails.helpers.gameStates.unpackGamestate(await GameStateRow.findOne({ id: row.id }), CUTTHROAT);

    expect(reloaded.players).to.have.length(3);
    expect(reloaded.playedBy).to.eq(2);
    reloaded.players.forEach((player, pNum) => {
      expect(ids(player.hand)).to.deep.eq(ids(state.players[pNum].hand));
      expect(ids(player.points)).to.deep.eq(ids(state.players[pNum].points));
      expect(ids(player.seenCards)).to.deep.eq(ids(state.players[pNum].seenCards ?? []));
    });
    expect(reloaded.players[2].points[0].owner).to.eq(2);
  });

  it('Stores a one-off targeting the third player', async () => {
    const game = await Game.create({ name: 'Test Game', status: GameStatus.STARTED, playerCount: 3 }).fetch();
    const state = threePlayerState(game.id);
    // p1 plays the nine of clubs, wherever it was dealt, at p2's points
    const nine = Card.NINE_OF_CLUBS;
    state.players.forEach((player) => {
      player.hand = player.hand.filter(({ id }) => id !== nine.id);
    });
    state.deck = state.deck.filter(({ id }) => id !== nine.id);
    state.players[2].points = [ state.players[2].hand.pop() ];
    Object.assign(state, {
      turn: 1,
      playedBy: 1,
      phase: GamePhase.COUNTERING,
      moveType: MoveType.ONE_OFF,
      oneOff: nine,
      oneOffTarget: state.players[2].points[0],
      oneOffTargetType: 'point',
      oneOffTargetPNum: 2,
    });

    const row = await sails.helpers.gameStates.saveGamestate(state, CUTTHROAT);
    expect(row.oneOffTargetPNum).to.eq(2);
  });

  it('Reads a two-player row as two players with no seenCards', async () => {
    const game = await Game.create({ name: 'Test Game', status: GameStatus.STARTED }).fetch();
    const state = threePlayerState(game.id, STANDARD);
    const [ p0, p1, p2 ] = state.players;
    state.players = [ p0, p1 ];
    state.deck = [ ...p2.hand, ...state.deck ];
    state.playedBy = 1;

    const row = await sails.helpers.gameStates.saveGamestate(state, STANDARD);
    const storedRow = await GameStateRow.findOne({ id: row.id });
    // Every third-seat column is null, which is how unpack tells a two-player row apart
    [ 'p2Hand', 'p2Points', 'p2FaceCards', 'p2SeenCards' ].forEach((column) => {
      expect(storedRow[column] ?? null, column).to.eq(null);
    });
    // A row written before the seenCards columns existed has none
    delete storedRow.p0SeenCards;
    delete storedRow.p1SeenCards;
    delete storedRow.p2SeenCards;

    const reloaded = sails.helpers.gameStates.unpackGamestate(storedRow, STANDARD);
    expect(reloaded.players).to.have.length(2);
    expect(reloaded.players.map(({ seenCards }) => seenCards)).to.deep.eq([ [], [] ]);
  });
});
