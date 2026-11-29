const GamePhase = require('../../../utils/GamePhase.json');

function validateGameId(param) {
  if (param === null || param === undefined || Number.isNaN(param)) {
    throw new Error('The gameId cannot be empty and must be a number');
  }
  return param;
}

function validateMoveType(param) {
  if (param === null || param === undefined || !param.length) {
    throw new Error('The MoveType cannot be empty and must be a string');
  }
  return param;
}

function validateTurn(param) {
  if (param === null || param === undefined || Number.isNaN(param)) {
    throw new Error('The turn cannot be empty and must be a number');
  }
  return param;
}

function validatePhase(param) {
  const phases = Object.values(GamePhase);
  if (phases.includes(param)) {
    return param;
  }

  throw new Error(`The phase must be a number in ${phases}`);
}

function validatePlayers(players) {
  if (!Array.isArray(players) || players.length < 2) {
    throw new Error('The players attribute must be an array of at least two players');
  }
  return players.map(validatePlayerData);
}

function validatePlayedBy(param, playerCount) {
  if (!Number.isInteger(param) || param < 0 || param >= playerCount) {
    throw new Error(`The playedBy attribute must be a number in [0,${playerCount - 1}]`);
  }
  return param;
}

function validatePlayerData(player) {
  const data = {};
  data['hand'] = player.hand ?? [];
  data['points'] = player.points ?? [];
  data['faceCards'] = player.faceCards ?? [];
  // Cards in other players' hands or the deck that only this player has seen
  data['seenCards'] = player.seenCards ?? [];
  return data;
}

module.exports = {
  friendlyName: 'Format and validate a GameState',

  description: 'Format and validate a GameState',

  extendedDescription: 'Sets default values where missing and throws error if any set attributes are invalid',

  inputs: {
    gameState: {
      type: 'ref',
      description: 'gamestate',
      required: true,
    },
  },
  sync: true,

  fn: ({ gameState }, exits) => {
    try {
      const players = validatePlayers(gameState.players);
      const gameStateUpdated = {
        id: gameState.id,
        gameId: validateGameId(gameState.gameId),
        playedBy: validatePlayedBy(gameState.playedBy, players.length),
        moveType: validateMoveType(gameState.moveType),
        turn: validateTurn(gameState.turn),
        phase: validatePhase(gameState.phase),

        players,

        deck: gameState.deck ?? [],
        scrap: gameState.scrap ?? [],
        twos: gameState.twos ?? [],
        discardedCards: gameState.discardedCards ?? [],
        fourRevealedCards: gameState.fourRevealedCards ?? [],
        revealedCards: gameState.revealedCards ?? [],

        playedCard: gameState.playedCard ?? null,
        targetCard: gameState.targetCard ?? null,
        oneOff: gameState.oneOff ?? null,
        oneOffTarget: gameState.oneOffTarget ?? null,
        oneOffTargetType: gameState.oneOffTargetType ?? null,
        resolved: gameState.resolved ?? null,
      };

      sails.helpers.gameStates.validateAllCards(gameStateUpdated);

      return exits.success(gameStateUpdated);
    } catch (err) {
      return exits.error(err.message);
    }
  },
};
