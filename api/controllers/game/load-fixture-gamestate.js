const MoveType = require('../../../utils/MoveType.json');
const GamePhase = require('../../../utils/GamePhase.json');
const DeckIds = require('../../../utils/DeckIds.json');
const { targetsPlayer } = require('../../../utils/variants');

module.exports = async function (req, res) {
  try {
    const game = await Game.findOne({ id: req.params.gameId })
      .populate('gameStates')
      .populate('p0')
      .populate('p1');

    const { publishGameState, saveGamestate, unpackGamestate, convertStrToCard } = sails.helpers.gameStates;

    const {
      p0Hand,
      p0Points,
      p0FaceCards,
      p1Hand,
      p1Points,
      p1FaceCards,
      topCard = null,
      secondCard = null,
      scrap = [],
      deck,
      // Overrides so tests can stage states no live move can produce anymore -- notably the
      // legacy RESOLVING_FOUR phase, which stored games still hold and replay.
      phase = GamePhase.MAIN,
      turn = 0,
      resolved = null,
      oneOff = null,
      // Cards both players have already seen, so tests can stage them without replaying the reveal
      revealedCards = [],
    } = req.body;

    const allFixtureCards = new Set(Object.values(req.body).flat()
      .map(({ id }) => id));

    const unusedCards = _.shuffle(
      DeckIds.filter((id) => !allFixtureCards.has(id)).map((id) =>
        convertStrToCard(id),
      )
    );

    const populatedDeck = deck ?? unusedCards ;
    const populatedScrap = deck ? [ ...scrap , ...unusedCards ] : scrap;

    if (secondCard) {
      populatedDeck.unshift(secondCard);
    }
    if (topCard) {
      populatedDeck.unshift(topCard);
    }

    let gameState = {
      players: [
        {
          hand: p0Hand,
          points: p0Points,
          faceCards: p0FaceCards,
        },
        {
          hand: p1Hand,
          points: p1Points,
          faceCards: p1FaceCards,
        },
      ],
      deck: populatedDeck,
      scrap: populatedScrap,
      twos: [],
      discardedCards: [],
      fourRevealedCards: [],
      revealedCards,
      oneOff,
      oneOffTarget: null,
      // A staged Two, Four or Nine targets the opponent of the player whose turn it is
      oneOffTargetPNum: oneOff && targetsPlayer(oneOff) ? (turn + 1) % 2 : null,
      resolved,
      playedCard: null,
      gameId: game.id,
      playedBy: 0,
      moveType: MoveType.LOADFIXTURE,
      turn,
      phase,
      targetCard: null,
    };

    const gameStateRow = await saveGamestate(gameState);
    gameState = unpackGamestate(gameStateRow);
    // add newest GameStateRow to game in memory instead of re-querying
    game.gameStates.push(gameStateRow);
    await publishGameState(game, gameState);

    return res.ok(gameState);
  } catch (err) {
    return res.badRequest(err);
  }
};
