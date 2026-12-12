import { describe, it, expect, beforeAll } from 'vitest';
import GamePhase from '../../../../utils/GamePhase.json';
import MoveType from '../../../../utils/MoveType.json';

// Minimal packed rows: getLog reads card ids and the oneOffTargetPNum column, so the rows need only
// the fields each line touches
const row = (overrides = {}) => ({
  moveType: MoveType.PASS,
  playedBy: 0,
  playedCard: null,
  targetCard: null,
  resolved: null,
  deck: [ 'AC' ],
  discardedCards: [],
  turn: 0,
  phase: GamePhase.MAIN,
  ...overrides,
});

// A game as getLog receives it: populated seats plus packed GameStateRows
const gameWith = (playerCount, rows) => ({
  playerCount,
  p0: { username: 'ada' },
  p1: { username: 'grace' },
  p2: { username: 'linus' },
  gameStates: rows,
});

const logOf = (game) => sails.helpers.gameStates.getLog(game);

describe('Game log player naming', () => {
  beforeAll(() => {
    expect(sails.helpers.gameStates.getLog).to.be.a('function');
  });

  describe('Three-player (cutthroat)', () => {
    it('Names the owner of a jacked card, not the next seat', () => {
      const game = gameWith(3, [
        row({ moveType: MoveType.POINTS, playedBy: 2, playedCard: 'TH', p2Points: [ 'TH' ] }),
        row({
          moveType: MoveType.JACK,
          playedBy: 0,
          playedCard: 'JC',
          targetCard: 'TH',
          p0Points: [ 'TH(JC)' ],
        }),
      ]);

      expect(logOf(game)[1]).toMatch(/^ada stole linus's /);
    });

    it('Names the owner of a scuttled card, not the next seat', () => {
      const game = gameWith(3, [
        row({ moveType: MoveType.POINTS, playedBy: 2, playedCard: 'TC', p2Points: [ 'TC' ] }),
        row({
          moveType: MoveType.SCUTTLE,
          playedBy: 0,
          playedCard: '2C',
          targetCard: 'TC',
          scrap: [ 'TC', '2C' ],
        }),
      ]);

      expect(logOf(game)[1]).toMatch(/^ada scuttled linus's /);
    });

    it('Names the caster of the card a counter answers, not the declining seat', () => {
      const game = gameWith(3, [
        row({ moveType: MoveType.ONE_OFF, playedBy: 0, playedCard: '6H', targetCard: null }),
        row({ moveType: MoveType.DECLINE_COUNTER, playedBy: 1 }),
        row({ moveType: MoveType.COUNTER, playedBy: 2, playedCard: '2C', targetCard: '6H' }),
      ]);

      expect(logOf(game)[2]).toMatch(/^linus played the .+ to counter ada's /);
    });

    it('Names the caster of a targeted one-off a counter answers, not its victim', () => {
      const game = gameWith(3, [
        row({ moveType: MoveType.ONE_OFF, playedBy: 0, playedCard: '2D', targetCard: 'TC', oneOffTargetPNum: 2 }),
        row({ moveType: MoveType.COUNTER, playedBy: 1, playedCard: '2C', targetCard: '2D', oneOffTargetPNum: 2 }),
      ]);

      expect(logOf(game)[1]).toMatch(/^grace played the .+ to counter ada's /);
    });

    it('Names a four\'s victim from oneOffTargetPNum', () => {
      const game = gameWith(3, [
        row({ moveType: MoveType.ONE_OFF, playedBy: 0, playedCard: '4H', oneOffTargetPNum: 2 }),
        row({
          moveType: MoveType.DISCARD_FOUR,
          playedBy: 0,
          targetCard: null,
          discardedCards: [ 'AC', '2C' ],
          oneOffTargetPNum: 2,
        }),
      ]);

      expect(logOf(game)[1]).toMatch(/^ada chose .+ for linus to discard\.$/);
    });
  });

  describe('Two-player control', () => {
    it('Keeps the jack line naming the sole opponent', () => {
      const game = gameWith(2, [
        row({ moveType: MoveType.POINTS, playedBy: 1, playedCard: 'TH', p1Points: [ 'TH' ] }),
        row({
          moveType: MoveType.JACK,
          playedBy: 0,
          playedCard: 'JC',
          targetCard: 'TH',
          p0Points: [ 'TH(JC)' ],
        }),
      ]);

      expect(logOf(game)[1]).toMatch(/^ada stole grace's /);
    });

    it('Keeps a legacy four line naming the sole opponent', () => {
      const game = gameWith(2, [
        row({ moveType: MoveType.ONE_OFF, playedBy: 0, playedCard: '4H', oneOffTargetPNum: null }),
        row({
          moveType: MoveType.DISCARD_FOUR,
          playedBy: 0,
          targetCard: null,
          discardedCards: [ 'AC', '2C' ],
          oneOffTargetPNum: null,
        }),
      ]);

      expect(logOf(game)[1]).toMatch(/^ada chose .+ for grace to discard\.$/);
    });
  });
});
