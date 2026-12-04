import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { Card } from '../../fixtures/Card';
import DeckIds from '../../../../utils/DeckIds.json';
import GamePhase from '../../../../utils/GamePhase.json';
import GameStatus from '../../../../utils/GameStatus.json';
import MoveType from '../../../../utils/MoveType.json';
import CUTTHROAT_JSON from '../../../../utils/variants/cutthroat.json';
import {
  STANDARD,
  CUTTHROAT,
  PLAYER_COUNTS,
  VARIANT_FLAGS,
  resolveRuleSet,
  resolveRuleVariants,
  pointsToWin,
} from '../../../../utils/variants';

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

const KINGS = [ Card.KING_OF_CLUBS, Card.KING_OF_DIAMONDS, Card.KING_OF_HEARTS ];

/**
 * A main-phase three-player state on p2's turn, dealt from the whole cutthroat deck. p2 has the ten
 * and three of hearts in points (13) and the ace of clubs in hand, so playing it for points reaches
 * cutthroat's 14 with no Kings
 */
function nearlyWonByP2(gameId) {
  const players = [
    { hand: [ Card.ACE_OF_DIAMONDS ], points: [], faceCards: [] },
    { hand: [ Card.ACE_OF_HEARTS ], points: [], faceCards: [] },
    { hand: [ Card.ACE_OF_CLUBS ], points: [ Card.TEN_OF_HEARTS, Card.THREE_OF_HEARTS ], faceCards: [] },
  ];
  const usedIds = new Set(players.flatMap(({ hand, points }) => [ ...hand, ...points ]).map(({ id }) => id));
  const { convertStrToCard } = sails.helpers.gameStates;
  const deck = CUTTHROAT.deckIds.filter((id) => !usedIds.has(id)).map((id) => convertStrToCard(id));

  return {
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
    resolved: null,
    playedCard: null,
    targetCard: null,
    gameId,
    playedBy: 1,
    moveType: MoveType.DRAW,
    turn: 2,
    phase: GamePhase.MAIN,
  };
}

describe('Cutthroat rule set', () => {
  it('Holds the three-player rules', () => {
    expect(CUTTHROAT.playerCount).to.eq(3);
    expect(CUTTHROAT.handLimit).to.eq(7);
    expect(CUTTHROAT.winThresholds).to.deep.eq([ 14, 9, 5, 0 ]);
    expect(CUTTHROAT.deal).to.deep.eq([ 5, 5, 5 ]);
    expect(CUTTHROAT.jokers).to.eq(true);
    expect(CUTTHROAT.disallowedMoveTypes).to.deep.eq([
      MoveType.CONCEDE, MoveType.STALEMATE_REQUEST, MoveType.STALEMATE_ACCEPT, MoveType.STALEMATE_REJECT,
    ]);
  });

  it('Deals from the standard 52 cards plus both jokers', () => {
    expect(CUTTHROAT.deckIds).to.have.length(54);
    expect(CUTTHROAT.deckIds).to.deep.eq([ ...DeckIds, 'XR', 'XB' ]);
  });

  it('Matches the JSON the client imports, plus the deck', () => {
    const { deckIds, ...rest } = CUTTHROAT;
    expect(rest).to.deep.eq(CUTTHROAT_JSON);
    expect(deckIds).to.have.length(54);
  });

  it('Is frozen, including its lists', () => {
    expect(Object.isFrozen(CUTTHROAT)).to.eq(true);
    [ 'winThresholds', 'deal', 'disallowedMoveTypes', 'deckIds' ].forEach((field) => {
      expect(Object.isFrozen(CUTTHROAT[field]), field).to.eq(true);
    });
  });

  it('Reveals hands on an empty deck only at two players', () => {
    [ STANDARD, CUTTHROAT ].forEach((ruleSet) => {
      expect(ruleSet.revealHandsOnEmptyDeck).to.eq(ruleSet.playerCount === 2);
    });
  });

  it('Deals as many hands as it seats', () => {
    [ STANDARD, CUTTHROAT ].forEach((ruleSet) => {
      expect(ruleSet.deal).to.have.length(ruleSet.playerCount);
    });
  });
});

