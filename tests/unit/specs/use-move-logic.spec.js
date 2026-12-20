import { beforeEach, describe, it, expect, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import STANDARD_RULES from '../../../utils/variants/standard.json';
import CUTTHROAT_RULES from '../../../utils/variants/cutthroat.json';
import GamePhase from '../../../utils/GamePhase.json';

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
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key) => `t:${key}` }) }));

const { useGameStore } = await import('@/stores/game');
const { useSnackbarStore } = await import('@/stores/snackbar');
const { useMoveLogic } = await import('@/routes/game/composables/useMoveLogic');

// Suits: 0 clubs, 1 diamonds, 2 hearts, 3 spades
const card = (id, rank, suit, attachments = []) => ({ id, rank, suit, attachments });

const seat = (pNum, board = {}) => ({
  pNum,
  username: `p${pNum}`,
  hand: [],
  points: [],
  faceCards: [],
  ...board,
});

// You are p0. Each opponent's board is given by pNum
const game = ({ ruleSet = CUTTHROAT_RULES, hand = [], boards = {}, ...overrides } = {}) => {
  const seatCount = ruleSet.playerCount;
  return {
    turn: 0,
    phase: GamePhase.MAIN,
    ruleSet,
    deck: [ card(90, 1, 1), card(91, 13, 1) ],
    players: Array.from({ length: seatCount }, (_, pNum) => seat(pNum, pNum === 0 ? { hand } : boards[pNum])),
    ...overrides,
  };
};

const scuttleMove = { eventName: 'scuttle', displayName: 'Scuttle' };
const jackMove = { eventName: 'jack', displayName: 'Royal' };
const jokerMove = { eventName: 'joker', displayName: 'Royal' };
const oneOffMove = { eventName: 'targetedOneOff', displayName: 'One-Off' };

