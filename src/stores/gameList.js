import { defineStore } from 'pinia';
import { cloneDeep } from 'lodash';
import { io } from '@/plugins/sails.js';
import GameStatus from '_/utils/GameStatus.json';

class GameSummary {
  constructor(obj) {
    this.id = obj.id ? obj.id : null;
    this.name = obj.name ? obj.name : null;
    this.numPlayers = Object.prototype.hasOwnProperty.call(obj, 'players') ? obj.players.length : 0;
    this.status = Object.prototype.hasOwnProperty.call(obj, 'status') ? obj.status : GameStatus.ARCHIVED;
    this.isRanked = Object.prototype.hasOwnProperty.call(obj, 'isRanked') ? obj.isRanked : false;
    // Every list response and gameCreated event carries the game's resolved rule set
    this.ruleSet = obj.ruleSet;
    this.seatCount = obj.ruleSet.playerCount;
    this.isOver = false;
  }
}
export const useGameListStore = defineStore('gameList', {
  state: () => ({
    openGames: [],
    spectateGames: [],
    // In-progress games the current user is playing in. Stored as returned by the API (rather than
    // mapped through GameSummary) so the canArchive/opponents fields survive.
    myCurrentGames: [],
  }),
  actions: {
    // Open/Playable Games
    refreshGames({ openGames, spectateGames, myCurrentGames }) {
      this.openGames = openGames.map((game) => new GameSummary(game));
      this.spectateGames = spectateGames.map((game) => new GameSummary(game));
      this.myCurrentGames = myCurrentGames;
    },
    addGameToList(newGame) {
      this.openGames.push(new GameSummary(newGame));
    },
    gameStarted(gameId) {
      const gameIndex = this.openGames.findIndex((game) => game.id === gameId);
      if (gameIndex < 0 || gameIndex > this.openGames.length) {
        return;
      }
      const [ startedGame ] = this.openGames.splice(gameIndex, 1);
      startedGame.status = GameStatus.STARTED;
      this.spectateGames.push(startedGame);
    },
    gameFinished(gameId) {
      this.removeCurrentGame(gameId);
      const game = this.spectateGames.find((game) => game.id === gameId);
      if (!game) {
        return;
      }
      game.isOver = true;
    },
    // My Current Games
    removeCurrentGame(gameId) {
      const gameIndex = this.myCurrentGames.findIndex((game) => game.id === gameId);
      if (gameIndex >= 0) {
        this.myCurrentGames.splice(gameIndex, 1);
      }
    },
    updateGameStatus(data) {
      const updatedGame = this.openGames.find((game) => game.id === data.id);
      if (updatedGame) {
        updatedGame.status = data.newStatus;
      }
    },
    joinGame(data) {
      const updatedGame = this.openGames.find((game) => game.id === data.gameId);
      if (updatedGame) {
        updatedGame.numPlayers = Math.min(updatedGame.seatCount, updatedGame.numPlayers + 1);
        updatedGame.status = data.newStatus;
      }
    },
    otherLeftGame(gameId) {
      const updatedGame = this.openGames.find((game) => game.id === gameId);
      if (updatedGame) {
        updatedGame.numPlayers = Math.max(0, updatedGame.numPlayers - 1);
      }
    },
    setIsRanked({ gameId, isRanked }) {
      const updatedGame = this.openGames.find((game) => game.id === gameId);
      if (updatedGame) {
        updatedGame.isRanked = isRanked;
      }
    },
    addSpectateGameToList(newGame) {
      this.spectateGames.push(new GameSummary(newGame));
    },
    requestGameList() {
      return new Promise((resolve, reject) => {
        io.socket.get('/api/game', (resData, jwres) => {
          if (jwres.statusCode === 200) {
            const openGames = cloneDeep(resData.openGames);
            const spectateGames = cloneDeep(resData.spectatableGames);
            const myCurrentGames = cloneDeep(resData.myCurrentGames ?? []);
            this.refreshGames({ openGames, spectateGames, myCurrentGames });
            return resolve(openGames);
          }
          return reject(new Error('Could not retrieve list of games'));
        });
      });
    },
    requestCreateGame({ gameName, isRanked = false }) {
      return new Promise((resolve, reject) => {
        io.socket.post(
          '/api/game',
          {
            gameName,
            isRanked,
          },
          (resData, jwres) => {
            if (jwres.statusCode === 200) {
              return resolve(resData);
            }

            let message;
            if (Object.prototype.hasOwnProperty.call(resData, 'message')) {
              ({ message } = resData);
            } else if (typeof resData === 'string') {
              message = resData;
            } else {
              message = new Error('Unknown error creating game');
            }
            return reject(message);
          },
        );
      });
    },
    requestCreateAIGame(previousGameId = null) {
      return new Promise((resolve, reject) => {
        io.socket.post('/api/game/ai', { previousGameId }, function (res, jwres) {
          if (jwres.statusCode === 200) {
            return resolve(res);
          }
          return reject(new Error('Could not create new vs AI game'));
        });
      });
    },
    requestArchiveGame(gameId) {
      return new Promise((resolve, reject) => {
        io.socket.delete(`/api/game/${gameId}`, (resData, jwres) => {
          if (jwres.statusCode === 200) {
            this.removeCurrentGame(gameId);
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
        });
      });
    },
  },
});
