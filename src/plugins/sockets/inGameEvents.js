import GameStatus from '../../../utils/GameStatus.json';
import { useGameStore } from '@/stores/game';
import { useGameHistoryStore } from '@/stores/gameHistory';
import { useSnackbarStore } from '_/src/stores/snackbar';
import router from '@/router.js';
import { ROUTE_NAME_GAME, ROUTE_NAME_SPECTATE, ROUTE_NAME_LOBBY } from '@/router';
import SocketEvent from '_/types/SocketEvent';
import { sleep } from '@/util/sleep';

/**
 * Handles socket updates of game data.
 *
 * `fromSocket` marks an event the server pushed at us, as opposed to the response to a state we
 * asked for. Only pushed events can land on a spectator who has paused behind the live edge, and
 * only those get held back -- a navigation or a reconnect must always render what it fetched.
 */
// Who else is watching has nothing to do with which state a spectator is looking at, and these
// events carry no game payload, so holding them would drop them rather than defer them
const SPECTATOR_LIST_EVENTS = [ SocketEvent.SPECTATOR_JOINED, SocketEvent.SPECTATOR_LEFT ];

export async function handleInGameEvents(evData, newRoute = null, { fromSocket = false } = {}) {
  const gameStore = useGameStore();
  const gameHistoryStore = useGameHistoryStore();
  const snackbarStore = useSnackbarStore();
  const targetRoute = newRoute ?? router.currentRoute.value;

  const { gameId: urlGameId } = targetRoute.params;
  const eventGameId = evData.game?.id ?? evData.gameId;
  const isSpectating = targetRoute.name === ROUTE_NAME_SPECTATE;
  // No-op if the event's gameId doesn't match the url
  if (
    ![ SocketEvent.REMATCH, SocketEvent.NEW_GAME_FOR_REMATCH, SocketEvent.JOIN_REMATCH ].includes(
      evData.change,
    ) &&
    (!urlGameId || Number(urlGameId) !== eventGameId)
  ) {
    return;
  }
  /**
   * Our opponent archived this game out from under us; it can no longer be played, so this has to
   * reach the user even while they're paused in the past.
   * Hand the message to Home as an i18n key rather than translating here -- this module runs
   * outside any component, so useI18n() is unavailable to it. HomeView's $route watcher already
   * reads `query.error`, runs it through the composable's t(), and snackbars it; router.js
   * bounces failed game loads the same way.
   */
  if (evData.change === SocketEvent.GAME_ARCHIVED) {
    router.push({ path: '/', query: { gameId: eventGameId, error: 'home.snackbar.gameArchived' } });
    return;
  }

  /**
   * A spectator who paused behind the live edge keeps the board they're looking at. The states they
   * can navigate to, the log, who else is watching and whether the game is still running all keep
   * tracking the live game -- so the controls can say how far behind they've fallen, and ordinary
   * replay takes over once the game finishes -- but nothing redraws the board, pops the game over
   * dialog or carries them into a rematch until they navigate forward themselves.
   */
  if (fromSocket && gameHistoryStore.holdLiveUpdates && !SPECTATOR_LIST_EVENTS.includes(evData.change)) {
    if (evData.game) {
      gameStore.updateGameMetadata(evData.game);
    }
    return;
  }

  // Handle GameOver
  if (evData.victory?.gameOver) {
    gameStore.setGameOver(evData.victory);
  }
  switch (evData.change) {
    case SocketEvent.READY: {
      gameStore.updateReady(evData.pNum);
      return;
    }
    case SocketEvent.DEAL:
    case SocketEvent.DRAW:
    case SocketEvent.PASS:
    case SocketEvent.POINTS:
    case SocketEvent.FACE_CARD:
    case SocketEvent.LOAD_FIXTURE:
    case SocketEvent.JACK:
    case SocketEvent.JOKER:
    case SocketEvent.DELETE_DECK:
    case SocketEvent.CONCEDE:
    case SocketEvent.RE_LOGIN:
    case SocketEvent.FIZZLE:
    case SocketEvent.TARGETED_ONE_OFF:
    case SocketEvent.ONE_OFF:
    case SocketEvent.COUNTER:
    case SocketEvent.SEVEN_POINTS:
    case SocketEvent.SEVEN_FACE_CARD:
    case SocketEvent.SEVEN_JACK:
    case SocketEvent.SEVEN_JOKER:
    case SocketEvent.SEVEN_DISCARD:
    case SocketEvent.SEVEN_ONE_OFF:
    case SocketEvent.SEVEN_TARGETED_ONE_OFF:
    case SocketEvent.DISCARD_TO_HAND_LIMIT:
    case SocketEvent.REVEAL_FOUR:
    case SocketEvent.STALEMATE_REQUEST:
    case SocketEvent.STALEMATE_ACCEPT:
    case SocketEvent.STALEMATE_REJECT:
    case SocketEvent.DECLINE_COUNTER:
      gameStore.updateGame(evData.game);
      break;
    case SocketEvent.RESOLVE:
      switch (evData.game.lastEvent?.oneOff?.rank) {
        // evData.playedBy on a RESOLVE event is flipped by create-socket-events to the caster,
        // so the caster (playedBy === myPNum) needs the reveal animation of what was discarded
        // from the opponent's hand, while the victim just updates the game state directly.
        // Only a hand of two or fewer is discarded on resolve; larger hands go on to revealFour/discardFour.
        case 4:
          if (evData.playedBy === gameStore.myPNum) {
            await gameStore.processFours(evData.discardedCards, evData.game);
          } else {
            gameStore.updateGame(evData.game);
          }
          break;
        case 7:
          await gameStore.processSevens(evData.game);
          break;
        case 9:
          await gameStore.processNines(evData.targetCard, evData.game);
          break;
        default:
          gameStore.updateGame(evData.game);
      }
      break;
    case SocketEvent.SCUTTLE:
    case SocketEvent.SEVEN_SCUTTLE:
      await gameStore.processScuttle(evData);
      break;
    case SocketEvent.RESOLVE_THREE:
      await gameStore.processThrees(evData.chosenCard, evData.game);
      break;
    // Legacy: fours no longer use resolveFour as of rules 3.0.0, but stored games still step
    // through a separate resolveFour frame, and this switch has no default to fall back on
    case SocketEvent.RESOLVE_FOUR:
      if (evData.playedBy !== gameStore.myPNum) {
        await gameStore.processFours(evData.discardedCards, evData.game);
      } else {
        gameStore.updateGame(evData.game);
      }
      break;
    // playedBy is the four's player, who sees the discards leave their opponent's hidden hand
    case SocketEvent.DISCARD_FOUR:
      if (evData.playedBy === gameStore.myPNum) {
        await gameStore.processFours(evData.discardedCards, evData.game);
      } else {
        gameStore.updateGame(evData.game);
      }
      break;
    case SocketEvent.RESOLVE_FIVE:
      if (evData.playedBy !== gameStore.myPNum) {
        await gameStore.processFives(evData.discardedCards, evData.game, evData.playedBy);
      } else {
        gameStore.updateGame(evData.game);
      }
      break;

    case SocketEvent.REMATCH:
      gameStore.setRematch({ pNum: evData.pNum, rematch: evData.game[`p${evData.pNum}Rematch`] });
      return;
    case SocketEvent.NEW_GAME_FOR_REMATCH: {
      // ignore if not currently in/spectating relevant game
      if (
        Number(urlGameId) !== evData.oldGameId ||
        ![ ROUTE_NAME_GAME, ROUTE_NAME_SPECTATE ].includes(targetRoute.name)
      ) {
        return;
      }
      gameStore.setEveryRematch(true);
      gameStore.rematchGameId = evData.gameId;
      // stop early if spectating and haven't yet chosen to continue spectating
      if (gameHistoryStore.isSpectating && !gameStore.iWantToContinueSpectating) {
        return;
      }

      // wait for card flip animations
      await sleep(500);
      const route = {
        name: targetRoute.name,
        params: {
          gameId: evData.gameId,
        },
      };
      if (targetRoute.name === ROUTE_NAME_SPECTATE) {
        await gameStore.requestSpectate(evData.gameId, null, route);
        route.query = {
          gameStateIndex: gameStore.status === GameStatus.STARTED ? -1 : 0,
        };
      } else {
        gameStore.updateGame(evData.newGame);
      }

      router.replace(route);

      gameStore.iWantToContinueSpectating = false;
      gameStore.setEveryRematch(null);
      break;
    }
    case SocketEvent.SPECTATOR_LEFT:
      if (gameStore.id === evData.gameId) {
        gameStore.removeSpectator(evData.username);
      }
      break;
    case SocketEvent.SPECTATOR_JOINED:
      if (gameStore.id === evData.gameId) {
        gameStore.addSpectator(evData.username);
      }
      break;
  }

  // Validate current route & navigate if incorrect
  const targetRouteName = isSpectating ? ROUTE_NAME_SPECTATE : ROUTE_NAME_GAME;
  const shouldNavigate = targetRoute.name === ROUTE_NAME_LOBBY;
  if (!newRoute && shouldNavigate) {
    await router.replace({
      name: targetRouteName,
      params: {
        gameId: gameStore.id,
      },
    });
  }

  if (gameStore.isVsAi && evData.activePlayerPNum !== gameStore.myPNum && !evData.victory?.gameOver) {
    await sleep(1200);
    try {
      await gameStore.requestMakeAiMove();
    } catch (err) {
      snackbarStore.alert('Error Requesting AI move; try refreshing the page', 'error');
    }
  }
  return;
}
