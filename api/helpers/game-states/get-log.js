const MoveType = require('../../../utils/MoveType.json');
const GamePhase = require('../../../utils/GamePhase.json');
const { getCardName } = require('../../../utils/game-utils');
const { seatsOf } = require('../../../utils/variants');
const { game: gameText } = require('../../../src/translations/en.json');

module.exports = {
  friendlyName: 'Get Game Log Messages',

  description: 'Return a game log based on game moves played',

  inputs: {
    game: {
      type: 'ref',
      description: 'Game object, with populated .gameStates',
      required: true,
    },
  },
  sync: true,

  fn: function ({ game }, exits) {
    const { convertStrToCard } = sails.helpers.gameStates;
    const pNums = seatsOf(game);
    const cardIdOf = (card) => (card ? convertStrToCard(card).id : null);

    // A field column records control, so the column a card sits in is its controller. The targeting
    // move has already moved the card, so it is found in the previous row
    const previousController = (card, i) => {
      const id = cardIdOf(card);
      const previousRow = game.gameStates[i - 1];
      if (!id || !previousRow) {
        return null;
      }
      return pNums.find((pNum) =>
        [ `p${pNum}Points`, `p${pNum}FaceCards` ].some((column) =>
          (previousRow[column] ?? []).some((rowCard) => cardIdOf(rowCard) === id),
        ),
      ) ?? null;
    };

    // The pNum of the player a move targets. A card target is the controller of that card in the
    // previous row; a counter's target is the card it answers, found on the row that played it (an
    // intervening decline names itself instead). oneOffTargetPNum then covers the Four, whose target
    // is a hand, and is read only when no target card names one
    const targetPNumOf = (row, i) => {
      const targetId = cardIdOf(row.targetCard);
      if (targetId) {
        const controller = previousController(row.targetCard, i);
        if (controller !== null) {
          return controller;
        }
        for (let j = i - 1; j >= 0; j -= 1) {
          const priorRow = game.gameStates[j];
          if (cardIdOf(priorRow.playedCard) === targetId || cardIdOf(priorRow.oneOff) === targetId) {
            return priorRow.playedBy;
          }
        }
      }
      return row.oneOffTargetPNum ?? null;
    };

    const getMessage = (row, i) => {
      const { moveType, playedCard, targetCard, resolved, deck, discardedCards } = row;

      const getFullCardName = (card) => {
        const cardObject = convertStrToCard(card);
        return getCardName(cardObject);
      };

      const player = game[`p${row.playedBy}`]?.username;
      const opponent = game[`p${(row.playedBy + 1) % pNums.length}`]?.username;
      const targetPNum = targetPNumOf(row, i);
      const target = targetPNum === null ? opponent : game[`p${targetPNum}`]?.username;

      const playedCardName = playedCard ? getFullCardName(playedCard) : null;
      const playedCardObj = playedCard ? convertStrToCard(playedCard) : null;
      const targetCardName = targetCard ? getFullCardName(targetCard) : null;
      const resolvedCardName = resolved ? getFullCardName(resolved) : null;

      // Lists card names as "the A", "the A and the B", or "the A, the B, and the C"
      const listCardNames = (cards) => {
        const names = cards.map((card) => `the ${getFullCardName(card)}`);
        if (names.length <= 2) {
          return names.join(' and ');
        }
        return `${names.slice(0, -1).join(', ')}, and ${names.at(-1)}`;
      };

      // The player a joker stole from: whoever controlled its stack before it landed on top, i.e. the
      // owner of the stealer beneath it, or of the base when there is none. The column records every
      // owner in a stack but the top stealer's, so this row alone says who it was
      const getJokerVictim = () => {
        const jokerId = playedCardObj.id;
        const stack = [ ...row[`p${row.playedBy}Points`], ...row[`p${row.playedBy}FaceCards`] ]
          .map((card) => convertStrToCard(card))
          .find(({ attachments }) => attachments.at(-1)?.id === jokerId);
        const victim = stack?.attachments.at(-2)?.owner ?? stack?.owner;
        return game[`p${victim}`]?.username;
      };

      const getResolveFiveMessage = () => {
        const previousRow = game.gameStates[i - 1] ?? null;
        let amountOfCardsDrawn =
          row[`p${row.playedBy}Hand`]?.length - previousRow[`p${row.playedBy}Hand`]?.length;
        amountOfCardsDrawn += row.discardedCards.length; // account for discarded cards in num drawn

        return amountOfCardsDrawn === 1 ? `drew 1 card` : `drew ${amountOfCardsDrawn} cards`;
      };

      switch (moveType) {
        case MoveType.DEAL:
          return `${player} dealt; ${opponent} will go first`;
        case MoveType.DRAW:
          return `${player} drew a card.`;

        case MoveType.POINTS:
          return `${player} played the ${playedCardName} for points.`;

        case MoveType.SCUTTLE:
          return `${player} scuttled ${target}'s ${targetCardName} 
        with the ${playedCardName}.`;

        case MoveType.FACE_CARD:
          return `${player} played the ${playedCardName}${
            playedCardObj.rank === 8 ? ' as a glasses eight.' : '.'
          }`;

        case MoveType.JACK:
          return `${player} stole ${target}'s ${targetCardName} with the ${playedCardName}.`;

        case MoveType.JOKER:
          return `${player} stole ${getJokerVictim()}'s ${targetCardName} with the ${playedCardName}.`;

        case MoveType.ONE_OFF: {
          const effect = gameText.moves.effects[playedCardObj.rank];
          let log = `${player} played the ${playedCardName} as a one-off to ${effect}`;
          if (targetCardName) {
            log += `, targeting the ${targetCardName}.`;
          } else {
            log += '.';
          }
          return log;
        }

        case MoveType.COUNTER:
          return `${player} played the ${playedCardName} to counter ${target}'s ${targetCardName}.`;

        case MoveType.DECLINE_COUNTER:
          return `${player} declined to counter.`;

        case MoveType.FIZZLE:
          return `The ${getFullCardName(
            resolved,
          )} is countered, and all cards played this turn are scrapped.`;

        case MoveType.RESOLVE:
          switch (convertStrToCard(resolved).rank) {
            case 1:
              return `The ${resolvedCardName} one-off resolves; all point cards are scrapped.`;
            case 2:
              return `The ${resolvedCardName} resolves; the ${targetCardName} is scrapped.`;
            case 3:
              return `The ${resolvedCardName} one-off resolves; ${opponent} will draw one card of their choice from the Scrap pile.`;
            case 4: {
              // The four awaits its victim's reveal, or its player's choice from a revealed hand of three
              if (row.phase === GamePhase.RESOLVING_FOUR_REVEAL) {
                return `The ${resolvedCardName} one-off resolves; ${player} must reveal three cards from their hand.`;
              }
              if (row.phase === GamePhase.RESOLVING_FOUR_DISCARD) {
                return `The ${resolvedCardName} one-off resolves, revealing ${player}'s whole hand: ${listCardNames(
                  row.fourRevealedCards,
                )}.`;
              }
              // Legacy rows (rules < 3.0.0) always entered the RESOLVING_FOUR phase and deferred the
              // discard to a separate resolveFour move, so the cards are named on that row instead
              if (row.phase === GamePhase.RESOLVING_FOUR) {
                return `The ${resolvedCardName} one-off resolves; ${player} must discard two cards.`;
              }
              if (!discardedCards?.length) {
                return `The ${resolvedCardName} one-off resolves; ${player} has no cards to discard.`;
              }
              // Rules 3.x discarded two cards at random; from 4.0.0 only a hand too small to choose
              // from is discarded on resolution, and it is discarded whole
              const discardedAtRandom = parseInt(game.rulesVersion, 10) === 3;
              return `The ${resolvedCardName} one-off resolves, discarding ${listCardNames(discardedCards)}${
                discardedAtRandom ? ' at random' : ''
              } from ${player}'s hand.`;
            }
            case 5:
              return `The ${resolvedCardName} one-off resolves; ${opponent} must discard 1 card, and will draw up to 3.`;
            case 6:
              return `The ${resolvedCardName} one-off resolves; all Royals and Glasses are scrapped.`;

            case 7:
              if (deck.length < 2) {
                return `The ${resolvedCardName} one-off resolves. They will play the ${getFullCardName(
                  deck[0],
                )} as it is the last card in the deck.`;
              }
              return `The ${resolvedCardName} one-off resolves; they will play one card from the top two in the deck. Top two cards are the ${getFullCardName(
                deck[0],
              )} and ${getFullCardName(deck[1])}.`;

            case 9:
              return `The ${resolvedCardName} one-off resolves, putting the ${targetCardName} on top of the deck.`;
          }
          break;

        case MoveType.RESOLVE_THREE:
          return `${player} took the ${targetCardName} from the Scrap pile to their hand.`;

        case MoveType.RESOLVE_FOUR:
          return `${player} discarded the ${getFullCardName(discardedCards[0])} ${
            discardedCards.length > 1 ? `and the ${getFullCardName(discardedCards[1])}.` : '.'
          }`;

        case MoveType.REVEAL_FOUR:
          return `${player} revealed ${listCardNames(row.fourRevealedCards)}.`;

        case MoveType.DISCARD_FOUR:
          return `${player} chose ${listCardNames(discardedCards)} for ${target} to discard.`;

        case MoveType.DISCARD_TO_HAND_LIMIT: {
          const names = discardedCards.map(getFullCardName);
          let cardList;
          if (names.length === 1) {
            cardList = `the ${names[0]}`;
          } else if (names.length === 2) {
            cardList = `the ${names[0]} and ${names[1]}`;
          } else {
            const allButLast = [ `the ${names[0]}`, ...names.slice(1, -1) ].join(', ');
            cardList = `${allButLast}, and ${names[names.length - 1]}`;
          }
          return `${player} discarded ${cardList} to the hand limit.`;
        }

        case MoveType.RESOLVE_FIVE:
          if (discardedCards.length) {
            return `${player} discarded the ${getFullCardName(
              discardedCards[0],
            )} and ${getResolveFiveMessage()}`;
          }
          return `${player} skipped discarding (empty hand) and ${getResolveFiveMessage()}`;

        case MoveType.SEVEN_POINTS:
          return `${player} played the ${playedCardName} from the top of the deck for points.`;

        case MoveType.SEVEN_SCUTTLE:
          return `${player} scuttled ${target}'s ${targetCardName} with the ${playedCardName} from the top of the deck.`;

        case MoveType.SEVEN_FACE_CARD:
          return `${player} played the ${playedCardName} from the top of the deck${
            playedCardObj.rank === 8 ? ' as a Glasses eight.' : '.'
          }`;

        case MoveType.SEVEN_JACK:
          if (!targetCard) {
            return `${player} scrapped ${playedCardName}, since there are no point cards to steal on ${target}'s field.`;
          }
          return `${player} stole ${target}'s ${targetCardName} with the ${playedCardName} from the top of the deck.`;

        case MoveType.SEVEN_JOKER:
          return `${player} stole ${getJokerVictim()}'s ${targetCardName} with the ${playedCardName} from the top of the deck.`;

        case MoveType.SEVEN_DISCARD:
          return `${player} discarded the ${playedCardName} since neither of the top two cards could be played.`;

        case MoveType.SEVEN_ONE_OFF: {
          const effect = gameText.moves.effects[playedCardObj.rank];
          if (targetCardName) {
            return `${player} played the ${playedCardName} from the top of the deck as a one-off to ${effect}, targeting the ${targetCardName}.`;
          }
          return `${player} played the ${playedCardName} from the top of the deck as a one-off to ${effect}.`;
        }

        case MoveType.PASS:
          return `${player} passed.`;

        case MoveType.CONCEDE:
          return `${player} conceded`;

        case MoveType.STALEMATE_REQUEST:
          return `${player} requested a stalemate`;

        case MoveType.STALEMATE_ACCEPT:
          return `${player} accepted ${opponent}'s offer for a stalemate`;

        case MoveType.STALEMATE_REJECT:
          return `${player} rejected ${opponent}'s offer for a stalemate`;

        case MoveType.LOADFIXTURE:
          return `${player} set the game into a custom state of their choosing`;
      }
    };

    const fullLog = game.gameStates.map((row, i) => {
      return getMessage(row, i);
    });
    return exits.success(fullLog);
  },
};
