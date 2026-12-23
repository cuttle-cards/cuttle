import { describe, it, expect, beforeAll } from 'vitest';
import { Card } from '../../fixtures/Card';
import GamePhase from '../../../../utils/GamePhase.json';
import MoveType from '../../../../utils/MoveType.json';
import TargetType from '../../../../utils/TargetType.json';
import hasValidMoveBody from '../../../../api/policies/hasValidMoveBody';
import { CUTTHROAT } from '../../../../utils/variants';
import { controllerOf } from '../../../../utils/game-utils';

// A card on the field with its owner and stealers, bottom to top
const owned = (card, owner, ...attachments) => ({ ...card, owner, attachments });

const emptyPlayer = () => ({ hand: [], points: [], faceCards: [], seenCards: [] });

const ids = (cards) => cards.map(({ id }) => id);

/**
 * The row pack writes for state, in the spec's notation: TH-p0(JH-p1,XR) in p0Points. Pack writes no
 * owner for what a column records (an unstacked card's owner, a stack's top stealer's), so first check
 * every field card's controller is its column's player, as validateGamestate does for a full deck
 */
const rowOf = (state) => {
  state.players.forEach(({ points, faceCards }, pNum) => {
    [ ...points, ...faceCards ].forEach((card) => {
      expect(controllerOf(card), `controller of ${card.id} in p${pNum}'s field`).to.eq(pNum);
    });
  });
  return sails.helpers.gameStates.packGamestate(state);
};

/**
 * A synthetic three-player state, p0 to act on turn 0. The move helpers are pure functions of the
 * state, so it needs no complete deck
 */
function makeState({ players, ...overrides } = {}) {
  return {
    gameId: 1,
    playedBy: 2,
    moveType: MoveType.DRAW,
    turn: 0,
    phase: GamePhase.MAIN,
    players: players ?? [ emptyPlayer(), emptyPlayer(), emptyPlayer() ],
    deck: [ Card.ACE_OF_SPADES, Card.THREE_OF_SPADES, Card.FIVE_OF_SPADES ],
    scrap: [],
    twos: [],
    discardedCards: [],
    fourRevealedCards: [],
    revealedCards: [],
    playedCard: null,
    targetCard: null,
    oneOff: null,
    oneOffTarget: null,
    oneOffTargetType: null,
    oneOffTargetPNum: null,
    resolved: null,
    ...overrides,
  };
}

// Three boards: hand is p0's, whose cards record p0 as their owner as unpacking would, and p0/p1/p2
// override each player
function boards({ hand = [], p0 = {}, p1 = {}, p2 = {} } = {}) {
  return [
    { ...emptyPlayer(), hand: hand.map((card) => ({ ...card, owner: 0 })), ...p0 },
    { ...emptyPlayer(), ...p1 },
    { ...emptyPlayer(), ...p2 },
  ];
}

// The spec's example: p1 has jacked p0's ten of hearts
const p1JackedTen = { points: [ owned(Card.TEN_OF_HEARTS, 0, owned(Card.JACK_OF_HEARTS, 1)) ] };
// p2 has jokered p1's king of spades
const p2JokeredKing = { faceCards: [ owned(Card.KING_OF_SPADES, 1, owned(Card.BLACK_JOKER, 2)) ] };
// p0 jokered p1's king of spades, and p2 jokered it from p0
const twiceJokeredKing = {
  faceCards: [ owned(Card.KING_OF_SPADES, 1, owned(Card.BLACK_JOKER, 0), owned(Card.RED_JOKER, 2)) ],
};
// p0's ten of hearts, stolen by the given stealers, bottom to top
const stolenTen = (...stealers) => owned(Card.TEN_OF_HEARTS, 0, ...stealers);

// Freezes value and everything in it, so an execute that changed its input would throw
const deepFreeze = (value) => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
};

