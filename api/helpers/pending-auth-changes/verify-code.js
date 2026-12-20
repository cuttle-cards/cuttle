const crypto = require('crypto');
const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
dayjs.extend(utc);

const PendingAuthType = require('../../../utils/PendingAuthType.json');
const PendingAuthChangeReason = require('../../../utils/PendingAuthChangeReason.json');
const BadRequestError = require('../../errors/badRequestError');

// Says which step failed, so each caller decides how much to reveal. The add-email flow is
// authenticated and tells the user whether to retype the code or request a new one; password
// reset flattens every reason into one answer so it can't be used to probe for accounts
const refuse = (reason) => {
  const err = new BadRequestError(`Pending change rejected: ${reason}`);
  err.reason = reason;
  return err;
};

const MAX_ATTEMPTS = 5;
const TOKEN_TTL_MINUTES = 10;

module.exports = {
  friendlyName: 'Verify Code',

  description: 'Checks a pending change\'s code and mints the token that authorizes the change',

  extendedDescription:
    'Throws a BadRequestError carrying a `reason` from PendingAuthChangeReason, which the caller '
    + 'maps to whatever it is willing to tell the user. The returned token is plain text and is '
    + 'only ever stored hashed, so this is the one chance to hand it to the user.',

  inputs: {
    userId: {
      type: 'number',
      required: true,
    },
    pendingAuthType: {
      type: 'string',
      description: 'Which change the caller is verifying. Must match the pending row',
      isIn: Object.values(PendingAuthType),
      required: true,
    },
    code: {
      type: 'string',
      required: true,
    },
  },

  fn: async ({ userId, pendingAuthType, code }, exits) => {
    const pending = await PendingAuthChange.findOne({ user: userId });
    // A row for some other change can't be verified through this flow
    if (!pending || pending.pendingAuthType !== pendingAuthType || !pending.code) {
      throw refuse(PendingAuthChangeReason.NO_PENDING_CHANGE);
    }
    if (dayjs.utc().isAfter(dayjs.utc(pending.codeExpiresAt)) || pending.attempts >= MAX_ATTEMPTS) {
      throw refuse(PendingAuthChangeReason.CODE_EXPIRED);
    }

    // Reserve this attempt before checking the code. The update only matches if no parallel
    // request has used the same attempt, so parallel guesses can't exceed MAX_ATTEMPTS
    const reserved = await PendingAuthChange.updateOne({ id: pending.id, attempts: pending.attempts })
      .set({ attempts: pending.attempts + 1 });
    if (!reserved) {
      throw refuse(PendingAuthChangeReason.CODE_EXPIRED);
    }

    const expected = Buffer.from(pending.code);
    const actual = Buffer.from(sails.helpers.email.hashVerificationCode(code));
    if (!crypto.timingSafeEqual(expected, actual)) {
      throw refuse(PendingAuthChangeReason.INVALID_CODE);
    }

    const token = crypto.randomBytes(32).toString('hex');
    // Only mint if no newer code was requested since we read the row. Clearing the code spends
    // it, so one code mints at most one token
    const saved = await PendingAuthChange.updateOne({ id: pending.id, code: pending.code }).set({
      code: null,
      codeExpiresAt: null,
      attempts: 0,
      token: sails.helpers.email.hashVerificationCode(token),
      tokenExpiresAt: dayjs.utc().add(TOKEN_TTL_MINUTES, 'minute')
        .toDate(),
    });
    if (!saved) {
      throw refuse(PendingAuthChangeReason.CODE_EXPIRED);
    }

    return exits.success(token);
  },
};
