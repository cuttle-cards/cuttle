const MoveType = require('../../../../utils/MoveType.json');
const GamePhase = require('../../../../utils/GamePhase.json');
const { pointsToWin, soleOpponentPNum } = require('../../../../utils/variants');

const DEFAULT_MODEL = 'qwen3.5:2b';
const DEFAULT_TIMEOUT_MS = 15000;

// GamePhase is a value->name lookup in reverse, for naming the phase in the prompt
const PHASE_NAMES = Object.fromEntries(Object.entries(GamePhase).map(([ name, value ]) => [ value, name ]));

// Cards are named by their two-character id ('AS', 'TS', 'XR') throughout the prompt: it is the
// same identifier the game stores, and it costs a single token where 'Ace of Spades' costs four.
const RULES = `You are playing Cuttle, a two-player card game. Cards are written as rank+suit,
e.g. AS = Ace of Spades, TH = Ten of Hearts, XR = Red Joker.

How to win: be the first to reach the point total listed in the state below. Points come only
from number cards (A-10) played face up for points; their rank is their value. Each King you
control lowers the total you need.

On your turn you may do exactly one of:
- Draw a card.
- Play a number card (A-10) for points.
- Play a King, Queen or Eight as a royal. Kings lower your target. A Queen protects your cards
  from being targeted. An Eight lets you see the opponent's hand.
- Scuttle: discard an opponent's point card using a higher number card (ties broken by suit).
  Both cards go to the scrap.
- Play a Jack onto an opponent's point card to steal it.
- Play a number card as a one-off for its effect, then it is scrapped:
  A scraps every point card. 2 destroys a royal or counters a one-off. 3 takes a card from the
  scrap. 4 makes the opponent discard two. 5 discards a card and draws. 6 scraps every royal.
  7 plays the top card of the deck immediately. 9 returns a card to its owner's hand.
- Pass (only once the deck is empty). Three passes in a row ends the game in a draw.

A one-off can be countered with a 2, which can itself be countered with another 2.

Pick the single strongest move for your position. Answer only with its index.`;

/** The ids of a list that may hold card objects or raw id strings */
const cardIds = (cards) => (cards ?? []).map((card) => card?.id ?? card).join(' ');

/** One card's id, from whichever of the move's fields carries it */
const idOf = (card, fallbackId) => card?.id ?? fallbackId ?? '?';

/**
 * A one-line, human-readable description of the move that produced this state.
 *
 * Every move helper but `concede` (which getLegalMoves excludes) spreads the requested move
 * into the state it returns, so the state itself carries moveType, cardId, targetId and the
 * rest. Nothing extra needs to be threaded through from getLegalMoves.
 */
const describeMove = (state) => {
  const { moveType, playedCard, cardId, targetCard, targetId, targetPNum } = state;
  const card = idOf(playedCard, cardId);
  const target = idOf(targetCard, targetId);
  const discarded = cardIds(state.discardedCards);
  const revealed = cardIds(state.fourRevealedCards);

  switch (moveType) {
    case MoveType.DRAW:
      return 'draw a card';
    case MoveType.POINTS:
      return `play ${card} for points`;
    case MoveType.SCUTTLE:
      return `scuttle their ${target} with ${card}`;
    case MoveType.FACE_CARD:
      return `play ${card} as a royal`;
    case MoveType.JACK:
      return `steal their ${target} with jack ${card}`;
    case MoveType.JOKER:
      return `steal their royal ${target} with joker ${card}`;
    case MoveType.ONE_OFF:
      if (target !== '?') {
        return `play ${card} as a one-off, targeting ${target}`;
      }
      return targetPNum === undefined
        ? `play ${card} as a one-off`
        : `play ${card} as a one-off against p${targetPNum}`;
    case MoveType.COUNTER:
      return `counter with ${card}`;
    case MoveType.DECLINE_COUNTER:
      return 'decline to counter';
    case MoveType.RESOLVE:
      return 'let the one-off resolve';
    case MoveType.RESOLVE_THREE:
      return `take ${card} from the scrap`;
    case MoveType.RESOLVE_FIVE:
      return cardId ? `discard ${card}, then draw` : 'draw (no card to discard)';
    case MoveType.REVEAL_FOUR:
      return `reveal ${revealed}`;
    case MoveType.DISCARD_FOUR:
      return `make them discard ${discarded}`;
    case MoveType.DISCARD_TO_HAND_LIMIT:
      return `discard ${discarded}`;
    case MoveType.SEVEN_POINTS:
      return `play ${card} off the deck for points`;
    case MoveType.SEVEN_SCUTTLE:
      return `scuttle their ${target} with ${card} off the deck`;
    case MoveType.SEVEN_FACE_CARD:
      return `play ${card} off the deck as a royal`;
    case MoveType.SEVEN_JACK:
      return `steal their ${target} with jack ${card} off the deck`;
    case MoveType.SEVEN_JOKER:
      return `steal their royal ${target} with joker ${card} off the deck`;
    case MoveType.SEVEN_DISCARD:
      return `discard ${card} off the deck`;
    case MoveType.SEVEN_ONE_OFF:
      return target !== '?'
        ? `play ${card} off the deck as a one-off, targeting ${target}`
        : `play ${card} off the deck as a one-off`;
    case MoveType.PASS:
      return 'pass';
    case MoveType.STALEMATE_REJECT:
      return 'refuse the draw';
    default:
      return moveType;
  }
};

