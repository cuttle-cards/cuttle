const GameStatus = require('../../../utils/GameStatus.json');
const MoveType = require('../../../utils/MoveType.json');
const GamePhase = require('../../../utils/GamePhase.json');
const { resolveRuleSet } = require('../../../utils/variants');

module.exports = {
  friendlyName: 'Deal Cards',

  description:
    'Creates initial GameStateRow for specified game, dealing from the rule set\'s deck as its deal says (5 for p0 and 6 for p1 in standard, 5 each in cutthroat). Errors if Game has previous game or incorrect status.',

  inputs: {
    game: {
      type: 'ref',
      description: 'Game record to be initialized with first GameState',
      extendedDescription: 'Game is expected to have populated collection of .gameStates',
      required: true,
    },
  },

  fn: async ({ game }, exits) => {
    try {
      if (game.status !== GameStatus.STARTED) {
        return exits.error({ message: 'lobby.error.gamestatus' });
      }

      if (!game.gameStates) {
        return exits.error({ message: 'lobby.error.noGameStates' });
      }

      if (game.gameStates.length) {
        return exits.error({ message: 'lobby.error.alreadyDealt' });
      }

      const ruleSet = resolveRuleSet(game);
      const deck = _.shuffle(ruleSet.deckIds.map((cardId) => sails.helpers.gameStates.convertStrToCard(cardId)));

      const players = ruleSet.deal.map((handSize) => ({
        hand: deck.splice(0, handSize),
        points: [],
        faceCards: [],
      }));

      const newGameState = {
        gameId: game.id,
        moveType: MoveType.DEAL,
        turn: 0,
        phase: GamePhase.MAIN,
        players,
        deck,
        scrap: [],
        twos: [],
        // The last seat "deals", so play starts to the dealer's left, with p0
        playedBy: players.length - 1,
        playedCard: null,
        targetCard: null,
        discardedCards: [],
        fourRevealedCards: [],
        revealedCards: [],
        oneOff: null,
        oneOffTarget: null,
        oneOffTargetPNum: null,
        resolving: null,
      };

      const { saveGamestate, publishGameState } = sails.helpers.gameStates;
      const gameStateRow = await saveGamestate(newGameState, ruleSet);
      game.gameStates.push(gameStateRow);
      await publishGameState(game, newGameState, ruleSet);

      return exits.success(newGameState);
    } catch (err) {
      return exits.error(err);
    }
  },
};
