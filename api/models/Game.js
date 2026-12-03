/**
 * Game.js
 *
 * @description :: TODO: You might write a short summary of how this model works and what it represents here.
 * @docs        :: http://sailsjs.org/#!documentation/models
 */

const { CURRENT_RULES_VERSION } = require('../../utils/rulesVersion');
const { STANDARD, PLAYER_COUNTS } = require('../../utils/variants');

module.exports = {
  attributes: {
    name: {
      type: 'string',
      required: true,
    },
    /**
     *  Enum for status:
     * 1 - NEW (game has been created but has not started)
     * 2 - STARTED (game has been started but has not yet finished)
     * 3 - FINISHED (game has been completed)
     * 4 - ARCHIVED (an unfinished game a player has dismissed via DELETE /api/game/:gameId;
     *     treated as a synonym for FINISHED everywhere a game's status is read)
     */
    status: {
      type: 'number',
    },
    isVsAi: {
      type: 'boolean',
      defaultsTo: false,
    },
    p0Ready: {
      type: 'boolean',
      defaultsTo: false,
    },
    p1Ready: {
      type: 'boolean',
      defaultsTo: false,
    },
    p2Ready: {
      type: 'boolean',
      defaultsTo: false,
    },
    p0Rematch: {
      type: 'boolean',
      allowNull: true,
    },
    p1Rematch: {
      type: 'boolean',
      allowNull: true,
    },
    p2Rematch: {
      type: 'boolean',
      allowNull: true,
    },
    // How many seats the game has (see seatsOf in utils/variants). Three-player games are never ranked
    playerCount: {
      type: 'number',
      defaultsTo: STANDARD.playerCount,
      isIn: PLAYER_COUNTS,
      columnType: 'int4',
    },
    rematchGame: {
      model: 'game',
    },
    log: {
      type: 'ref',
      columnType: 'text[]',
      defaultsTo: [],
    },
    chat: {
      type: 'ref',
      columnType: 'text[]',
      defaultsTo: [],
    },
    isRanked: {
      type: 'boolean',
      defaultsTo: false,
    },
    /**
     * Semver of the core rule set this game was played under (see utils/rulesVersion.js).
     * Defaults to the current version at creation time so every game records its rules.
     * Orthogonal rule mods (e.g. jokers) are tracked separately, in ruleVariants.
     */
    rulesVersion: {
      type: 'string',
      defaultsTo: CURRENT_RULES_VERSION,
    },
    // Orthogonal rule mods this game is played with on top of its rulesVersion, e.g. { jokers: true }.
    // Frozen at creation. None exist yet: 3a (#1504) resolves them into the rule set
    ruleVariants: {
      type: 'json',
      defaultsTo: {},
      columnType: 'jsonb',
    },
    p0: {
      model: 'user',
    },
    p1: {
      model: 'user',
    },
    p2: {
      model: 'user',
    },
    gameStates: {
      collection: 'gamestaterow',
      via: 'gameId',
    },
    match: {
      model: 'match',
    },
    spectatingUsers: {
      collection: 'userspectatinggame',
      via: 'gameSpectated',
    },
    winner: {
      model: 'user',
    },
    lock: {
      type: 'string',
      allowNull: true,
    },
    // Time game was last locked in millis since epoch
    lockedAt: {
      type: 'ref',
      columnType: 'timestamptz',
    },
  },
}; // end exports
