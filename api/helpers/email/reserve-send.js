const ServiceUnavailableError = require('../../errors/serviceUnavailableError');
const { resolveDailyCap, sendWindowStart } = require('../../../utils/email-send-cap');

module.exports = {
  friendlyName: 'Reserve Send',

  description: 'Reserves one verification email against the shared daily send cap',

  extendedDescription:
    'Every flow that emails a code reserves through here, because the cap protects one shared '
    + 'provider quota. Throws a ServiceUnavailableError once the cap is reached, so sends stop '
    + 'before the provider cuts us off and before more unwanted emails go out. Returns a release '
    + 'callback the caller must invoke unless a code actually goes out, so a rejected request '
    + 'never still counts against the cap.',

  inputs: {
    userId: {
      type: 'number',
      description: 'User the send is reserved for',
      required: true,
    },
  },

  fn: async ({ userId }, exits) => {
    // Reserve this send first, then count: each request's count includes its own row and every
    // row reserved before it, so parallel requests can't all see room under the cap and overshoot it
    const dailyCap = resolveDailyCap();
    const windowStart = sendWindowStart();
    await EmailSend.destroy({ createdAt: { '<': windowStart } });
    const sendLog = await EmailSend.create({ user: userId }).fetch();
    const sentToday = await EmailSend.count({ createdAt: { '>=': windowStart } });
    if (sentToday > dailyCap) {
      await EmailSend.destroyOne({ id: sendLog.id });
      sails.log.error(`Verification emails paused: ${sentToday - 1} sent in the last 24 hours (cap ${dailyCap})`);
      throw new ServiceUnavailableError('emailPreference.error.sendingPaused');
    }

    return exits.success({ release: () => EmailSend.destroyOne({ id: sendLog.id }) });
  },
};
