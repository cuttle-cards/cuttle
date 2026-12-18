const crypto = require('crypto');
const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
dayjs.extend(utc);

const PendingAuthType = require('../../../utils/PendingAuthType.json');
const TooManyRequestsError = require('../../errors/tooManyRequestsError');

const CODE_TTL_MINUTES = 10;

module.exports = {
  friendlyName: 'Request Code',

  description: 'Emails the user a code they must enter to confirm a pending change',

  extendedDescription:
    'One row per user, so this overwrites whatever change was pending, clearing any attempts and '
    + 'any token already minted: a new flow never inherits the previous one\'s state. Throws a '
    + 'TooManyRequestsError while the cooldown is running and a ServiceUnavailableError once the '
    + 'shared daily send cap is reached.',

  inputs: {
    userId: {
      type: 'number',
      description: 'User whose change is pending',
      required: true,
    },
    pendingAuthType: {
      type: 'string',
      description: 'Which change the code is for',
      isIn: Object.values(PendingAuthType),
      required: true,
    },
    email: {
      type: 'string',
      description: 'Address the code is sent to, and the address the change concerns',
      required: true,
    },
    promotional: {
      type: 'boolean',
      defaultsTo: false,
      description: 'Staged alongside the address for EMAIL, applied when the token is consumed',
    },
    detachSend: {
      type: 'boolean',
      defaultsTo: false,
      description: 'Return before the email is delivered rather than waiting for it',
      extendedDescription:
        'For unauthenticated flows, where waiting for delivery would reveal whether the address '
        + 'belongs to an account. The caller gives up the ability to report a delivery failure, '
        + 'so only use it where that failure must not be reported anyway.',
    },
  },

  fn: async ({ userId, pendingAuthType, email, promotional, detachSend }, exits) => {
    const existing = await PendingAuthChange.findOne({ user: userId });

    // Limit how often this user can request a code. The error says how long is left so a caller
    // that's allowed to reveal the cooldown can count it down
    const now = dayjs.utc();
    const sends = existing?.sends ?? 0;
    if (existing?.codeSentAt) {
      const retryAfter = sails.helpers.email.cooldownAfter(sends)
        - now.diff(dayjs.utc(existing.codeSentAt), 'second');
      if (retryAfter > 0) {
        throw new TooManyRequestsError('pendingAuthChange.error.tooManyRequests', retryAfter);
      }
    }

    const { release: releaseSend } = await sails.helpers.email.reserveSend(userId);

    const code = crypto.randomInt(0, 1_000_000).toString()
      .padStart(6, '0');
    const updates = {
      pendingAuthType,
      email,
      promotional,
      code: sails.helpers.email.hashVerificationCode(code),
      codeExpiresAt: now.add(CODE_TTL_MINUTES, 'minute').toDate(),
      codeSentAt: now.toDate(),
      attempts: 0,
      sends: sends + 1,
      // Any token minted for the change this row used to hold stops working now
      token: null,
      tokenExpiresAt: null,
    };

    // Claim the cooldown before sending. Every send writes a new code hash, so the update only
    // matches if no parallel request has sent a code since we read the row
    let claimed;
    try {
      if (existing) {
        claimed = await PendingAuthChange.updateOne({ id: existing.id, code: existing.code }).set(updates);
      } else {
        try {
          claimed = await PendingAuthChange.create({ user: userId, ...updates }).fetch();
        } catch (err) {
          // A parallel request created this user's row first
          if (err.code !== 'E_UNIQUE') {
            throw err;
          }
        }
      }
    } catch (err) {
      await releaseSend();
      throw err;
    }
    if (!claimed) {
      await releaseSend();
      throw new TooManyRequestsError(
        'pendingAuthChange.error.tooManyRequests',
        sails.helpers.email.cooldownAfter(sends + 1),
      );
    }

    const deliver = async () => {
      try {
        await sails.helpers.email.sendVerificationEmail(email, code, CODE_TTL_MINUTES, pendingAuthType);
      } catch (err) {
        // Don't hold the user in the cooldown, or count toward the cap, for a code they never got.
        // Matching on this request's code hash means a newer request's state is never undone, and
        // leaving the hash in place keeps the claim above guarding parallel requests
        await PendingAuthChange.updateOne({ id: claimed.id, code: claimed.code })
          .set({ codeSentAt: null, sends });
        await releaseSend();
        throw err;
      }
    };

    if (detachSend) {
      // Deliberately not awaited. An unauthenticated caller must not be able to tell a registered
      // address from an unknown one, and waiting for delivery would time-stamp the real ones: the
      // address with an account takes as long as an email send, the one without returns at once.
      // Everything that has to be durable is already written above, so only delivery is in flight
      deliver().catch((err) => {
        sails.log.error(`Could not deliver a ${pendingAuthType} code to a pending change for user ${userId}: ${err}`);
      });
      return exits.success({ retryAfter: sails.helpers.email.cooldownAfter(sends + 1) });
    }

    await deliver();

    return exits.success({ retryAfter: sails.helpers.email.cooldownAfter(sends + 1) });
  },
};
