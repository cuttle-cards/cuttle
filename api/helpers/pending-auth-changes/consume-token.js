const crypto = require('crypto');
const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
dayjs.extend(utc);

const PendingAuthType = require('../../../utils/PendingAuthType.json');
const PendingAuthChangeReason = require('../../../utils/PendingAuthChangeReason.json');
const BadRequestError = require('../../errors/badRequestError');

module.exports = {
  friendlyName: 'Consume Token',

  description: 'Spends the token minted by verifyCode and returns the change it authorizes',

  extendedDescription:
    'Single use: the row is destroyed as the token is accepted, so the same token can never '
    + 'apply a change twice. The caller applies the returned values.',

  inputs: {
    userId: {
      type: 'number',
      required: true,
    },
    pendingAuthType: {
      type: 'string',
      description: 'Which change the caller is applying. Must match the pending row',
      isIn: Object.values(PendingAuthType),
      required: true,
    },
    token: {
      type: 'string',
      required: true,
    },
  },

  fn: async ({ userId, pendingAuthType, token }, exits) => {
    const invalid = () => {
      const err = new BadRequestError('Pending change rejected: INVALID_TOKEN');
      err.reason = PendingAuthChangeReason.INVALID_TOKEN;
      return err;
    };

    const pending = await PendingAuthChange.findOne({ user: userId });
    // A token minted for one change must not be spendable on another
    if (!pending || pending.pendingAuthType !== pendingAuthType || !pending.token) {
      throw invalid();
    }
    if (dayjs.utc().isAfter(dayjs.utc(pending.tokenExpiresAt))) {
      throw invalid();
    }

    const expected = Buffer.from(pending.token);
    const actual = Buffer.from(sails.helpers.email.hashVerificationCode(token));
    if (!crypto.timingSafeEqual(expected, actual)) {
      throw invalid();
    }

    // Matching the hash again means parallel requests can't both spend the same token
    const spent = await PendingAuthChange.destroyOne({ id: pending.id, token: pending.token });
    if (!spent) {
      throw invalid();
    }

    return exits.success({ email: spent.email, promotional: spent.promotional });
  },
};