describe('Resolving a rule set', () => {
  it('Resolves cutthroat for three seats, with or without the jokers flag', () => {
    expect(resolveRuleSet({ playerCount: 3 })).to.eq(CUTTHROAT);
    expect(resolveRuleSet({ playerCount: 3, ruleVariants: {} })).to.eq(CUTTHROAT);
    expect(resolveRuleSet({ playerCount: 3, ruleVariants: { jokers: true } })).to.eq(CUTTHROAT);
  });

  it('Resolves the standard rules for two seats, and for games without a seat count', () => {
    expect(resolveRuleSet({ playerCount: 2, ruleVariants: {} })).to.eq(STANDARD);
    expect(resolveRuleSet({ playerCount: 2, ruleVariants: { jokers: false } })).to.eq(STANDARD);
    expect(resolveRuleSet({})).to.eq(STANDARD);
  });

  it('Rejects jokers in a two-player game', () => {
    expect(() => resolveRuleSet({ playerCount: 2, ruleVariants: { jokers: true } }))
      .to.throw('2-player games can\'t be played with jokers on');
  });

  it('Rejects cutthroat without jokers, which isn\'t offered as a toggle', () => {
    expect(() => resolveRuleSet({ playerCount: 3, ruleVariants: { jokers: false } }))
      .to.throw('3-player games can\'t be played with jokers off');
  });

  it('Rejects unknown rule variants', () => {
    expect(() => resolveRuleSet({ playerCount: 3, ruleVariants: { wildcards: true } }))
      .to.throw('Unknown rule variant wildcards');
  });

  it('Rejects a flag that isn\'t a boolean', () => {
    [ 'true', 1, 0, {} ].forEach((jokers) => {
      expect(() => resolveRuleSet({ playerCount: 3, ruleVariants: { jokers } }), String(jokers))
        .to.throw('Rule variant jokers must be true or false');
    });
  });

  it('Rejects a player count no rule set seats', () => {
    expect(() => resolveRuleSet({ playerCount: 4 })).to.throw('No rule set seats 4 players');
  });
});

describe('Rule variant flags', () => {
  it('Fills in every flag, from ruleVariants or its default', () => {
    expect(resolveRuleVariants(2, {})).to.deep.eq({ jokers: false });
    expect(resolveRuleVariants(3, undefined)).to.deep.eq({ jokers: true });
    expect(resolveRuleVariants(3, { jokers: true })).to.deep.eq({ jokers: true });
  });

  it('Has a policy for every flag at every player count', () => {
    Object.entries(VARIANT_FLAGS).forEach(([ flag, policies ]) => {
      expect(Object.keys(policies).map(Number), flag).to.deep.eq(PLAYER_COUNTS);
      Object.values(policies).forEach((policy) => {
        expect(typeof policy.default, flag).to.eq('boolean');
        expect(typeof policy.toggleable, flag).to.eq('boolean');
      });
    });
  });

  // Until the resolver composes a flag's effects, each base rule set must already hold its player
  // count's defaults, or a game would be played with a flag its rule set doesn't reflect
  it('Builds each rule set with its player count\'s flag defaults', () => {
    [ STANDARD, CUTTHROAT ].forEach((ruleSet) => {
      Object.entries(VARIANT_FLAGS).forEach(([ flag, policies ]) => {
        expect(ruleSet[flag], `${flag} at ${ruleSet.playerCount} players`)
          .to.eq(policies[ruleSet.playerCount].default);
      });
    });
  });
});

describe('Cutthroat win table', () => {
  // p2 with the given point cards and number of Kings
  const p2With = (points, kingCount) => {
    const state = nearlyWonByP2(1);
    state.players[2].points = points;
    state.players[2].faceCards = KINGS.slice(0, kingCount);
    return state;
  };
  const winnerOf = (state) => sails.helpers.gameStates.checkGameStateForWin(state, 0, CUTTHROAT).winner;

  it('Needs 14, 9, 5 and 0 points with 0 to 3 Kings', () => {
    expect([ 0, 1, 2, 3 ].map((kings) => pointsToWin(CUTTHROAT, kings))).to.deep.eq([ 14, 9, 5, 0 ]);
  });

  it('Declares the third player the winner at each threshold', () => {
    expect(winnerOf(p2With([ Card.TEN_OF_HEARTS, Card.FOUR_OF_HEARTS ], 0))).to.eq(2);
    expect(winnerOf(p2With([ Card.NINE_OF_HEARTS ], 1))).to.eq(2);
    expect(winnerOf(p2With([ Card.FIVE_OF_HEARTS ], 2))).to.eq(2);
    expect(winnerOf(p2With([], 3))).to.eq(2);
  });

  it('Declares no winner just below each threshold', () => {
    expect(winnerOf(p2With([ Card.TEN_OF_HEARTS, Card.THREE_OF_HEARTS ], 0))).to.eq(null);
    expect(winnerOf(p2With([ Card.EIGHT_OF_HEARTS ], 1))).to.eq(null);
    expect(winnerOf(p2With([ Card.FOUR_OF_HEARTS ], 2))).to.eq(null);
  });

  it('Doesn\'t use the two-player table', () => {
    const state = p2With([ Card.TEN_OF_HEARTS, Card.FOUR_OF_HEARTS ], 0);
    expect(sails.helpers.gameStates.checkGameStateForWin(state, 0, STANDARD).winner).to.eq(null);
  });
});

