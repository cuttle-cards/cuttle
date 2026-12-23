const MoveType = require('../../../utils/MoveType.json');
const GamePhase = require('../../../utils/GamePhase.json');
const { seatsOf, targetsPlayer, soleOpponentPNum, resolveRuleSet } = require('../../../utils/variants');

module.exports = async function (req, res) {
  try {
    const game = await Game.findOne({ id: req.params.gameId })
      .populate('gameStates')
      .populate('p0')
      .populate('p1')
      .populate('p2');

    const { publishGameState, saveGamestate, unpackGamestate, convertStrToCard } = sails.helpers.gameStates;

    // Each seat's cards come as p<n>Hand, p<n>Points, p<n>FaceCards and p<n>SeenCards. Cards for a
    // seat the game doesn't have would silently drop out of the deal, so they are refused
    const seats = seatsOf(game);
    const unseatedField = Object.keys(req.body).find((key) => {
      const match = key.match(/^p(\d+)[A-Z]/);
      return match && !seats.includes(Number(match[1]));
    });
    if (unseatedField) {
      return res.badRequest({ message: `${unseatedField} is for a seat this ${seats.length}-player game doesn't have` });
    }

    const {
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
      // Who a staged Two, Four or Nine targets. Defaults to the sole opponent of the player whose turn
      // it is, so three-player fixtures that stage one must name it
      oneOffTargetPNum = null,
    } = req.body;

    // Seen cards name cards that are somewhere else, so they don't take a card out of the deck. The
    // stealers stacked on a field card do
    const allFixtureCards = new Set(Object.entries(req.body)
      .filter(([ key ]) => !key.endsWith('SeenCards'))
      .flatMap(([ , cards ]) => cards)
      .flatMap((card) => [ card, ...(card?.attachments ?? []) ])
      .map(({ id }) => id));

    const ruleSet = resolveRuleSet(game);
    const unusedCards = _.shuffle(
      ruleSet.deckIds.filter((id) => !allFixtureCards.has(id)).map((id) =>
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

    const players = seats.map((pNum) => ({
      hand: req.body[`p${pNum}Hand`],
      points: req.body[`p${pNum}Points`],
      faceCards: req.body[`p${pNum}FaceCards`],
      seenCards: req.body[`p${pNum}SeenCards`],
    }));

    let gameState = {
      players,
      deck: populatedDeck,
      scrap: populatedScrap,
      twos: [],
      discardedCards: [],
      fourRevealedCards: [],
      revealedCards,
      oneOff,
      oneOffTarget: null,
      oneOffTargetPNum:
        oneOff && targetsPlayer(oneOff)
          ? oneOffTargetPNum ?? soleOpponentPNum({ players }, turn % players.length)
          : null,
      resolved,
      playedCard: null,
      gameId: game.id,
      // Counter priority is read from the last mover, which for a staged pending one-off is its caster
      playedBy: phase === GamePhase.COUNTERING ? turn % players.length : 0,
      moveType: MoveType.LOADFIXTURE,
      turn,
      phase,
      targetCard: null,
    };

    const gameStateRow = await saveGamestate(gameState, ruleSet);
    gameState = unpackGamestate(gameStateRow, ruleSet);
    // add newest GameStateRow to game in memory instead of re-querying
    game.gameStates.push(gameStateRow);
    await publishGameState(game, gameState, ruleSet);

    return res.ok(gameState);
  } catch (err) {
    // Helper errors serialize without their message, so send it explicitly
    const message = err?.raw?.message ?? err?.message ?? err;
    return res.badRequest({ message });
  }
};
