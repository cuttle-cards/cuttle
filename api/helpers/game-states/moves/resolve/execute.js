const GamePhase = require('../../../../../utils/GamePhase.json');
const MoveType = require('../../../../../utils/MoveType.json');
const { HAND_LIMIT } = require('../../../../../utils/GameConstants.json');
const { ruleSetFor, whoseTurn } = require('../../../../../utils/variants');

module.exports = {
  friendlyName: 'Resolve One-Off',

  description: 'Returns new GameState resulting from requested resolve move',

  inputs: {
    currentState: {
      type: 'ref',
      description: 'The latest GameState before the requesting player resolves the pending one-off and counters',
      required: true,
    },
    /**
     * @param { Object } requestedMove - The move being requested. 
     * Specifies that the move is to resolve
     * @param { MoveType.RESOLVE } requestedMove.moveType
     */
    requestedMove: {
      type: 'ref',
      description: 'The move being requested. Specifies which player is asking to play a one-off ',
    },
    playedBy: {
      type: 'number',
      description: 'Player number of player requesting move.',
    },
    priorStates: {
      type: 'ref',
      description: 'List of packed gameStateRows for this game\'s prior states',
      required: true,
    },
    ruleSet: {
      type: 'ref',
      description: 'Rule set the game is played under; defaults to the standard two-player rules',
    },
  },
  sync: true, // synchronous helper
  fn: ({ currentState, requestedMove, playedBy, ruleSet }, exits) => {
    ruleSetFor(currentState, ruleSet);

    let result = _.cloneDeep(currentState);

    const { oneOff } = result;

    const fizzles = result.twos.length % 2 === 1;
    
    // Move twos into scrap
    result.scrap.push(...result.twos);
    
    result = {
      ...result,
      ...requestedMove,
      phase:GamePhase.MAIN,
      playedBy,
      playedCard: null,
      resolved: oneOff,
      discardedCards: [],
      twos: [],
    };

    const activePlayer = result.players[whoseTurn(result, ruleSet)];
    const playerMustDiscard = activePlayer.hand.length > HAND_LIMIT;

    // If one-off fizzles, make no other changes
    if (fizzles) {
      result.moveType = MoveType.FIZZLE;
      result.scrap.push(result.oneOff);
      result.oneOff = null;
      // Nothing is pending anymore, so the target slots have to clear too
      result.oneOffTarget = null;
      result.oneOffTargetType = null;
      result.phase = playerMustDiscard ? GamePhase.DISCARDING_TO_HAND_LIMIT : GamePhase.MAIN;
      result.turn = playerMustDiscard ? result.turn : result.turn + 1;
      return exits.success(result);
    }

    switch (oneOff.rank) {
      case 1:
        result = sails.helpers.gameStates.moves.resolve.ace(result);
        break;
      case 2:
        result = sails.helpers.gameStates.moves.resolve.two(result, playedBy);
        break;
      case 6:
        result = sails.helpers.gameStates.moves.resolve.six(result);
        break;
      case 4:
        result = sails.helpers.gameStates.moves.resolve.four(result, playedBy);
        // Unless the victim's hand is too small to choose from, the four awaits their reveal
        // and its player's choice of discards, which complete it in later moves
        if ([ GamePhase.RESOLVING_FOUR_REVEAL, GamePhase.RESOLVING_FOUR_DISCARD ].includes(result.phase)) {
          return exits.success(result);
        }
        break;
      case 3:
      case 5:
      case 7:
        // These one-offs require an additional user input after resolving
        // Each one has its own phase designated by the rank
        result = {
          ...result,
          phase: oneOff.rank
        };
        return exits.success(result);
      case 9:
        result = sails.helpers.gameStates.moves.resolve.nine(result, playedBy);
        break;
      default:
        return exits.error(new Error(`${oneOff.rank} is not a valid one-off rank`));
    }

    result.scrap.push(result.oneOff);
    result = {
      ...result,
      oneOff: null,
      targetCard: result.oneOffTarget,
      oneOffTarget: null,
      oneOffTargetType: null,
      phase: playerMustDiscard ? GamePhase.DISCARDING_TO_HAND_LIMIT : GamePhase.MAIN,
      turn: playerMustDiscard ? result.turn : result.turn + 1,
    };

    return exits.success(result);
  },
};
