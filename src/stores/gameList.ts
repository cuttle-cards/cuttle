import { defineStore } from 'pinia';
import { ref } from 'vue';
import { cloneDeep } from 'lodash';
import { io } from '@/plugins/sails';
import GameStatus from '_/utils/GameStatus.json';

// See utils/variants/standard.js for what each field means
export interface RuleSet {
  playerCount: number;
  handLimit: number;
  winThresholds: number[];
  deal: number[];
  jokers: boolean;
  disallowedMoveTypes: string[];
  revealHandsOnEmptyDeck: boolean;
  deckIds: string[];
}

export interface GameListPlayer {
  username: string;
  pNum: number;
}

// A game as sent by the list response and the gameCreated event
export interface GameListEntry {
  id: number;
  name: string;
  status?: number;
  isRanked?: boolean;
  // Every seated player, in seat order
  players?: GameListPlayer[];
  ruleSet: RuleSet;
}

export interface CurrentGame {
  id: number;
  name: string;
  status: number;
  isRanked: boolean;
  updatedAt: string;
  ruleSet: RuleSet;
  canArchive: boolean;
  // Every other player in the game, in seat order
  opponents: { id: number; username: string }[];
}

export interface RefreshGamesOptions {
  openGames: GameListEntry[];
  spectateGames: GameListEntry[];
  myCurrentGames: CurrentGame[];
}

export interface CreateGameOptions {
  gameName: string;
  isRanked?: boolean;
  playerCount?: number;
}

interface GameListResponse {
  openGames: GameListEntry[];
  spectatableGames: GameListEntry[];
  myCurrentGames?: CurrentGame[];
}

interface SocketResponse {
  statusCode?: number;
}

class GameSummary {
  id: number;
  name: string;
  players: GameListPlayer[];
  status: number;
  isRanked: boolean;
  ruleSet: RuleSet;
  isOver: boolean;

  constructor(obj: GameListEntry) {
    this.id = obj.id;
    this.name = obj.name;
    this.players = obj.players ?? [];
    this.status = obj.status ?? GameStatus.ARCHIVED;
    this.isRanked = obj.isRanked ?? false;
    // Every list response and gameCreated event carries the game's resolved rule set
    this.ruleSet = obj.ruleSet;
    this.isOver = false;
  }
}