describe('Playing a cutthroat game', () => {
  let players;
  let game;

  beforeEach(async () => {
    await sails.helpers.wipeDatabase();
    players = [];
    for (const username of [ 'player0', 'player1', 'player2' ]) {
      players.push(await signupPlayer(username));
    }
    game = await Game.create({
      name: 'Test Game',
      status: GameStatus.STARTED,
      playerCount: 3,
      p0: players[0].user.id,
      p1: players[1].user.id,
      p2: players[2].user.id,
      p0Ready: true,
      p1Ready: true,
      p2Ready: true,
    }).fetch();
    await sails.helpers.gameStates.saveGamestate(nearlyWonByP2(game.id), CUTTHROAT);
  });

  it('Records the third player as the winner when their move wins', async () => {
    await players[2].agent
      .post(`/api/game/${game.id}/move`)
      .send({ moveType: MoveType.POINTS, cardId: Card.ACE_OF_CLUBS.id })
      .expect(200);

    const finishedGame = await Game.findOne({ id: game.id });
    expect(finishedGame.status).to.eq(GameStatus.FINISHED);
    expect(finishedGame.winner).to.eq(players[2].user.id);
  });

  for (const moveType of [ MoveType.CONCEDE, MoveType.STALEMATE_REQUEST ]) {
    it(`Rejects ${moveType}, which cutthroat disallows`, async () => {
      const { body } = await players[2].agent
        .post(`/api/game/${game.id}/move`)
        .send({ moveType })
        .expect(400);
      expect(body.message).to.eq(`${moveType} is not allowed in 3-player games`);

      const unchangedGame = await Game.findOne({ id: game.id }).populate('gameStates');
      expect(unchangedGame.status).to.eq(GameStatus.STARTED);
      expect(unchangedGame.gameStates).to.have.length(1);
      expect(unchangedGame.lock).to.eq(null);
    });
  }
});

describe('Freezing a game\'s rule variants', () => {
  beforeEach(async () => {
    await sails.helpers.wipeDatabase();
  });

  it('Refuses to create a game whose rule variants don\'t combine', async () => {
    await expect(Game.create({ name: 'Test Game', playerCount: 2, ruleVariants: { jokers: true } }))
      .rejects.toThrow('2-player games can\'t be played with jokers on');
    await expect(Game.create({ name: 'Test Game', playerCount: 3, ruleVariants: { jokers: false } }))
      .rejects.toThrow('3-player games can\'t be played with jokers off');
    expect(await Game.count()).to.eq(0);
  });

  it('Creates games whose rule variants combine', async () => {
    const cutthroat = await Game.create({ name: 'Test Game', playerCount: 3, ruleVariants: { jokers: true } })
      .fetch();
    expect(resolveRuleSet(cutthroat)).to.eq(CUTTHROAT);
    const standard = await Game.create({ name: 'Test Game' }).fetch();
    expect(resolveRuleSet(standard)).to.eq(STANDARD);
  });

  it('Stores every flag\'s value, so a game doesn\'t depend on today\'s defaults', async () => {
    const cutthroat = await Game.create({ name: 'Test Game', playerCount: 3 }).fetch();
    expect((await Game.findOne({ id: cutthroat.id })).ruleVariants).to.deep.eq({ jokers: true });
    const standard = await Game.create({ name: 'Test Game' }).fetch();
    expect((await Game.findOne({ id: standard.id })).ruleVariants).to.deep.eq({ jokers: false });
  });

  it('Reads a game created before a flag existed with the flag\'s default', () => {
    expect(resolveRuleSet({ playerCount: 2, ruleVariants: {} })).to.eq(STANDARD);
    expect(resolveRuleSet({ playerCount: 3, ruleVariants: {} })).to.eq(CUTTHROAT);
  });

  it('Refuses to change a game\'s rule variants or player count once created', async () => {
    const game = await Game.create({ name: 'Test Game', playerCount: 3 }).fetch();
    await expect(Game.updateOne({ id: game.id }).set({ ruleVariants: { jokers: false } }))
      .rejects.toThrow('A game\'s ruleVariants can\'t change after it is created');
    await expect(Game.updateOne({ id: game.id }).set({ playerCount: 2 }))
      .rejects.toThrow('A game\'s playerCount can\'t change after it is created');

    const unchanged = await Game.findOne({ id: game.id });
    expect(unchanged.playerCount).to.eq(3);
    expect(unchanged.ruleVariants).to.deep.eq({ jokers: true });
  });
});
