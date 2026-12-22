/**
 * Policy Mappings
 * (sails.config.policies)
 *
 * Policies are simple functions which run **before** your controllers.
 * You can apply one or more policies to a given controller, or protect
 * its actions individually.
 *
 * Any policy file (e.g. `api/policies/authenticated.js`) can be accessed
 * below by its filename, minus the extension, (e.g. "authenticated")
 *
 * For more information on how policies work, see:
 * http://sailsjs.org/#!/documentation/concepts/Policies
 *
 * For more information on configuring policies, check out:
 * http://sailsjs.org/#!/documentation/reference/sails.config/sails.config.policies.html
 */

module.exports.policies = {
  statsController: {
    '*': 'isLoggedIn',
    getSeasonStats: [ 'isLoggedIn', 'hasSeasonId' ],
  },

  UserController: {
    '*': false,
    signup: [ 'hasValidUsername', 'hasValidPassword', 'hasNoProfanity' ],
    login: [ 'hasValidUsername', 'hasPassword' ],
    // reLogin does not require password intentionally-- if you are already logged in as the
    // requested account it will not require a password to validate the session
    reLogin: [ 'hasValidUsername' ],
    logout: true,
    status: true,
  },

  OAuthController: {
    oAuthRedirect: [ 'hasValidOAuthProvider' ],
    oAuthCallback: [ 'hasValidOAuthProvider', 'verifyOAuthSecretAndCode' ],
    oAuthCompleteRegistration: [ 'hasValidUsername', 'hasNoProfanity', 'hasValidOAuthProvider' ],
  },

  'user-email/request-code': [ 'isLoggedIn', 'hasValidEmail' ],
  'user-email/verify': [ 'isLoggedIn' ],

  // Deliberately no isLoggedIn: a user resetting a password cannot log in
  'password-reset/request-code': [ 'hasValidEmail' ],
  'password-reset/verify-code': [ 'hasValidEmail' ],
  'password-reset/reset': [ 'hasValidEmail', 'hasValidPassword' ],

  // Deliberately no isLoggedIn: a user who can't remember their username can't log in
  'username-recovery/request': [ 'hasValidEmail' ],

  'game/create': [ 'isLoggedIn', 'hasGameName', 'hasNoProfanity' ],
  'game/ai/create-vs-ai': [ 'isLoggedIn', 'isSocket' ],
  'game/ai/ai-move': [ 'isLoggedIn', 'isSocket' ],
  'game/get-list': 'isLoggedIn',
  'game/get-game': [ 'isLoggedIn', 'hasGameId', 'isSocket' ],
  'game/get-history': [ 'isLoggedIn' ],
  'game/archive': [ 'isLoggedIn', 'hasGameId' ],
  'game/join': [ 'isLoggedIn', 'hasGameId' ],
  'game/spectate/join': [ 'isLoggedIn', 'hasGameId', 'isSocket' ],
  'game/spectate/leave': [ 'isLoggedIn', 'hasGameId' ],
  'game/spectate': [ 'isLoggedIn' ],
  'game/ready': [ 'isLoggedIn', 'hasGameId' ],
  'game/set-is-ranked': [ 'isLoggedIn', 'hasGameId' ],
  'game/leave-lobby': [ 'isSocket', 'isLoggedIn', 'hasGameId' ],

  // GameStateApi
  'game/move': [ 'isLoggedIn', 'hasValidMoveBody', 'hasGameId' ],
  'game/rematch': [ 'isLoggedIn', 'hasGameId' ],

  /////////////////////////////////
  // DEVELOPMENT OR STAGING ONLY //
  /////////////////////////////////
  'game/load-fixture-gamestate': 'developmentOrStagingOnly',

  TestController: {
    '*': 'developmentOrStagingOnly',
    'wipeDatabase': [ 'developmentOrStagingOnly', 'deleteSession' ],
  },
};
