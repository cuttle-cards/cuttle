const GamePhase = require('../../../utils/GamePhase.json');
const { whoseTurn } = require('../../../utils/variants');

module.exports = {
  friendlyName: 'Get Active Player pNum',

  description: 'Returns the pNum of the player who is currently allowed to make a move',

  inputs: {
    currentState: {
      type: 'ref',
      descriptions: 'Object containing the current game state',
      required: true,
    },
  },
  sync: true,
  fn: ({ currentState }, exits) => {

    switch (currentState.phase) {
      case GamePhase.MAIN:
      case GamePhase.RESOLVING_THREE:
      case GamePhase.RESOLVING_FIVE:
      case GamePhase.RESOLVING_SEVEN:
      case GamePhase.DISCARDING_TO_HAND_LIMIT:
      case GamePhase.RESOLVING_FOUR_DISCARD:
        return exits.success(whoseTurn(currentState));

      case GamePhase.COUNTERING: {
        const res = sails.helpers.gameStates.yourTurnToCounter(currentState, 0) ? 0 : 1;
        return exits.success(res);
      }

      // The four's victim
      case GamePhase.RESOLVING_FOUR_REVEAL:
        return exits.success(currentState.oneOffTargetPNum);

      // Legacy phase (rules < 3.0.0), only ever stored by two-player games
      case GamePhase.RESOLVING_FOUR:
        return exits.success((currentState.turn + 1) % 2);


      // Stalemate requests are two-player only: 3a (#1504) disallows them in cutthroat
      case GamePhase.CONSIDERING_STALEMATE:
        return exits.success((currentState.playedBy + 1) % 2);

      default:
        return exits.error(new Error(`Cannot identify active player for unknown game phase: ${currentState.phase}`));
    }
  },
};
