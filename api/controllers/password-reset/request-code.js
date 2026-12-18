const PendingAuthType = require('../../../utils/PendingAuthType.json');
const CustomErrorType = require('../../errors/customErrorType');

// Every request reports the same wait, whatever the real cooldown is. A true retryAfter would
// tell the caller whether the address belongs to an account, so the client's countdown is
// cosmetic and the real ladder is enforced silently
const UNIFORM_RETRY_AFTER = 60;

module.exports = async function (req, res) {
  const { email } = req.body;

  // Checked before the account is looked up, so a paused queue answers the same way for every
  // address. Reporting it only on the path that actually sends would let a caller fill the cap
  // through their own accounts and then read the difference to find registered addresses
  if (await sails.helpers.email.sendingIsPaused()) {
    return res.status(503).json({ message: 'forgotPassword.error.sendingPaused' });
  }

  try {
    const user = await User.findOne({ email });
    // No account on this address. Answer exactly as though a code went out
    if (user) {
      // detachSend: this endpoint answers identically for every address, and waiting for
      // delivery would undo that by making a registered address measurably slower
      await sails.helpers.pendingAuthChanges.requestCode.with({
        userId: user.id,
        pendingAuthType: PendingAuthType.PASSWORD,
        email,
        detachSend: true,
      });
    }
  } catch (err) {
    // Backstop for a request that passed the check above and then lost the race to fill the last
    // slot. The window is one request wide and closes as soon as the cap is actually full, after
    // which the check above answers 503 for every address
    if (err?.code === CustomErrorType.SERVICE_UNAVAILABLE) {
      return res.status(503).json({ message: 'forgotPassword.error.sendingPaused' });
    }
    // Everything else, the cooldown included, is logged and swallowed: telling the caller their
    // request was throttled or failed would tell them the address has an account
    sails.log.error(err);
  }

  return res.ok({ retryAfter: UNIFORM_RETRY_AFTER });
};