/** The board as the AI sees it */
const describeState = (currentState, playedBy, ruleSet) => {
  const opponentPNum = soleOpponentPNum(currentState, playedBy);
  if (opponentPNum === null) {
    throw new Error('The AI only plays two-player games');
  }
  const me = currentState.players[playedBy];
  const them = currentState.players[opponentPNum];

  const pointTotal = (player) => player.points.reduce((total, card) => total + card.rank, 0);
  const kings = (player) => player.faceCards.filter((card) => card.rank === 13).length;
  const points = (player) =>
    player.points.map((card) => `${card.id}(${card.rank})`).join(' ') || 'none';
  const royals = (player) => cardIds(player.faceCards) || 'none';

  const lines = [
    `Turn ${currentState.turn}, phase ${PHASE_NAMES[currentState.phase] ?? currentState.phase}.`,
    '',
    `YOUR hand (${me.hand.length}): ${cardIds(me.hand) || 'empty'}`,
    `YOUR points: ${points(me)}  = ${pointTotal(me)} pts`,
    `YOUR royals: ${royals(me)}`,
    `You win at ${pointsToWin(ruleSet, kings(me))} points.`,
    '',
    `THEIR hand: ${them.hand.length} cards`,
    `THEIR points: ${points(them)}  = ${pointTotal(them)} pts`,
    `THEIR royals: ${royals(them)}`,
    `They win at ${pointsToWin(ruleSet, kings(them))} points.`,
    '',
    `Deck: ${currentState.deck.length} cards. Scrap: ${currentState.scrap.length} cards.`,
  ];

  if (currentState.oneOff) {
    const target = currentState.oneOffTarget ? `, targeting ${currentState.oneOffTarget.id}` : '';
    const twos = currentState.twos?.length ? ` Countered by: ${cardIds(currentState.twos)}.` : '';
    lines.push('', `Pending one-off: ${currentState.oneOff.id}${target}.${twos}`);
  }

  return lines.join('\n');
};

module.exports = {
  friendlyName: 'Choose move with LLM',

  description: 'Asks a local LLM (Ollama) to pick one of the supplied legal moves',

  extendedDescription:
    'Returns the index of the chosen move, never the move itself, so the caller can only ever ' +
    'act on a state getLegalMoves already produced and validated. Throws on any transport, ' +
    'parsing or range problem; chooseAiMove treats a throw as "fall back to minimax".',

  inputs: {
    currentState: {
      type: 'ref',
      description: 'Object containing the current game state',
      required: true,
    },
    legalMoves: {
      type: 'ref',
      description: 'List of legal next GameStates, as returned by getLegalMoves',
      required: true,
    },
    playedBy: {
      type: 'number',
      description: 'Player number of the player making the move',
      required: true,
    },
    ruleSet: {
      type: 'ref',
      description: 'Rule set the game is played under, resolved from the game (see resolveRuleSet)',
      required: true,
    },
  },

  fn: async ({ currentState, legalMoves, playedBy, ruleSet }, exits) => {
    try {
      const baseUrl = process.env.CUTTLE_AI_LLM_URL;
      const model = process.env.CUTTLE_AI_LLM_MODEL || DEFAULT_MODEL;
      const timeoutMs = Number(process.env.CUTTLE_AI_LLM_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS;

      if (!baseUrl) {
        throw new Error('CUTTLE_AI_LLM_URL is not set');
      }

      const moveList = legalMoves.map((state, i) => `${i}: ${describeMove(state)}`).join('\n');
      const prompt = `${describeState(currentState, playedBy, ruleSet)}\n\nLegal moves:\n${moveList}`;

      const url = `${baseUrl.replace(/\/$/, '')}/api/chat`;
      sails.log.info(`[ai:llm] POST ${url} model=${model} timeout=${timeoutMs}ms moves=${legalMoves.length}`);
      sails.log.debug(`[ai:llm] prompt:\n${prompt}`);
      const startedAt = Date.now();

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify({
          model,
          stream: false,
          // These models can think, but deliberation costs hundreds of tokens and the whole call
          // has to finish inside the game lock -- see the note on keep_alive below
          think: false,
          // Pin the model in the server's memory. A cold load of a few GB takes far longer than
          // the 30s staleness timeout in lockGame, so an unloaded model loses the lock mid-move
          keep_alive: -1,
          // A bare index and nothing else. Asking the model to explain itself is what makes this
          // slow: the explanation is hundreds of tokens, and generation is the only slow part
          format: {
            type: 'object',
            properties: { moveIndex: { type: 'integer' } },
            required: [ 'moveIndex' ],
          },
          options: { temperature: 0.7, num_predict: 16 },
          messages: [
            { role: 'system', content: RULES },
            { role: 'user', content: prompt },
          ],
        }),
      });

      if (!response.ok) {
        throw new Error(`Ollama responded ${response.status} ${response.statusText}`);
      }

      const body = await response.json();
      const content = body?.message?.content;
      sails.log.info(
        `[ai:llm] replied in ${Date.now() - startedAt}ms ` +
        `(load ${Math.round((body?.load_duration ?? 0) / 1e6)}ms, ` +
        `gen ${Math.round((body?.eval_duration ?? 0) / 1e6)}ms, ` +
        `${body?.eval_count ?? 0} tokens): ${JSON.stringify(content)}`,
      );
      if (!content) {
        throw new Error('Ollama response had no message content');
      }

      const { moveIndex } = JSON.parse(content);
      if (!Number.isInteger(moveIndex) || moveIndex < 0 || moveIndex >= legalMoves.length) {
        throw new Error(`LLM chose out-of-range move index ${moveIndex} of ${legalMoves.length}`);
      }

      return exits.success(moveIndex);
    } catch (err) {
      return exits.error(err);
    }
  },
};
