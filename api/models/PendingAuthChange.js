/**
 * PendingAuthChange.js
 *
 * @description :: A sensitive change the user must confirm with a code emailed to them. One row
 *                 per user: requesting a code for a new change overwrites whatever was pending,
 *                 and `pendingAuthType` says which change the live code and token belong to
 *
 *                 A correct code clears `code` and mints `token`, which authorizes the change
 *                 itself. Both secrets are stored as sha256 hashes, never in plain text
 *
 *                 PendingAuthType.PASSWORD backs the forgotten-password flow and EMAIL backs adding
 *                 or changing a verified email, whose settled values live on User
 * @docs        :: http://sailsjs.org/#!documentation/concepts/Models
 */
const PendingAuthType = require('../../utils/PendingAuthType.json');

module.exports = {
  attributes: {
    /**
     * The user whose change is pending. Unique, so a user has at most one change in flight.
     * Never null, so sails-disk can enforce `unique` directly, unlike User.email
     */
    user: {
      model: 'user',
      required: true,
      unique: true,
    },
    /**
     * Which change `code` and `token` belong to. Verifying and consuming both check it, so a
     * token minted for one change can't be spent on another
     */
    pendingAuthType: {
      type: 'string',
      required: true,
      isIn: Object.values(PendingAuthType),
    },
    /**
     * The address this change concerns: the one being verified for EMAIL, and the one the code
     * was sent to for PASSWORD, which carries its new password on the final request instead
     */
    email: {
      type: 'string',
      allowNull: true,
      isEmail: true,
    },
    /**
     * Staged with the address for EMAIL, so an unverified request cannot change the setting.
     * Unused by PASSWORD
     */
    promotional: {
      type: 'boolean',
      defaultsTo: false,
    },
    /**
     * sha256 hash of the 6 digit code emailed to the user
     * @value null once the code has been accepted
     */
    code: {
      type: 'string',
      allowNull: true,
    },
    codeExpiresAt: {
      type: 'ref',
      columnType: 'timestamptz',
    },
    codeSentAt: {
      type: 'ref',
      columnType: 'timestamptz',
    },
    /**
     * Guesses against the current code. Reserved before each guess is checked, so parallel
     * requests can't exceed the limit
     */
    attempts: {
      type: 'number',
      columnType: 'integer',
      defaultsTo: 0,
    },
    /**
     * Codes sent since this user last completed a change. Each one lengthens the wait before the
     * next send, and succeeding destroys the row
     */
    sends: {
      type: 'number',
      columnType: 'integer',
      defaultsTo: 0,
    },
    /**
     * sha256 hash of the token minted when the code is accepted. Single use: consuming it
     * destroys the row
     */
    token: {
      type: 'string',
      allowNull: true,
    },
    tokenExpiresAt: {
      type: 'ref',
      columnType: 'timestamptz',
    },
  },
};
