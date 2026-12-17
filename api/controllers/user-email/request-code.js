const crypto = require('crypto');
const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
dayjs.extend(utc);

const CODE_TTL_MINUTES = 10;
// Wait before each new code, growing with every code sent since the user last verified. Real users
// rarely get past the first step, but an account that never verifies slows to one code an hour
const COOLDOWN_STEPS_SECONDS = [ 60, 120, 300, 900, 3600 ];
// Total codes the app may send per rolling 24 hours, kept under gmail's limit of ~500
const DEFAULT_DAILY_SEND_CAP = 400;

const cooldownAfter = (unverifiedSends) => {
  if (unverifiedSends <= 0) {
    return 0;
  }
  return COOLDOWN_STEPS_SECONDS[Math.min(unverifiedSends, COOLDOWN_STEPS_SECONDS.length) - 1];
};

module.exports = async function (req, res) {
  try {
    const { email } = req.body;
    const promotional = req.body.promotional === true;
    const userId = req.session.usr;

    // Only tell the caller an email is taken when it's already their own. An address verified by
    // someone else gets a code like any other, and verify rejects it, so only the mailbox owner
    // can learn that it's in use
    const prevEmail = await UserEmail.findOne({ email });
    if (prevEmail?.user === userId) {
      return res.status(409).json({ message: 'emailPreference.error.emailTaken' });
    }

    const userEmail = await UserEmail.findOne({ user: userId });

    // Limit how often this user can request a code. The response says how long is left so the
    // client can count it down
    const now = dayjs.utc();
    const unverifiedSends = userEmail?.unverifiedSends ?? 0;
    if (userEmail?.codeSentAt) {
      const retryAfter = cooldownAfter(unverifiedSends) - now.diff(dayjs.utc(userEmail.codeSentAt), 'second');
      if (retryAfter > 0) {
        return res.status(429).json({ message: 'emailPreference.error.tooManyRequests', retryAfter });
      }
    }

    // Stop all sends once the daily cap is reached, before the provider cuts us off and before
    // more unwanted emails go out. Reserve this send first, then count: each request's count
    // includes its own row and every row reserved before it, so parallel requests can't all see
    // room under the cap and overshoot it
    const dailyCap = Number(process.env.EMAIL_SEND_DAILY_CAP) || DEFAULT_DAILY_SEND_CAP;
    const windowStart = now.subtract(24, 'hour').toDate();
    await EmailSend.destroy({ createdAt: { '<': windowStart } });
    const sendLog = await EmailSend.create({ user: userId }).fetch();
    const sentToday = await EmailSend.count({ createdAt: { '>=': windowStart } });
    if (sentToday > dailyCap) {
      await EmailSend.destroyOne({ id: sendLog.id });
      sails.log.error(`Verification emails paused: ${sentToday - 1} sent in the last 24 hours (cap ${dailyCap})`);
      return res.status(503).json({ message: 'emailPreference.error.sendingPaused' });
    }

    // Give the reserved send back unless a code actually goes out. This happens before responding,
    // so a rejected request never still counts against the cap
    const releaseSend = () => EmailSend.destroyOne({ id: sendLog.id });

    const code = crypto.randomInt(0, 1_000_000).toString()
      .padStart(6, '0');
    const updates = {
      pendingEmail: email,
      verificationCode: sails.helpers.email.hashVerificationCode(code),
      codeExpiresAt: now.add(CODE_TTL_MINUTES, 'minute').toDate(),
      codeSentAt: now.toDate(),
      attempts: 0,
      unverifiedSends: unverifiedSends + 1,
      // Staged like pendingEmail, so abandoning verification doesn't change the stored opt-in
      pendingPromotional: promotional,
    };

    // Claim the cooldown before sending. Every send writes a new code hash, so the update only
    // matches if no parallel request has sent a code since we read the row
    let claimed;
    try {
      if (userEmail) {
        claimed = await UserEmail.updateOne({ id: userEmail.id, verificationCode: userEmail.verificationCode })
          .set(updates);
      } else {
        try {
          claimed = await UserEmail.create({ user: userId, ...updates }).fetch();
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
      return res.status(429).json({
        message: 'emailPreference.error.tooManyRequests',
        retryAfter: cooldownAfter(unverifiedSends + 1),
      });
    }

    try {
      await sails.helpers.email.sendVerificationEmail(email, code, CODE_TTL_MINUTES);
    } catch (err) {
      // Don't hold the user in the cooldown, or count toward the cap, for a code they never got.
      // Matching on this request's code hash means a newer request's state is never undone, and
      // leaving the hash in place keeps the claim above guarding parallel requests
      await UserEmail.updateOne({ id: claimed.id, verificationCode: claimed.verificationCode })
        .set({ codeSentAt: null, unverifiedSends });
      await releaseSend();
      throw err;
    }

    return res.ok({ retryAfter: cooldownAfter(unverifiedSends + 1) });
  } catch (err) {
    sails.log.error(err);
    return res.badRequest({ message: 'emailPreference.error.sendFailed' });
  }
};