describe('useMoveLogic', () => {
  let store;
  let moveLogic;

  // Selects the hand card with this id, wherever sorting put it
  function select(id) {
    moveLogic.selectCard(store.player.hand.findIndex((handCard) => handCard.id === id));
  }

  beforeEach(() => {
    auth.username = 'p0';
    gameHistory.isSpectating = false;
    setActivePinia(createPinia());
    store = useGameStore();
  });

  describe('Valid targets', () => {
    it('Scuttles only lower point cards, by rank and then suit', () => {
      store.updateGame(game({
        ruleSet: STANDARD_RULES,
        hand: [ card(1, 7, 1) ],
        boards: { 1: { points: [ card(10, 6, 3), card(11, 7, 0), card(12, 7, 2), card(13, 9, 0) ] } },
      }));
      moveLogic = useMoveLogic();
      select(1);
      moveLogic.beginTargeting(scuttleMove);

      expect(moveLogic.validTargetIds.value).toEqual([ 10, 11 ]);
    });

    it('Works out each seat against its own Queens', () => {
      store.updateGame(game({
        hand: [ card(1, 11, 3), card(2, 2, 3), card(3, 9, 3) ],
        boards: {
          // One Queen: only the Queen can be hit, and nothing can be jacked
          1: { points: [ card(10, 5, 0, [ card(14, 11, 1) ]) ], faceCards: [ card(11, 12, 0), card(12, 13, 0) ] },
          // No Queens: Royals, the top jack of each stack and, for a Nine, points
          2: { points: [ card(20, 6, 0, [ card(24, 11, 0), card(25, 11, 2) ]) ], faceCards: [ card(21, 13, 1) ] },
        },
      }));
      moveLogic = useMoveLogic();

      select(1);
      moveLogic.beginTargeting(jackMove);
      expect(moveLogic.validTargetIdsOn(1)).toEqual([]);
      expect(moveLogic.validTargetIdsOn(2)).toEqual([ 20 ]);

      moveLogic.clearSelection();
      select(2);
      moveLogic.beginTargeting(oneOffMove);
      expect(moveLogic.validTargetIdsOn(1)).toEqual([ 11 ]);
      expect(moveLogic.validTargetIdsOn(2)).toEqual([ 21, 25 ]);

      moveLogic.clearSelection();
      select(3);
      moveLogic.beginTargeting(oneOffMove);
      expect(moveLogic.validTargetIdsOn(1)).toEqual([ 11 ]);
      expect(moveLogic.validTargetIdsOn(2)).toEqual([ 21, 25, 20 ]);
      expect(moveLogic.validTargetIds.value).toEqual([ 11, 21, 25, 20 ]);
    });

    it('Lets a joker steal a Royal or the top stealer of any stack, but never an unstolen point card', () => {
      store.updateGame(game({
        hand: [ card('XR', 14, 4) ],
        boards: {
          // No Queens: both Kings, the top jack on the Six and the joker on the stolen King
          1: {
            points: [ card(10, 5, 0), card(11, 6, 0, [ card(12, 11, 0), card(13, 11, 1) ]) ],
            faceCards: [ card(14, 13, 0), card(15, 13, 1, [ card('XB', 14, 5) ]) ],
          },
          // One Queen: only she can be stolen, not her King nor the jack on her points
          2: { points: [ card(20, 6, 1, [ card(21, 11, 2) ]) ], faceCards: [ card(22, 12, 0), card(23, 13, 2) ] },
        },
      }));
      moveLogic = useMoveLogic();
      select('XR');
      moveLogic.beginTargeting(jokerMove);

      expect(moveLogic.targetingMoveDisplayName.value).toBe('Joker');
      expect(moveLogic.validTargetIdsOn(1)).toEqual([ 14, 15, 13, 'XB' ]);
      expect(moveLogic.validTargetIdsOn(2)).toEqual([ 22 ]);
    });

    it('Lets a Two or Nine hit the top joker on a Royal', () => {
      store.updateGame(game({
        hand: [ card(1, 2, 3) ],
        boards: { 1: { faceCards: [ card(10, 13, 0, [ card('XB', 14, 5), card('XR', 14, 4) ]) ] } },
      }));
      moveLogic = useMoveLogic();
      select(1);
      moveLogic.beginTargeting(oneOffMove);

      expect(moveLogic.validTargetIds.value).toEqual([ 10, 'XR' ]);
    });

    it('Has no Royal or jack targets on a board with two Queens', () => {
      store.updateGame(game({
        ruleSet: STANDARD_RULES,
        hand: [ card(1, 2, 3) ],
        boards: { 1: { faceCards: [ card(10, 12, 0), card(11, 12, 1), card(12, 13, 0) ] } },
      }));
      moveLogic = useMoveLogic();
      select(1);
      moveLogic.beginTargeting(oneOffMove);

      expect(moveLogic.validTargetIds.value).toEqual([]);
    });

    it('Has no targets when it is not your turn, or nothing is selected', () => {
      const boards = { 1: { points: [ card(10, 2, 0) ] }, 2: { points: [ card(20, 3, 0) ] } };
      store.updateGame(game({ hand: [ card(1, 10, 3) ], boards }));
      moveLogic = useMoveLogic();
      moveLogic.beginTargeting(scuttleMove);
      expect(moveLogic.validTargetIds.value).toEqual([]);

      select(1);
      expect(moveLogic.validTargetIds.value).toEqual([ 10, 20 ]);

      store.updateGame(game({ hand: [ card(1, 10, 3) ], boards, turn: 1 }));
      expect(moveLogic.validTargetIds.value).toEqual([]);
    });

    it('Targets with the deck card a Seven is playing', () => {
      store.updateGame(game({
        phase: GamePhase.RESOLVING_SEVEN,
        boards: { 1: { points: [ card(10, 5, 0) ] }, 2: { points: [ card(20, 12, 0) ] } },
        deck: [ card(90, 9, 1), card(91, 13, 1) ],
      }));
      moveLogic = useMoveLogic();
      moveLogic.selectTopCard();
      moveLogic.beginTargeting(scuttleMove);

      expect(moveLogic.cardSelectedFromDeck.value.id).toBe(90);
      expect(moveLogic.validTargetIds.value).toEqual([ 10 ]);
    });
  });

  describe('Moves', () => {
    beforeEach(() => {
      [
        'requestScuttle',
        'requestPlayJack',
        'requestPlayJoker',
        'requestPlayTargetedOneOff',
        'requestPlayOneOff',
        'requestScuttleSeven',
        'requestPlayOneOffSeven',
        'requestPlayJokerSeven',
      ].forEach((request) => vi.spyOn(store, request).mockResolvedValue());
    });

    it('Scuttles, jacks or Nines the clicked point card on whichever board it is on', async () => {
      store.updateGame(game({
        hand: [ card(1, 10, 3), card(2, 11, 3), card(3, 9, 3) ],
        boards: { 1: { points: [ card(10, 4, 0) ] }, 2: { points: [ card(20, 5, 0) ] } },
      }));
      moveLogic = useMoveLogic();

      select(1);
      await moveLogic.targetPointCard(20);
      expect(store.requestScuttle).toHaveBeenCalledWith({ cardId: 1, targetId: 20 });

      select(2);
      await moveLogic.targetPointCard(10);
      expect(store.requestPlayJack).toHaveBeenCalledWith({ cardId: 2, targetId: 10 });

      // A Nine scuttles unless it is being played as a one-off
      select(3);
      moveLogic.beginTargeting(oneOffMove);
      await moveLogic.targetPointCard(20);
      expect(store.requestPlayTargetedOneOff).toHaveBeenCalledWith({ cardId: 3, targetId: 20 });
      expect(store.requestScuttle).toHaveBeenCalledTimes(1);
    });

    it('Clears the selection once a move is made', async () => {
      store.updateGame(game({ hand: [ card(1, 10, 3) ], boards: { 1: { points: [ card(10, 4, 0) ] } } }));
      moveLogic = useMoveLogic();
      select(1);
      moveLogic.beginTargeting(scuttleMove);
      await moveLogic.targetPointCard(10);

      expect(moveLogic.selectedCard.value).toBeNull();
      expect(moveLogic.targeting.value).toBe(false);
      expect(moveLogic.targetingMoveName.value).toBeNull();
    });

    it('Hits the top jack of a stack when any of its jacks is clicked', async () => {
      store.updateGame(game({
        hand: [ card(1, 2, 3) ],
        boards: { 2: { points: [ card(20, 6, 0, [ card(24, 11, 0), card(25, 11, 2) ]) ] } },
      }));
      moveLogic = useMoveLogic();
      select(1);
      await moveLogic.targetFaceCard(24);

      expect(store.requestPlayTargetedOneOff).toHaveBeenCalledWith({ cardId: 1, targetId: 25 });
    });

    it('Steals the clicked Royal with a joker, or the top of a stack when any of its stealers is clicked', async () => {
      store.updateGame(game({
        hand: [ card('XR', 14, 4) ],
        boards: {
          1: { faceCards: [ card(10, 13, 0) ] },
          // A jack stole this Six, and a joker stole the jack
          2: { points: [ card(20, 6, 1, [ card(21, 11, 0), card('XB', 14, 5) ]) ] },
        },
      }));
      moveLogic = useMoveLogic();
      select('XR');
      await moveLogic.targetFaceCard(10);
      expect(store.requestPlayJoker).toHaveBeenCalledWith({ cardId: 'XR', targetId: 10 });

      select('XR');
      await moveLogic.targetFaceCard(21);
      expect(store.requestPlayJoker).toHaveBeenLastCalledWith({ cardId: 'XR', targetId: 'XB' });
    });

    it('Plays a Seven\'s joker with its index in the deck', async () => {
      store.updateGame(game({
        phase: GamePhase.RESOLVING_SEVEN,
        boards: { 1: { faceCards: [ card(10, 13, 0) ] } },
        deck: [ card(90, 13, 1), card('XB', 14, 5) ],
      }));
      moveLogic = useMoveLogic();
      moveLogic.selectSecondCard();
      await moveLogic.targetFaceCard(10);

      expect(store.requestPlayJokerSeven).toHaveBeenCalledWith({ cardId: 'XB', targetId: 10, index: 1 });
    });

    it('Only targets a Royal with a Two, a Nine or a Joker', async () => {
      store.updateGame(game({ hand: [ card(1, 10, 3) ], boards: { 1: { faceCards: [ card(11, 13, 0) ] } } }));
      moveLogic = useMoveLogic();
      select(1);
      await moveLogic.targetFaceCard(11);

      expect(store.requestPlayTargetedOneOff).not.toHaveBeenCalled();
    });

    it('Plays a Seven\'s deck card with its index in the deck', async () => {
      store.updateGame(game({
        phase: GamePhase.RESOLVING_SEVEN,
        boards: { 1: { points: [ card(10, 5, 0) ] } },
        deck: [ card(90, 13, 1), card(91, 9, 1) ],
      }));
      moveLogic = useMoveLogic();
      moveLogic.selectSecondCard();
      await moveLogic.targetPointCard(10);

      expect(store.requestScuttleSeven).toHaveBeenCalledWith({ cardId: 91, targetId: 10, index: 1 });
    });

    it('Sends the victim the board names with a Four, and drops it for any other one-off', async () => {
      store.updateGame(game({ hand: [ card(1, 4, 3), card(2, 1, 3) ] }));
      moveLogic = useMoveLogic();

      select(1);
      await moveLogic.playOneOff(2);
      expect(store.requestPlayOneOff).toHaveBeenLastCalledWith(1, 2);

      // The server rejects a target player on any one-off but a Four
      select(2);
      await moveLogic.playOneOff(2);
      expect(store.requestPlayOneOff).toHaveBeenLastCalledWith(2, undefined);
    });

    it('Sends the victim with a Four played from the deck during a Seven', async () => {
      store.updateGame(game({ phase: GamePhase.RESOLVING_SEVEN, deck: [ card(90, 1, 1), card(91, 4, 1) ] }));
      moveLogic = useMoveLogic();

      moveLogic.selectSecondCard();
      await moveLogic.playOneOff(1);
      expect(store.requestPlayOneOffSeven).toHaveBeenLastCalledWith({ cardId: 91, index: 1, targetPNum: 1 });

      moveLogic.selectTopCard();
      await moveLogic.playOneOff(1);
      expect(store.requestPlayOneOffSeven).toHaveBeenLastCalledWith({ cardId: 90, index: 0, targetPNum: undefined });
    });

    describe('Targeting a player with a Four', () => {
      it('Offers every opponent, whatever their Queens or hand, and no cards', () => {
        store.updateGame(game({
          hand: [ card(1, 4, 3) ],
          boards: { 1: { faceCards: [ card(11, 12, 0), card(12, 12, 1) ] }, 2: { points: [ card(20, 5, 0) ] } },
        }));
        moveLogic = useMoveLogic();
        select(1);
        expect(moveLogic.validTargetPNums.value).toEqual([]);

        moveLogic.beginTargetingPlayer();
        expect(moveLogic.targetingPlayer.value).toBe(true);
        expect(moveLogic.validTargetPNums.value).toEqual([ 1, 2 ]);
        expect(moveLogic.validTargetIds.value).toEqual([]);
      });

      it('Plays the Four at the player picked, then clears the selection', async () => {
        store.updateGame(game({ hand: [ card(1, 4, 3) ] }));
        moveLogic = useMoveLogic();
        select(1);
        moveLogic.beginTargetingPlayer();
        await moveLogic.targetPlayer(2);

        expect(store.requestPlayOneOff).toHaveBeenCalledWith(1, 2);
        expect(moveLogic.targeting.value).toBe(false);
        expect(moveLogic.selectedCard.value).toBeNull();
      });

      it('Plays a Seven\'s Four at the player picked', async () => {
        store.updateGame(game({ phase: GamePhase.RESOLVING_SEVEN, deck: [ card(90, 4, 1), card(91, 1, 1) ] }));
        moveLogic = useMoveLogic();
        moveLogic.selectTopCard();
        moveLogic.beginTargetingPlayer();
        await moveLogic.targetPlayer(1);

        expect(store.requestPlayOneOffSeven).toHaveBeenCalledWith({ cardId: 90, index: 0, targetPNum: 1 });
      });

      it('Picks no one when not targeting a player, and never yourself', async () => {
        store.updateGame(game({ hand: [ card(1, 4, 3) ] }));
        moveLogic = useMoveLogic();
        select(1);
        await moveLogic.targetPlayer(1);

        moveLogic.beginTargetingPlayer();
        await moveLogic.targetPlayer(0);
        expect(store.requestPlayOneOff).not.toHaveBeenCalled();
      });

      it('Ignores clicks on the cards in a strip, so a Four never scuttles while picking', async () => {
        store.updateGame(game({
          hand: [ card(1, 4, 3) ],
          boards: { 1: { points: [ card(10, 3, 0) ], faceCards: [ card(11, 13, 0) ] } },
        }));
        moveLogic = useMoveLogic();
        select(1);
        moveLogic.beginTargetingPlayer();
        await moveLogic.targetPointCard(10);
        await moveLogic.targetFaceCard(11);

        expect(store.requestScuttle).not.toHaveBeenCalled();
        expect(store.requestPlayTargetedOneOff).not.toHaveBeenCalled();
        expect(moveLogic.targetingPlayer.value).toBe(true);
      });

      it('Sends nothing when cancelled', () => {
        store.updateGame(game({ hand: [ card(1, 4, 3) ] }));
        moveLogic = useMoveLogic();
        select(1);
        moveLogic.beginTargetingPlayer();
        moveLogic.clearSelection();

        expect(moveLogic.targetingPlayer.value).toBe(false);
        expect(moveLogic.validTargetPNums.value).toEqual([]);
        expect(store.requestPlayOneOff).not.toHaveBeenCalled();
      });
    });

    it('Shows a rejected move as a snackbar and clears the selection', async () => {
      store.updateGame(game({ hand: [ card(1, 10, 3) ], boards: { 1: { points: [ card(10, 4, 0) ] } } }));
      store.requestScuttle.mockRejectedValue('game.snackbar.scuttle.mustBeHigher');
      moveLogic = useMoveLogic();
      select(1);
      await moveLogic.targetPointCard(10);

      const snackbarStore = useSnackbarStore();
      expect(snackbarStore.getSnackMessage).toBe('t:game.snackbar.scuttle.mustBeHigher');
      expect(moveLogic.selectedCard.value).toBeNull();
    });
  });
});
