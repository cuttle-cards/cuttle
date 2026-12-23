const MoveType = require('../../../utils/MoveType.json');
const GamePhase = require('../../../utils/GamePhase.json');
const { resolveRuleSet } = require('../../../utils/variants');
const PrivateUserFields = require('../../../utils/PrivateUserFields.json');

module.exports = {
  friendlyName: 'Create Socket Events',

  description:
    'Creates one socket event per player (p0State, p1State, ...) plus a spectatorState, each with the ' +
    'information visible from that perspective',

  inputs: {
    game: {
      type: 'ref',
      description: 'Game overview object',
      required: true,
    },
    gameState: {
      type: 'ref',
      description: 'Game state object',
      required: true,
    },
    ruleSet: {
      type: 'ref',
      description: 'Rule set the game is played under; resolved from the game when omitted',
    },
    currentMatch: {
      type: 'ref',
      description:
        'Match returned by finishGame when the move that produced this game state ended the game. Looked up (read-only) when omitted',
      required: false,
    },
  },

  fn: async function ({ game, gameState, ruleSet, currentMatch }, exits) {
    try {
      ruleSet = ruleSet ?? resolveRuleSet(game);

      // The hand and deck cards every player has seen, which stay face up and are shown as public
      const revealedIds = new Set((gameState.revealedCards ?? []).map(({ id }) => id));
      // The pNums of the players who have privately seen each card, e.g. through glasses
      const seenBy = new Map();
      gameState.players.forEach(({ seenCards }, pNum) => {
        (seenCards ?? []).forEach(({ id }) => seenBy.set(id, [ ...(seenBy.get(id) ?? []), pNum ]));
      });

      // Flags a card as public, and lists who has seen it privately. knownBy is left off when nobody
      // has, which is always the case at two players
      const markKnown = (card) => ({
        ...card,
        ...(revealedIds.has(card.id) && { isRevealed: true }),
        ...(seenBy.has(card.id) && { knownBy: seenBy.get(card.id) }),
      });
      // Flags a card as public, without saying who else has seen it
      const markRevealed = (card) => (revealedIds.has(card.id) ? { ...card, isRevealed: true } : card);

      // Combine game and gamestate users, dropping everything private. Spreading a user record
      // copies its raw properties, so customToJSON does not run here and every private field has
      // to be omitted explicitly. seenCards is dropped too: it lists the cards in other players'
      // hands that each player has seen privately. Cards are marked per perspective below
      const players = gameState.players.map(({ seenCards: _seenCards, ...player }, pNum) => {
        return _.omit({ ...game[`p${pNum}`], ...player, pNum }, PrivateUserFields);
      });

      const currentIndex = game.gameStates.findIndex(gs => gs.id === gameState.id);

      const { countPasses, checkGameStateForWin } = sails.helpers.gameStates;
      const numPasses = countPasses(game.gameStates, gameState);
      const victory = checkGameStateForWin(gameState, numPasses, ruleSet);

      // Recording the end of the game is up to the endpoint that made the move, so only read the match here
      if (victory.gameOver) {
        victory.currentMatch = currentMatch ?? await sails.helpers.getGameMatch(game);
      }

      const fullLog = sails.helpers.gameStates.getLog(game);

      // Last Event, and Extra Socket Variables
      const happened = gameState.moveType !== MoveType.FIZZLE;
      let { playedBy } = gameState;

      // A resolve is reported as the one-off's caster's: whoever's turn it was when they cast it. The
      // row before a resolve is the cast or a counter, and nothing changes the turn until the one-off
      // resolves, so that row's turn is the caster's. This row's own turn may already have advanced
      if ( gameState.moveType === MoveType.RESOLVE ) {
        const priorRow = game.gameStates[currentIndex - 1];
        playedBy = priorRow.turn % gameState.players.length;
      }

      const discardedCards = gameState.discardedCards.length ? gameState.discardedCards : null;
      const chosenCard = gameState.moveType === MoveType.RESOLVE_THREE ? gameState.targetCard : null;
      const pNum = playedBy;

      // Include formatted prior gameStates
      const gameStates = game.gameStates.map((priorGameState) => {
        return _.pick(priorGameState, [
          'createdAt',
          'moveType',
          'playedBy',
          'playedCard',
          'targetCard',
          'discardedCards',
          'resolved',
        ]);
      });

      // Fetch list of spectating usernames
      let spectatingUsers = await UserSpectatingGame.find({
        gameSpectated: game.id,
      }).populate('spectator');
      spectatingUsers = spectatingUsers
        .filter(({ activelySpectating }) => activelySpectating === true)
        .map(({ spectator }) => spectator.username);

      // Helper function to create hidden card placeholder
      const createHiddenCard = () => ({ isHidden: true });
      const deckIsEmpty = gameState.deck.length === 0;
      const showHandsOnEmptyDeck = deckIsEmpty && ruleSet.revealHandsOnEmptyDeck;
      // Whether a hand or deck card is face up for viewerPNum: everyone has seen it, or they have privately
      const isVisibleTo = (card, viewerPNum) =>
        revealedIds.has(card.id) || seenBy.get(card.id)?.includes(viewerPNum);

      // The players as viewerPNum sees them: their own hand in full, and other players' hands hidden
      // except for the cards everyone has seen and those the viewer has seen privately. Only the
      // viewer's own hand says who else has seen its cards
      const playersFor = (viewerPNum) => {
        const hasGlassesEight = players[viewerPNum].faceCards?.some(card => card.rank === 8);

        return players.map((player, index) => {
          if (index === viewerPNum) {
            return { ...player, hand: player.hand.map(markKnown) };
          }
          if (hasGlassesEight || showHandsOnEmptyDeck) {
            return { ...player, hand: player.hand.map(markRevealed) };
          }
          return {
            ...player,
            hand: player.hand.map((card) => (isVisibleTo(card, viewerPNum) ? markRevealed(card) : createHiddenCard())),
          };
        });
      };

      // The deck as viewerPNum sees it: hidden except for the cards everyone has seen, those the
      // viewer has seen privately, and the top two while a seven resolves
      const deckFor = (viewerPNum) => {
        const numShown = gameState.phase === GamePhase.RESOLVING_SEVEN ? 2 : 0;

        return gameState.deck.map((card, index) =>
          index < numShown || isVisibleTo(card, viewerPNum) ? markRevealed(card) : createHiddenCard(),
        );
      };

      // Create base socket game object (spectator state)
      const baseSocketGame = {
        players: players.map((player) => ({ ...player, hand: player.hand.map(markKnown) })),
        id: game.id,
        createdAt: game.createdAt,
        updatedAt: gameState.createdAt,
        name: game.name,
        chat: game.chat,
        status: game.status,
        // The rule set the server resolved, so the client never works one out for itself
        ruleSet,
        p0Ready: game.p0Ready,
        p1Ready: game.p1Ready,
        p2Ready: game.p2Ready,
        p0Rematch: game.p0Rematch,
        p1Rematch: game.p1Rematch,
        p2Rematch: game.p2Rematch,
        lock: game.lock,
        lockedAt: game.lockedAt,
        rematchGame: game.rematchGame,
        spectatingUsers,
        isRanked: game.isRanked,
        winner: victory.winner,
        match: victory.currentMatch,
        log: fullLog,
        passes: numPasses,
        turn: gameState.turn,
        phase: gameState.phase,
        // Who may move next; the client reads counter priority from it rather than recomputing it
        activePlayerPNum: sails.helpers.gameStates.getActivePlayerPNum(gameState),
        deck: gameState.deck.map(markRevealed),
        scrap: gameState.scrap,
        twos: gameState.twos,
        resolved: gameState.resolved,
        oneOff: gameState.oneOff,
        oneOffTarget: gameState.oneOffTarget,
        oneOffTargetType: gameState.oneOffTargetType,
        // Who a pending Two, Four or Nine acts on; the four's victim, while it reveals and discards
        oneOffTargetPNum: gameState.oneOffTargetPNum,
        // Both players know which cards a four's victim revealed, so these sit outside the
        // hand-hiding of players[].hand
        fourRevealedCards: gameState.fourRevealedCards ?? [],
        lastEvent: {
          change: gameState.moveType,
          pNum,
          happened,
          // Conditionally included properties if truthy
          ...(gameState.resolved && { oneOff: gameState.resolved }),
          ...(chosenCard && { chosenCard }),
          ...(discardedCards && { discardedCards }),
        },
        gameStates,
      };

      const change = gameState.moveType;

      const baseSocketEvent = {
        change,
        game: baseSocketGame,
        victory,
        happened,
        playedBy,
        pNum,
        // Conditionally included properties if truthy
        ...(gameState.playedCard && { playedCard: gameState.playedCard }),
        ...(gameState.targetCard && { targetCard: gameState.targetCard }),
        ...(gameState.resolved && { oneOff: gameState.resolved }),
        ...(chosenCard && { chosenCard }),
        ...(discardedCards && { discardedCards }),
        activePlayerPNum: sails.helpers.gameStates.getActivePlayerPNum(gameState),
      };

      // Create spectator state (full visibility)
      const spectatorState = { ...baseSocketEvent };

      // Create one state per player (asymmetric visibility)
      const playerStates = Object.fromEntries(players.map((_, pNum) => [
        `p${pNum}State`,
        {
          ...baseSocketEvent,
          game: {
            ...baseSocketGame,
            players: playersFor(pNum),
            deck: deckFor(pNum),
          },
        },
      ]));

      if (victory.gameOver) {
        sails.sockets.blast('gameFinished', { gameId: game.id });
      }

      return exits.success({
        ...playerStates,
        spectatorState,
      });
    } catch (err) {
      return exits.error(`Error emitting socket: ${err.message}`);
    }
  },
};
