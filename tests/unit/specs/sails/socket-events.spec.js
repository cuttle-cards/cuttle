import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';
import { Card } from '../../fixtures/Card';
import { points } from '../../fixtures/gameStates/points';
import { gameFixture } from '../../fixtures/Game';
import { STANDARD, CUTTHROAT, MAX_PLAYER_COUNT } from '../../../../utils/variants';
import GameStatus from '../../../../utils/GameStatus.json';

const require = createRequire(import.meta.url);
const join = require('../../../../api/controllers/game/join');

// Three-player rules for synthetic states; the cutthroat rule set itself arrives in 3a (#1504)
const THREE_PLAYERS = { ...STANDARD, playerCount: 3 };

const hidden = { isHidden: true };

// The points fixture with a third player. p0 holds the ace of spades, p1 the aces of hearts and
// diamonds, p2 the six of hearts, and the seven of spades is on top of the deck
function threePlayerState({ seenCards = [ [], [], [] ], ...overrides } = {}) {
  const [ p0, p1 ] = points.gameState.players;
  const p2 = { hand: [ Card.SIX_OF_HEARTS ], points: [], faceCards: [] };
  return {
    ...points.gameState,
    players: [ p0, p1, p2 ].map((player, pNum) => ({ ...player, seenCards: seenCards[pNum] })),
    ...overrides,
  };
}

const perspectives = [ 'p0State', 'p1State', 'p2State', 'spectatorState' ];