describe('Jokers', () => {
  let gameStates;
  let moves;
  beforeAll(() => {
    ({ gameStates } = sails.helpers);
    ({ moves } = gameStates);
  });

  const validate = (state, body, playedBy = 0) => moves[body.moveType].validate(state, body, playedBy, [], CUTTHROAT);
  const execute = (state, body, playedBy = 0) =>
    moves[body.moveType].execute(deepFreeze(state), body, playedBy, [], CUTTHROAT);
  const play = (state, body, playedBy = 0) => {
    validate(state, body, playedBy);
    return execute(state, body, playedBy);
  };
  const joker = (targetId, cardId = 'XR') => ({ moveType: MoveType.JOKER, cardId, targetId });

  describe('Locating a target', () => {
    it('Finds a joker on a face card, and a jack under it as a jack', () => {
      const state = makeState({ players: boards({ p1: p1JackedTen, p2: p2JokeredKing }) });
      expect(gameStates.locateTarget(state, 0, 'XB')).to.include({ pNum: 2, targetType: TargetType.joker });
      expect(gameStates.locateTarget(state, 0, 'JH')).to.include({ pNum: 1, targetType: TargetType.jack });
      expect(gameStates.locateTarget(state, 0, 'KS')).to.include({ pNum: 2, targetType: TargetType.faceCard });
    });
  });

  describe('Playing a joker', () => {
    const stateWith = (opponents) => makeState({ players: boards({ hand: [ Card.RED_JOKER ], ...opponents }) });

    it('Steals an opponent\'s Royal, attaching the joker to it', () => {
      const next = play(stateWith({ p2: { faceCards: [ owned(Card.KING_OF_HEARTS, 2) ] } }), joker('KH'));
      const row = rowOf(next);
      expect(row.p0FaceCards).to.deep.eq([ 'KH-p2(XR)' ]);
      expect(row.p2FaceCards).to.deep.eq([]);
      expect(row.p0Hand).to.deep.eq([]);
      expect(next.turn).to.eq(1);
      expect(next.targetCard.id).to.eq('KH');
    });

    it('Steals back a jacked point card by jokering the jack', () => {
      // TH-p0(JH) in p1Points becomes TH-p0(JH-p1,XR) in p0Points
      const row = rowOf(play(stateWith({ p1: p1JackedTen }), joker('JH')));
      expect(row.p0Points).to.deep.eq([ 'TH-p0(JH-p1,XR)' ]);
      expect(row.p1Points).to.deep.eq([]);
    });

    it('Attaches to the base of a joker it steals, so stacks never nest', () => {
      const row = rowOf(play(stateWith({ p2: p2JokeredKing }), joker('XB')));
      expect(row.p0FaceCards).to.deep.eq([ 'KS-p1(XB-p2,XR)' ]);
      expect(row.p2FaceCards).to.deep.eq([]);
    });

    it('Steals glasses and queens as Royal bases', () => {
      [ Card.EIGHT_OF_HEARTS, Card.QUEEN_OF_HEARTS ].forEach((royal) => {
        const next = play(stateWith({ p2: { faceCards: [ owned(royal, 2) ] } }), joker(royal.id));
        expect(rowOf(next).p0FaceCards).to.deep.eq([ `${royal.id}-p2(XR)` ]);
      });
    });

    it('Rejects an unstolen point card, including an eight played for points', () => {
      [ Card.TEN_OF_HEARTS, Card.EIGHT_OF_HEARTS ].forEach((pointCard) => {
        expect(() => validate(stateWith({ p2: { points: [ owned(pointCard, 2) ] } }), joker(pointCard.id)))
          .to.throw('game.snackbar.joker.stealOnlyRoyals');
      });
    });

    it('Rejects your own cards', () => {
      const state = makeState({
        players: boards({ hand: [ Card.RED_JOKER ], p0: { faceCards: [ owned(Card.KING_OF_CLUBS, 0) ] } }),
      });
      expect(() => validate(state, joker('KC'))).to.throw('game.snackbar.joker.stealOnlyRoyals');
    });

    it('Rejects a stealer buried under another', () => {
      const buried = { points: [ stolenTen(owned(Card.JACK_OF_HEARTS, 1), owned(Card.JACK_OF_DIAMONDS, 2)) ] };
      expect(() => validate(stateWith({ p2: buried }), joker('JH'))).to.throw('game.snackbar.oneOffs.onlyTopJack');
      validate(stateWith({ p2: buried }), joker('JD'));
    });

    it('Rejects any card but a joker', () => {
      const state = makeState({
        players: boards({ hand: [ Card.JACK_OF_CLUBS ], p2: { faceCards: [ owned(Card.KING_OF_HEARTS, 2) ] } }),
      });
      expect(() => validate(state, joker('KH', 'JC'))).to.throw('game.snackbar.joker.stealOnlyWithJoker');
    });

    it('Rejects a frozen joker, out of turn, or outside the main phase', () => {
      const p2 = { faceCards: [ owned(Card.KING_OF_HEARTS, 2) ] };
      const frozen = makeState({ players: boards({ hand: [ { ...Card.RED_JOKER, isFrozen: true } ], p2 }) });
      expect(() => validate(frozen, joker('KH'))).to.throw('game.snackbar.global.cardFrozen');
      expect(() => validate(makeState({ turn: 1, players: boards({ hand: [ Card.RED_JOKER ], p2 }) }), joker('KH')))
        .to.throw('game.snackbar.global.notYourTurn');
      expect(() => validate(
        makeState({ phase: GamePhase.COUNTERING, players: boards({ hand: [ Card.RED_JOKER ], p2 }) }),
        joker('KH'),
      )).to.throw('game.snackbar.global.notInMainPhase');
    });

    describe('Queens', () => {
      const queenBoard = (...faceCards) => ({ faceCards: faceCards.map((card) => owned(card, 2)) });

      it('With one Queen, only she can be jokered', () => {
        const state = stateWith({ p2: queenBoard(Card.QUEEN_OF_HEARTS, Card.KING_OF_HEARTS) });
        expect(() => validate(state, joker('KH'))).to.throw('game.snackbar.global.blockedByQueen');
        validate(state, joker('QH'));
      });

      it('With two Queens, nothing on that board can be jokered', () => {
        const state = stateWith({ p2: queenBoard(Card.QUEEN_OF_HEARTS, Card.QUEEN_OF_SPADES) });
        expect(() => validate(state, joker('QH'))).to.throw('game.snackbar.global.blockedByMultipleQueens');
      });

      it('Is blocked only by the target\'s queen, not the other opponent\'s', () => {
        validate(stateWith({ p1: queenBoard(Card.QUEEN_OF_CLUBS), p2: queenBoard(Card.KING_OF_HEARTS) }), joker('KH'));
      });

      it('Protects the thief once stolen', () => {
        const next = play(stateWith({ p2: queenBoard(Card.QUEEN_OF_HEARTS) }), joker('QH'));
        const withKing = {
          ...next,
          turn: 1,
          players: next.players.map((player, pNum) => (pNum === 0
            ? { ...player, faceCards: [ ...player.faceCards, owned(Card.KING_OF_CLUBS, 0) ] }
            : pNum === 1 ? { ...player, hand: [ Card.TWO_OF_DIAMONDS ] } : player)),
        };
        const two = { moveType: MoveType.ONE_OFF, cardId: '2D', targetId: 'KC' };
        expect(() => validate(withKing, two, 1)).to.throw('game.snackbar.global.blockedByQueen');
      });
    });

    it('Leaves a jokered point card open to a jack', () => {
      const jokered = { points: [ stolenTen(owned(Card.JACK_OF_HEARTS, 1), owned(Card.BLACK_JOKER, 2)) ] };
      const state = makeState({ players: boards({ hand: [ Card.JACK_OF_CLUBS ], p2: jokered }) });
      const next = play(state, { moveType: MoveType.JACK, cardId: 'JC', targetId: 'TH' });
      expect(rowOf(next).p0Points).to.deep.eq([ 'TH-p0(JH-p1,XB-p2,JC)' ]);
    });

    it('Wins on the spot by stealing a King', () => {
      // 5 points with one King falls short of 9; with two Kings, 5 wins
      const state = makeState({
        players: boards({
          hand: [ Card.RED_JOKER ],
          p0: { points: [ owned(Card.FIVE_OF_CLUBS, 0) ], faceCards: [ owned(Card.KING_OF_CLUBS, 0) ] },
          p2: { faceCards: [ owned(Card.KING_OF_HEARTS, 2) ] },
        }),
      });
      expect(gameStates.checkGameStateForWin(state, 0, CUTTHROAT).gameOver).to.eq(false);
      const result = gameStates.checkGameStateForWin(play(state, joker('KH')), 0, CUTTHROAT);
      expect(result).to.include({ gameOver: true, winner: 0 });
    });
  });

  describe('Playing a joker from a seven', () => {
    const stateWith = (deck, opponents = { p2: { faceCards: [ owned(Card.KING_OF_HEARTS, 2) ] } }) => makeState({
      phase: GamePhase.RESOLVING_SEVEN,
      oneOff: Card.SEVEN_OF_SPADES,
      deck,
      players: boards(opponents),
    });
    const sevenJoker = (targetId, cardId = 'XR') => ({ moveType: MoveType.SEVEN_JOKER, cardId, targetId });

    it('Steals a Royal with the joker from the top of the deck, and scraps the seven', () => {
      const next = play(stateWith([ Card.FOUR_OF_SPADES, Card.RED_JOKER, Card.ACE_OF_SPADES ]), sevenJoker('KH'));
      const row = rowOf(next);
      expect(row.p0FaceCards).to.deep.eq([ 'KH-p2(XR)' ]);
      expect(row.deck).to.deep.eq([ '4S', 'AS' ]);
      expect(row.scrap).to.deep.eq([ '7S' ]);
      expect(row.oneOff).to.eq(null);
      expect(next.phase).to.eq(GamePhase.MAIN);
    });

    it('Rejects a joker below the top two, any card but a joker, and a point card target', () => {
      expect(() => validate(stateWith([ Card.FOUR_OF_SPADES, Card.ACE_OF_SPADES, Card.RED_JOKER ]), sevenJoker('KH')))
        .to.throw('game.snackbar.seven.pickAndPlay');
      expect(() => validate(stateWith([ Card.JACK_OF_SPADES, Card.RED_JOKER ]), sevenJoker('KH', 'JS')))
        .to.throw('game.snackbar.joker.stealOnlyWithJoker');
      expect(() => validate(
        stateWith([ Card.RED_JOKER ], { p2: { points: [ owned(Card.TEN_OF_HEARTS, 2) ] } }),
        sevenJoker('TH'),
      )).to.throw('game.snackbar.joker.stealOnlyRoyals');
    });
  });

  describe('Discarding from a seven', () => {
    const stateWith = (deck, opponents) => makeState({
      phase: GamePhase.RESOLVING_SEVEN,
      oneOff: Card.SEVEN_OF_SPADES,
      deck,
      players: boards(opponents),
    });
    const sevenDiscard = (cardId) => ({ moveType: MoveType.SEVEN_DISCARD, cardId });
    // p1's two queens protect its ten from jacks and its queens from jokers; p2's field is empty
    const noTargets = {
      p1: {
        points: [ owned(Card.TEN_OF_DIAMONDS, 1) ],
        faceCards: [ owned(Card.QUEEN_OF_DIAMONDS, 1), owned(Card.QUEEN_OF_CLUBS, 1) ],
      },
    };

    it('Is allowed when neither a jack nor a joker can be played', () => {
      validate(stateWith([ Card.JACK_OF_SPADES, Card.RED_JOKER ], noTargets), sevenDiscard('XR'));
      validate(stateWith([ Card.RED_JOKER, Card.BLACK_JOKER ], {}), sevenDiscard('XB'));
    });

    it('Is rejected while the joker has a target', () => {
      const withKing = { ...noTargets, p2: { faceCards: [ owned(Card.KING_OF_HEARTS, 2) ] } };
      expect(() => validate(stateWith([ Card.JACK_OF_SPADES, Card.RED_JOKER ], withKing), sevenDiscard('JS')))
        .to.throw('game.snackbar.oneOffs.seven.jacksMustBeUnplayable');
    });

    it('Is rejected while a lone Queen can be jokered', () => {
      const loneQueen = { p2: { faceCards: [ owned(Card.QUEEN_OF_HEARTS, 2) ] } };
      expect(() => validate(stateWith([ Card.RED_JOKER, Card.BLACK_JOKER ], loneQueen), sevenDiscard('XR')))
        .to.throw('game.snackbar.oneOffs.seven.jacksMustBeUnplayable');
    });

    it('Is rejected when a revealed card is neither a jack nor a joker', () => {
      expect(() => validate(stateWith([ Card.RED_JOKER, Card.FOUR_OF_SPADES ], {}), sevenDiscard('XR')))
        .to.throw('game.snackbar.oneOffs.seven.mustBeDoubleJacks');
    });
  });

  describe('One-offs on stacks', () => {
    // p0 casts oneOff at targetId; resolving it runs the resolve helper as move.js would
    const resolveOneOff = (state, oneOff, targetId) => {
      const players = state.players.map((player, pNum) => (pNum === 0 ? { ...player, hand: [ oneOff ] } : player));
      const cast = play({ ...state, players }, { moveType: MoveType.ONE_OFF, cardId: oneOff.id, targetId });
      const resolver = { 1: 'ace', 2: 'two', 6: 'six', 9: 'nine' }[oneOff.rank];
      return gameStates.moves.resolve[resolver](cast);
    };

    it('Two on the top joker scraps it, and control drops to the next stealer down', () => {
      const row = rowOf(resolveOneOff(makeState({ players: boards({ p2: twiceJokeredKing }) }), Card.TWO_OF_CLUBS, 'XR'));
      expect(row.p0FaceCards).to.deep.eq([ 'KS-p1(XB)' ]);
      expect(row.p2FaceCards).to.deep.eq([]);
      expect(row.scrap).to.include('XR');
    });

    it('Two on the top joker returns the base to its owner when no stealer is left', () => {
      const row = rowOf(resolveOneOff(makeState({ players: boards({ p2: p2JokeredKing }) }), Card.TWO_OF_CLUBS, 'XB'));
      expect(row.p1FaceCards).to.deep.eq([ 'KS' ]);
      expect(row.scrap).to.include('XB');
    });

    it('Two on a jokered King scraps the King and its whole stack', () => {
      const row = rowOf(resolveOneOff(makeState({ players: boards({ p2: p2JokeredKing }) }), Card.TWO_OF_CLUBS, 'KS'));
      expect([ row.p0FaceCards, row.p1FaceCards, row.p2FaceCards ].flat()).to.deep.eq([]);
      // Each scrapped card alone, with no stealers left attached
      expect(row.scrap).to.include.members([ 'KS', 'XB' ]);
    });

    it('Two can\'t hit a buried joker', () => {
      const state = makeState({ players: boards({ hand: [ Card.TWO_OF_CLUBS ], p2: twiceJokeredKing }) });
      expect(() => validate(state, { moveType: MoveType.ONE_OFF, cardId: '2C', targetId: 'XB' }))
        .to.throw('game.snackbar.oneOffs.onlyTopJack');
    });

    it('Two records a joker target as a joker', () => {
      const state = makeState({ players: boards({ hand: [ Card.TWO_OF_CLUBS ], p2: p2JokeredKing }) });
      const next = play(state, { moveType: MoveType.ONE_OFF, cardId: '2C', targetId: 'XB' });
      expect(next.oneOffTargetType).to.eq(TargetType.joker);
      expect(next.oneOffTargetPNum).to.eq(2);
    });

    it('Nine on the top joker puts it on top of the deck, and control drops a level', () => {
      const row = rowOf(resolveOneOff(makeState({ players: boards({ p2: p2JokeredKing }) }), Card.NINE_OF_CLUBS, 'XB'));
      expect(row.deck[0]).to.eq('XB');
      expect(row.p1FaceCards).to.deep.eq([ 'KS' ]);
    });

    it('Nine on the top joker leaves it revealed on the deck', () => {
      const state = makeState({ players: boards({ hand: [ Card.NINE_OF_CLUBS ], p2: p2JokeredKing }) });
      const cast = execute(state, { moveType: MoveType.ONE_OFF, cardId: '9C', targetId: 'XB' });
      const declined = { ...cast, playedBy: 1, moveType: MoveType.DECLINE_COUNTER };
      const resolved = execute(declined, { moveType: MoveType.RESOLVE }, 2);
      const next = gameStates.updateRevealedCards(declined, resolved, CUTTHROAT);
      expect(next.deck[0]).to.include({ id: 'XB' });
      expect(ids(next.revealedCards)).to.include('XB');
    });

    it('Nine on a jokered King puts the King on top of the deck and scraps its stealers', () => {
      const row = rowOf(resolveOneOff(makeState({ players: boards({ p2: p2JokeredKing }) }), Card.NINE_OF_CLUBS, 'KS'));
      expect(row.deck[0]).to.eq('KS');
      expect(row.scrap).to.include('XB');
    });

    it('Six scraps every Royal, and returns each point card to its owner', () => {
      const state = makeState({
        players: boards({
          // p1 has jokered p2's king
          p1: { faceCards: [ owned(Card.KING_OF_SPADES, 2, owned(Card.RED_JOKER, 1)) ] },
          p2: { points: [ stolenTen(owned(Card.JACK_OF_HEARTS, 1), owned(Card.BLACK_JOKER, 2)) ] },
        }),
      });
      const row = rowOf(resolveOneOff(state, Card.SIX_OF_CLUBS));
      expect([ row.p0FaceCards, row.p1FaceCards, row.p2FaceCards ].flat()).to.deep.eq([]);
      expect(row.p0Points).to.deep.eq([ 'TH' ]);
      // Each scrapped card alone, with no stealers left attached
      expect(row.scrap).to.include.members([ 'KS', 'XR', 'JH', 'XB' ]);
    });

    it('Ace scraps point stacks with their jokers, and leaves face-card stacks', () => {
      const state = makeState({
        players: boards({
          // p1 has jokered p2's king
          p1: { faceCards: [ owned(Card.KING_OF_SPADES, 2, owned(Card.BLACK_JOKER, 1)) ] },
          p2: { points: [ stolenTen(owned(Card.JACK_OF_HEARTS, 1), owned(Card.RED_JOKER, 2)) ] },
        }),
      });
      const row = rowOf(resolveOneOff(state, Card.ACE_OF_CLUBS));
      expect([ row.p0Points, row.p1Points, row.p2Points ].flat()).to.deep.eq([]);
      expect(row.scrap).to.include.members([ 'TH', 'JH', 'XR' ]);
      expect(row.p1FaceCards).to.deep.eq([ 'KS-p2(XB)' ]);
    });
  });

  describe('Glasses', () => {
    it('Hands the view to the thief at once, and the former holder keeps what they had seen', () => {
      // p2's glasses have shown p2 both other hands
      const previous = makeState({
        players: [
          { ...emptyPlayer(), hand: [ Card.RED_JOKER, Card.ACE_OF_CLUBS ] },
          { ...emptyPlayer(), hand: [ Card.ACE_OF_DIAMONDS ] },
          {
            ...emptyPlayer(),
            hand: [ Card.ACE_OF_HEARTS ],
            faceCards: [ owned(Card.EIGHT_OF_HEARTS, 2) ],
            seenCards: [ Card.RED_JOKER, Card.ACE_OF_CLUBS, Card.ACE_OF_DIAMONDS ],
          },
        ],
      });
      const next = gameStates.updateRevealedCards(previous, execute(previous, joker('8H')), CUTTHROAT);

      // p0 sees p2's hand, and p1's, which everyone but its holder has now seen and so is public
      expect(ids(next.players[0].seenCards)).to.deep.eq([ 'AH' ]);
      expect(ids(next.revealedCards)).to.deep.eq([ 'AD' ]);
      expect(ids(next.players[1].seenCards)).to.deep.eq([]);
      // p2 keeps seeing p0's ace; the joker left p0's hand, so it is pruned
      expect(ids(next.players[2].seenCards)).to.deep.eq([ 'AC' ]);
    });
  });

  describe('Card validation', () => {
    // Validates players' fields, with every other card of the cutthroat deck in the deck
    const check = (players) => {
      const placed = players.flatMap(({ hand, points, faceCards }) => [ ...hand, ...points, ...faceCards ])
        .flatMap((card) => [ card.id, ...ids(card.attachments) ]);
      const deck = CUTTHROAT.deckIds.filter((id) => !placed.includes(id)).map((id) => gameStates.convertStrToCard(id));
      gameStates.validateAllCards({ players, deck, scrap: [], twos: [], oneOff: null }, CUTTHROAT);
    };
    // p1's king of spades, stolen by p2 with stealer
    const checkKingStolenWith = (stealer) =>
      check(boards({ p2: { faceCards: [ owned(Card.KING_OF_SPADES, 1, stealer) ] } }));

    it('Accepts jokers on face cards and on stolen point cards', () => {
      check(boards({ p1: p1JackedTen, p2: p2JokeredKing }));
      check(boards({ p2: { points: [ stolenTen(owned(Card.JACK_OF_HEARTS, 1), owned(Card.RED_JOKER, 2)) ] } }));
    });

    it('Rejects a jack on a face card', () => {
      expect(() => checkKingStolenWith(owned(Card.JACK_OF_HEARTS, 2)))
        .to.throw('JH is attached to KS, but jacks can only steal point cards');
    });

    it('Rejects a joker on an unstolen point card', () => {
      expect(() => check(boards({ p2: { points: [ stolenTen(owned(Card.RED_JOKER, 2)) ] } })))
        .to.throw('XR is attached to TH, but jokers can\'t steal an unstolen point card');
    });

    it('Rejects a non-stealer attachment, and a nested stack', () => {
      expect(() => checkKingStolenWith(owned(Card.TWO_OF_HEARTS, 2)))
        .to.throw('2H is attached to KS, but only jacks and jokers can steal');
      expect(() => checkKingStolenWith(owned(Card.RED_JOKER, 2, owned(Card.BLACK_JOKER, 2))))
        .to.throw('XR is attached to KS, and cannot have attachments of its own');
    });
  });

  describe('Packing', () => {
    it('Round-trips stacks on face cards and point cards', () => {
      const players = boards({
        p0: { points: [ stolenTen(owned(Card.JACK_OF_HEARTS, 1), owned(Card.RED_JOKER, 0)) ] },
        p2: p2JokeredKing,
      });
      const placed = players.flatMap(({ points, faceCards }) => [ ...points, ...faceCards ])
        .flatMap((card) => [ card.id, ...ids(card.attachments) ]);
      const state = makeState({
        players,
        deck: CUTTHROAT.deckIds.filter((id) => !placed.includes(id)).map((id) => gameStates.convertStrToCard(id)),
      });

      const row = rowOf(state);
      expect(row.p0Points).to.deep.eq([ 'TH-p0(JH-p1,XR)' ]);
      expect(row.p2FaceCards).to.deep.eq([ 'KS-p1(XB)' ]);

      // Every card comes back whole, owners included
      const unpacked = gameStates.unpackGamestate(row, CUTTHROAT);
      unpacked.players.forEach(({ points, faceCards }, pNum) => {
        expect(points).to.deep.eq(players[pNum].points);
        expect(faceCards).to.deep.eq(players[pNum].faceCards);
      });
    });
  });

  describe('Move bodies', () => {
    it('Accepts joker moves and joker ids', () => {
      let verdict;
      const check = (body) => {
        verdict = null;
        hasValidMoveBody({ body }, { badRequest: ({ message }) => (verdict = message) }, () => (verdict = 'next'));
        return verdict;
      };
      expect(check({ moveType: MoveType.JOKER, cardId: 'XR', targetId: 'XB' })).to.eq('next');
      expect(check({ moveType: MoveType.SEVEN_JOKER, cardId: 'XB', targetId: 'KH' })).to.eq('next');
      expect(check({ moveType: MoveType.ONE_OFF, cardId: '2S', targetId: 'XR' })).to.eq('next');
      expect(check({ moveType: MoveType.DISCARD_TO_HAND_LIMIT, discardedCards: [ 'XR' ] })).to.eq('next');
      expect(check({ moveType: MoveType.JOKER, cardId: 'XR' })).to.eq('Must specify a card');
    });

    it('Offers the AI every Royal on every opponent\'s field', () => {
      const state = makeState({ players: boards({ hand: [ Card.RED_JOKER ], p1: p1JackedTen, p2: p2JokeredKing }) });
      const bodies = gameStates.ai.getMoveBodiesForMoveType(state, 0, MoveType.JOKER, CUTTHROAT);
      expect(bodies.map(({ targetId }) => targetId)).to.deep.eq([ 'JH', 'KS', 'XB' ]);
    });
  });

  describe('Log', () => {
    // The log line for a joker played on targetId, from the row it writes alone
    const logLine = (opponents, targetId) => {
      const row = gameStates.packGamestate(execute(
        makeState({ players: boards({ hand: [ Card.RED_JOKER ], ...opponents }) }),
        joker(targetId),
      ));
      const [ line ] = gameStates.getLog({
        p0: { username: 'thief' },
        p1: { username: 'p1' },
        p2: { username: 'p2' },
        rulesVersion: '6.0.0',
        gameStates: [ row ],
      });
      return line;
    };

    it('Names the owner of the stealer the joker covered', () => {
      // p2's joker held p1's king, so p2 is the victim rather than the king's owner
      expect(logLine({ p2: p2JokeredKing }, 'XB')).to.eq('thief stole p2\'s Black Joker with the Red Joker.');
    });

    it('Names the owner of an unstolen Royal', () => {
      expect(logLine({ p2: { faceCards: [ owned(Card.KING_OF_HEARTS, 2) ] } }, 'KH'))
        .to.eq('thief stole p2\'s K♥️ with the Red Joker.');
    });
  });
});
