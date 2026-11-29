const GamePhase = require('../../../utils/GamePhase.json');
const { ruleSetFor, opponentsOf } = require('../../../utils/variants');

module.exports = {
  friendlyName: 'Update revealed cards',

  description:
    'Returns the GameState resulting from a move, with revealedCards set to every card in a hand or the deck ' +
    'that every player has seen, and each player\'s seenCards set to the cards in other players\' hands or the ' +
    'deck that only they have seen',

  extendedDescription:
    'Cards stay revealed until they leave the hands and deck, and are revealed again if they come back by a ' +
    'public route. Glasses are the only private reveal: they show their controller every other player\'s hand. ' +
    'A card every other player has seen is promoted to revealedCards, so at two players seenCards stays empty. ' +
    'Both lists are rebuilt from previousState and the cards\' locations, never read from nextState, so a ' +
    'client can\'t mark cards as revealed. See "Private glasses" in docs/three-player-cuttle.md.',

  inputs: {
    previousState: {
      type: 'ref',
      description: 'The latest saved GameState, before the move',
      required: true,
    },
    nextState: {
      type: 'ref',
      description: 'The GameState returned by the move\'s execute() helper',
      required: true,
    },
    ruleSet: {
      type: 'ref',
      description: 'Rule set the game is played under; defaults to the standard two-player rules',
    },
  },
  sync: true,
  fn: ({ previousState, nextState, ruleSet }, exits) => {
    const { revealHandsOnEmptyDeck } = ruleSetFor(nextState, ruleSet);
    const { players, deck } = nextState;

    const revealedIds = new Set((previousState.revealedCards ?? []).map(({ id }) => id));
    const reveal = (cards) => cards.forEach(({ id }) => revealedIds.add(id));
    // The cards each player has seen that the others haven't
    const seenIds = players.map(
      (_, pNum) => new Set((previousState.players[pNum]?.seenCards ?? []).map(({ id }) => id)),
    );

    const hiddenCards = [ ...players.flatMap(({ hand }) => hand), ...deck ];

    // A card that moves from the field or scrap into a hand or the deck was seen on its way there,
    // e.g. picked from the scrap with a three or returned to the deck with a nine
    const publicIds = new Set([
      ...previousState.players.flatMap(({ points, faceCards }) => [
        ...points.flatMap((card) => [ card, ...(card.attachments ?? []) ]),
        ...faceCards,
      ]),
      ...previousState.scrap,
      ...previousState.twos,
      ...(previousState.oneOff ? [ previousState.oneOff ] : []),
    ].map(({ id }) => id));
    reveal(hiddenCards.filter(({ id }) => publicIds.has(id)));

    // A seven shows every player the top two cards of the deck
    if (nextState.phase === GamePhase.RESOLVING_SEVEN) {
      reveal(deck.slice(0, 2));
    }

    // Every player sees the cards a four's victim reveals. Only revealFour, resolving a four, and concede
    // can leave the game in this phase, and each sets fourRevealedCards itself
    if (nextState.phase === GamePhase.RESOLVING_FOUR_DISCARD) {
      reveal(nextState.fourRevealedCards ?? []);
    }

    // Every hand is shown once the deck runs out, in variants that reveal them
    if (revealHandsOnEmptyDeck && !deck.length) {
      reveal(players.flatMap(({ hand }) => hand));
    }

    // Glasses show their controller every other player's hand, including cards drawn while they are in play
    players.forEach(({ faceCards }, pNum) => {
      if (faceCards.some(({ rank }) => rank === 8)) {
        opponentsOf(nextState, pNum).forEach((opponentPNum) => {
          players[opponentPNum].hand.forEach(({ id }) => seenIds[pNum].add(id));
        });
      }
    });

    // A card every player but its holder has seen is public. At two players that is every card glasses show
    const holders = new Map(players.flatMap(({ hand }, pNum) => hand.map(({ id }) => [ id, pNum ])));
    hiddenCards.forEach(({ id }) => {
      const holder = holders.get(id);
      if (seenIds.every((seen, pNum) => pNum === holder || seen.has(id))) {
        revealedIds.add(id);
      }
    });

    // Drop cards that have since left the hands and deck, e.g. by being played or discarded
    const revealedCards = hiddenCards.filter(({ id }) => revealedIds.has(id));
    const updatedPlayers = players.map((player, pNum) => ({
      ...player,
      seenCards: hiddenCards.filter(({ id }) => seenIds[pNum].has(id) && !revealedIds.has(id)),
    }));

    return exits.success({ ...nextState, players: updatedPlayers, revealedCards });
  },
};