describe('Socket events for N players', () => {
  describe('createSocketEvents', () => {
    let createSocketEvents;
    beforeEach(async () => {
      await sails.helpers.wipeDatabase();
      ({ createSocketEvents } = sails.helpers.gameStates);
    });

    it('Creates one state per player plus a spectator state', async () => {
      const socketEvents = await createSocketEvents(points.game, threePlayerState(), THREE_PLAYERS);
      expect(Object.keys(socketEvents).sort()).to.deep.eq([ ...perspectives ].sort());

      const twoPlayerEvents = await createSocketEvents(points.game, points.gameState);
      expect(Object.keys(twoPlayerEvents).sort()).to.deep.eq([ 'p0State', 'p1State', 'spectatorState' ]);
    });

    it('Never puts a player\'s private fields in any perspective', async () => {
      // A populated user record carries these. Spreading one copies its raw properties, so
      // customToJSON does not run and they have to be omitted explicitly -- asserting on
      // JSON.stringify here would pass even when the payload leaks them
      const game = {
        ...points.game,
        p0: { ...points.game.p0, email: 'p0@example.com', promotional: true },
        p1: { ...points.game.p1, email: 'p1@example.com', promotional: false },
      };

      const socketEvents = await createSocketEvents(game, points.gameState);

      for (const perspective of [ 'p0State', 'p1State', 'spectatorState' ]) {
        for (const player of socketEvents[perspective].game.players) {
          expect(player).not.to.have.property('email');
          expect(player).not.to.have.property('promotional');
          expect(player).not.to.have.property('encryptedPassword');
        }
        // The usernames players legitimately see are still there
        expect(socketEvents[perspective].game.players.map(({ username }) => username))
          .to.deep.eq([ points.game.p0.username, points.game.p1.username ]);
      }
    });

    it('Shows a card only to the player who has seen it privately', async () => {
      // p0 has seen p1's ace of hearts
      const state = threePlayerState({ seenCards: [ [ Card.ACE_OF_HEARTS ], [], [] ] });
      const { p0State, p2State } = await createSocketEvents(points.game, state, THREE_PLAYERS);

      // Face up for p0, without isRevealed: not everyone has seen it
      expect(p0State.game.players[1].hand).to.deep.eq([ Card.ACE_OF_HEARTS, hidden ]);
      expect(p2State.game.players[1].hand).to.deep.eq([ hidden, hidden ]);
    });

    it('Tells only the holder and spectators who has seen their cards', async () => {
      const state = threePlayerState({ seenCards: [ [ Card.ACE_OF_HEARTS ], [], [] ] });
      const socketEvents = await createSocketEvents(points.game, state, THREE_PLAYERS);

      const knownAce = { ...Card.ACE_OF_HEARTS, knownBy: [ 0 ] };
      expect(socketEvents.p1State.game.players[1].hand).to.deep.eq([ knownAce, Card.ACE_OF_DIAMONDS ]);
      expect(socketEvents.spectatorState.game.players[1].hand).to.deep.eq([ knownAce, Card.ACE_OF_DIAMONDS ]);

      for (const perspective of [ 'p0State', 'p2State' ]) {
        const cards = socketEvents[perspective].game.players.flatMap(({ hand }) => hand);
        expect(cards.some((card) => 'knownBy' in card), perspective).to.eq(false);
      }
    });

    it('Keeps both marks on a card that is public', async () => {
      // A card someone has seen privately is promoted once everyone else has, so this only checks
      // that the flags don't overwrite each other
      const state = threePlayerState({
        seenCards: [ [ Card.ACE_OF_HEARTS ], [], [] ],
        revealedCards: [ Card.ACE_OF_HEARTS ],
      });
      const { p1State, p2State } = await createSocketEvents(points.game, state, THREE_PLAYERS);

      expect(p1State.game.players[1].hand[0]).to.deep.eq({
        ...Card.ACE_OF_HEARTS,
        isRevealed: true,
        knownBy: [ 0 ],
      });
      expect(p2State.game.players[1].hand[0]).to.deep.eq({ ...Card.ACE_OF_HEARTS, isRevealed: true });
    });

    it('Shows a deck card only to the player who has seen it privately', async () => {
      const state = threePlayerState({ seenCards: [ [], [], [ Card.SEVEN_OF_SPADES ] ] });
      const socketEvents = await createSocketEvents(points.game, state, THREE_PLAYERS);

      expect(socketEvents.p2State.game.deck[0]).to.deep.eq(Card.SEVEN_OF_SPADES);
      expect(socketEvents.p0State.game.deck[0]).to.deep.eq(hidden);
      expect(socketEvents.p1State.game.deck[0]).to.deep.eq(hidden);
      expect(socketEvents.spectatorState.game.deck[0]).to.deep.eq(Card.SEVEN_OF_SPADES);
    });

    it('Shows a glasses holder every other hand', async () => {
      const state = threePlayerState();
      state.players[2] = { ...state.players[2], faceCards: [ Card.EIGHT_OF_HEARTS ] };
      const { p0State, p2State } = await createSocketEvents(points.game, state, THREE_PLAYERS);

      expect(p2State.game.players[0].hand).to.deep.eq([ Card.ACE_OF_SPADES ]);
      expect(p2State.game.players[1].hand).to.deep.eq([ Card.ACE_OF_HEARTS, Card.ACE_OF_DIAMONDS ]);
      expect(p0State.game.players[1].hand).to.deep.eq([ hidden, hidden ]);
    });

    it('Keeps hands hidden on an empty deck in variants that don\'t reveal them', async () => {
      const state = threePlayerState({ deck: [] });
      const ruleSet = { ...THREE_PLAYERS, revealHandsOnEmptyDeck: false };
      const { p0State } = await createSocketEvents(points.game, state, ruleSet);

      expect(p0State.game.players[1].hand).to.deep.eq([ hidden, hidden ]);
      expect(p0State.game.players[2].hand).to.deep.eq([ hidden ]);
    });

    it('Shows every hand on an empty deck under the standard rules', async () => {
      const state = { ...points.gameState, deck: [] };
      const { p0State } = await createSocketEvents(points.game, state);

      expect(p0State.game.players[1].hand).to.deep.eq([ Card.ACE_OF_HEARTS, Card.ACE_OF_DIAMONDS ]);
    });

    it('Leaves seenCards out of every perspective', async () => {
      const state = threePlayerState({ seenCards: [ [ Card.ACE_OF_HEARTS ], [], [ Card.SEVEN_OF_SPADES ] ] });
      const socketEvents = await createSocketEvents(points.game, state, THREE_PLAYERS);

      for (const perspective of perspectives) {
        const { players } = socketEvents[perspective].game;
        expect(players.some((player) => 'seenCards' in player), perspective).to.eq(false);
      }
    });

    it('Sends the rule set, the one-off\'s target and every seat\'s readiness to every perspective', async () => {
      const game = { ...points.game, p0Ready: true, p1Ready: true, p2Ready: true };
      const state = threePlayerState({ oneOffTargetPNum: 2 });
      const socketEvents = await createSocketEvents(game, state, CUTTHROAT);

      for (const perspective of perspectives) {
        const { game: socketGame } = socketEvents[perspective];
        expect(socketGame.ruleSet, perspective).to.deep.eq(CUTTHROAT);
        expect(socketGame.oneOffTargetPNum, perspective).to.eq(2);
        const readiness = [ socketGame.p0Ready, socketGame.p1Ready, socketGame.p2Ready ];
        expect(readiness, perspective).to.deep.eq([ true, true, true ]);
      }
    });

    it('Sends the rule set it resolves from the game when none is passed', async () => {
      const { p0State } = await createSocketEvents(points.game, points.gameState);
      expect(p0State.game.ruleSet).to.deep.eq(STANDARD);
    });
  });

  describe('Broadcasting', () => {
    beforeEach(() => {
      vi.spyOn(sails.sockets, 'broadcast').mockReturnValue(undefined);
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('Publishes each perspective to its own room', async () => {
      const socketEvents = Object.fromEntries(perspectives.map((perspective) => [ perspective, { perspective } ]));
      vi.spyOn(sails.helpers.gameStates, 'createSocketEvents').mockResolvedValue(socketEvents);

      const { rooms } = await sails.helpers.gameStates.publishGameState(points.game, threePlayerState());

      expect(rooms).to.deep.eq([ 'game_1_p0', 'game_1_p1', 'game_1_p2', 'game_1_spectator' ]);
      expect(sails.sockets.broadcast.mock.calls).to.deep.eq([
        [ 'game_1_p0', 'game', socketEvents.p0State ],
        [ 'game_1_p1', 'game', socketEvents.p1State ],
        [ 'game_1_p2', 'game', socketEvents.p2State ],
        [ 'game_1_spectator', 'game', socketEvents.spectatorState ],
      ]);
    });

    it('Sends pass-through events to every seat room and the spectator room', () => {
      const payload = { change: 'spectatorJoined' };
      sails.helpers.broadcastGameEvent(7, payload);

      const seatRooms = Array.from({ length: MAX_PLAYER_COUNT }, (_, pNum) => `game_7_p${pNum}`);
      expect(sails.sockets.broadcast.mock.calls).to.deep.eq(
        [ ...seatRooms, 'game_7_spectator' ].map((room) => [ room, 'game', payload ]),
      );
    });
  });

  describe('Joining a game', () => {
    let game;
    let req;
    let res;

    beforeEach(() => {
      game = { ..._.cloneDeep(gameFixture), status: GameStatus.CREATED, p0: null, p1: null, lock: 'lock' };
      req = { params: { gameId: String(game.id) }, session: { usr: 50 } };
      res = { ok: vi.fn(), forbidden: vi.fn(), status: vi.fn().mockReturnThis(), json: vi.fn(), serverError: vi.fn() };

      vi.spyOn(sails.helpers, 'lockGame').mockImplementation(async () => game);
      vi.spyOn(sails.helpers, 'unlockGame').mockResolvedValue(undefined);
      vi.spyOn(User, 'findOne').mockImplementation(async ({ id }) => ({ id, username: `user${id}` }));
      vi.spyOn(Game, 'updateOne').mockReturnValue({ set: vi.fn().mockResolvedValue(undefined) });
      vi.spyOn(sails.sockets, 'join').mockReturnValue(true);
      vi.spyOn(sails.sockets, 'blast').mockReturnValue(undefined);
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    const joinedPNum = () => res.ok.mock.calls[0][0].pNum;
    const gameFullBlasts = () => sails.sockets.blast.mock.calls.filter(([ event ]) => event === 'gameFull');

    it('Seats the first player as p0', async () => {
      await join(req, res);

      expect(joinedPNum()).to.eq(0);
      expect(sails.sockets.join).toHaveBeenCalledExactlyOnceWith(req, `game_${game.id}_p0`);
      expect(gameFullBlasts()).to.have.length(0);
    });

    it('Seats the next player in the first empty seat, and announces a full game', async () => {
      game.p0 = { id: 1, username: 'user1' };

      await join(req, res);

      expect(joinedPNum()).to.eq(1);
      expect(sails.sockets.join).toHaveBeenCalledExactlyOnceWith(req, `game_${game.id}_p1`);
      expect(res.ok.mock.calls[0][0].game.players).to.deep.eq([
        { username: 'user1', pNum: 0 },
        { username: 'user50', pNum: 1 },
      ]);
      expect(gameFullBlasts()).to.have.length(1);
    });

    it('Rejoins a seated player to their own room', async () => {
      game.p0 = { id: 1, username: 'user1' };
      game.p1 = { id: 50, username: 'user50' };

      await join(req, res);

      expect(joinedPNum()).to.eq(1);
      expect(sails.sockets.join).toHaveBeenCalledExactlyOnceWith(req, `game_${game.id}_p1`);
      expect(Game.updateOne).not.toHaveBeenCalled();
    });
  });
});