export const useGameListStore = defineStore('gameList', () => {
  const openGames = ref<GameSummary[]>([]);
  const spectateGames = ref<GameSummary[]>([]);
  // In-progress games the current user is playing in. Stored as returned by the API (rather than
  // mapped through GameSummary) so the canArchive/opponents fields survive.
  const myCurrentGames = ref<CurrentGame[]>([]);

  function findOpenGame(gameId: number): GameSummary | undefined {
    return openGames.value.find((game) => game.id === gameId);
  }

  // Open/Playable Games
  function refreshGames(games: RefreshGamesOptions): void {
    openGames.value = games.openGames.map((game) => new GameSummary(game));
    spectateGames.value = games.spectateGames.map((game) => new GameSummary(game));
    myCurrentGames.value = games.myCurrentGames;
  }

  function addGameToList(newGame: GameListEntry): void {
    openGames.value.push(new GameSummary(newGame));
  }

  function gameStarted(gameId: number): void {
    const gameIndex = openGames.value.findIndex((game) => game.id === gameId);
    if (gameIndex < 0 || gameIndex > openGames.value.length) {
      return;
    }
    const [ startedGame ] = openGames.value.splice(gameIndex, 1);
    startedGame.status = GameStatus.STARTED;
    spectateGames.value.push(startedGame);
  }

  function gameFinished(gameId: number): void {
    removeCurrentGame(gameId);
    const game = spectateGames.value.find((game) => game.id === gameId);
    if (!game) {
      return;
    }
    game.isOver = true;
  }

  // My Current Games
  function removeCurrentGame(gameId: number): void {
    const gameIndex = myCurrentGames.value.findIndex((game) => game.id === gameId);
    if (gameIndex >= 0) {
      myCurrentGames.value.splice(gameIndex, 1);
    }
  }

  function updateGameStatus(data: { id: number; newStatus: number }): void {
    const updatedGame = findOpenGame(data.id);
    if (updatedGame) {
      updatedGame.status = data.newStatus;
    }
  }

  function joinGame(data: { gameId: number; newPlayer: GameListPlayer; newStatus: number }): void {
    const updatedGame = findOpenGame(data.gameId);
    if (updatedGame) {
      // Replace whoever was listed in that seat, so a repeated event can't list a player twice
      const others = updatedGame.players.filter(({ pNum }) => pNum !== data.newPlayer.pNum);
      updatedGame.players = [ ...others, data.newPlayer ].sort((first, second) => first.pNum - second.pNum);
      updatedGame.status = data.newStatus;
    }
  }

  function otherLeftGame(gameId: number, pNum: number): void {
    const updatedGame = findOpenGame(gameId);
    if (updatedGame) {
      updatedGame.players = updatedGame.players.filter((player) => player.pNum !== pNum);
    }
  }

  function setIsRanked({ gameId, isRanked }: { gameId: number; isRanked: boolean }): void {
    const updatedGame = findOpenGame(gameId);
    if (updatedGame) {
      updatedGame.isRanked = isRanked;
    }
  }

  function requestGameList(): Promise<GameListEntry[]> {
    return new Promise((resolve, reject) => {
      io.socket.get('/api/game', (resData: GameListResponse, jwres: SocketResponse) => {
        if (jwres.statusCode === 200) {
          const games = {
            openGames: cloneDeep(resData.openGames),
            spectateGames: cloneDeep(resData.spectatableGames),
            myCurrentGames: cloneDeep(resData.myCurrentGames ?? []),
          };
          refreshGames(games);
          return resolve(games.openGames);
        }
        return reject(new Error('Could not retrieve list of games'));
      });
    });
  }

  function requestCreateGame({
    gameName,
    isRanked = false,
    playerCount = 2,
  }: CreateGameOptions): Promise<{ gameId: number }> {
    return new Promise((resolve, reject) => {
      io.socket.post(
        '/api/game',
        {
          gameName,
          isRanked,
          playerCount,
        },
        (resData: { gameId: number } | { message: string } | string, jwres: SocketResponse) => {
          if (jwres.statusCode === 200) {
            return resolve(resData as { gameId: number });
          }

          let message: string | Error;
          if (typeof resData === 'string') {
            message = resData;
          } else if ('message' in resData) {
            ({ message } = resData);
          } else {
            message = new Error('Unknown error creating game');
          }
          return reject(message);
        },
      );
    });
  }

  function requestCreateAIGame(previousGameId: number | null = null): Promise<number> {
    return new Promise((resolve, reject) => {
      io.socket.post('/api/game/ai', { previousGameId }, (gameId: number, jwres: SocketResponse) => {
        if (jwres.statusCode === 200) {
          return resolve(gameId);
        }
        return reject(new Error('Could not create new vs AI game'));
      });
    });
  }

  function requestArchiveGame(gameId: number): Promise<unknown> {
    return new Promise((resolve, reject) => {
      io.socket.delete(
        `/api/game/${gameId}`,
        (resData: { message?: unknown } | undefined, jwres: SocketResponse) => {
          if (jwres.statusCode === 200) {
            removeCurrentGame(gameId);
            return resolve(resData);
          }

          /**
           * The API always fails with { message: '<i18n key>' }. Anything else is unexpected, so
           * normalise both paths to an Error carrying a string -- the shape here previously varied
           * between a bare string, an Error, and whatever non-string `message` the body held.
           * GameListItem reads err.message and falls back to a generic string when it isn't
           * a key it recognises.
           */
          const message = typeof resData?.message === 'string' ?
            resData.message :
            'Unknown error archiving game';
          return reject(new Error(message));
        },
      );
    });
  }

  return {
    openGames,
    spectateGames,
    myCurrentGames,
    refreshGames,
    addGameToList,
    gameStarted,
    gameFinished,
    removeCurrentGame,
    updateGameStatus,
    joinGame,
    otherLeftGame,
    setIsRanked,
    requestGameList,
    requestCreateGame,
    requestCreateAIGame,
    requestArchiveGame,
  };
});
