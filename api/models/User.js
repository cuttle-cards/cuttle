/**
 * User.js
 *
 * @description :: TODO: You might write a short summary of how this model works and what it represents here.
 * @docs        :: http://sailsjs.org/#!documentation/models
 */

const PrivateUserFields = require('../../utils/PrivateUserFields.json');

module.exports = {
  attributes: {
    username: {
      type: 'string',
      required: true,
    },
    encryptedPassword: {
      type: 'string',
    },
    /**
     * Index of this user within a Game's players collection
     * @value null iff not in game
     * @value 0 or 1 if player 0 or player 1, respectively
     */
    pNum: {
      type: 'number',
      allowNull: true,
      isIn: [ 0, 1 ],
    },
    hand: {
      collection: 'card',
      via: 'hand',
    },
    points: {
      collection: 'card',
      via: 'points',
    },
    faceCards: {
      collection: 'card',
      via: 'faceCards',
    },
    rank: {
      type: 'number',
      defaultsTo: 1000,
    },
    identities: {
      collection: 'identity',
      via: 'user'
    },
    isBot: {
      type: 'boolean',
      defaultsTo: false,
    },
    /**
     * Verified preferred email, lowercased. Unique across users
     * @value null until the user verifies an email
     * Uniqueness is enforced in the controllers and by a unique index in postgres, because
     * sails-disk does not support `unique` on nullable attributes
     * An email awaiting verification lives on PendingAuthChange, not here
     */
    email: {
      type: 'string',
      allowNull: true,
      isEmail: true,
    },
    /**
     * Whether the user opted in to news and updates. Only meaningful alongside a verified email
     */
    promotional: {
      type: 'boolean',
      defaultsTo: false,
    },
  }, // end attributes

  /**
   * Never serialize the fields in PrivateUserFields. Waterline attaches this as toJSON on every
   * fetched record, populated ones included, so it covers any user record sent in a response or
   * socket event
   *
   * This does NOT cover a copy made by spreading a record, which keeps every raw property --
   * anywhere that does so must omit PrivateUserFields itself (see create-socket-events.js)
   *
   * The fields stay on the record for the server, so an action that is allowed to return the
   * user their own email reads it off the record and sends it explicitly
   */
  customToJSON: function () {
    return _.omit(this, PrivateUserFields);
  },
}; // end exports
