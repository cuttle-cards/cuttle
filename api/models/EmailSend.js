/**
 * EmailSend.js
 *
 * @description :: One row per verification email sent. Counted to cap total sends per day below
 *                 the email provider's limit, so attackers spread across many accounts can't use
 *                 up the shared quota. Rows older than the cap's window are deleted as new sends
 *                 are logged
 * @docs        :: http://sailsjs.org/#!documentation/models
 */

module.exports = {
  attributes: {
    user: {
      model: 'user',
    },
  },
};
