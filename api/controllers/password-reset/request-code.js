const PendingType = require('../../../utils/PendingType.json');
const CustomErrorType = require('../../errors/customErrorType');

// Every request reports the same wait, whatever the real cooldown is. A true retryAfter would
// tell the caller whether the address belongs to an account, so the client's countdown is
// cosmetic and the real ladder is enforced silently
const UNIFORM_RETRY_AFTER = 60;

module.exports = async function (req, res) {
  const { email } = req.body;

  try {
    const user = await User.findOne({ email });
    // No account on this address. Answer exactly as though a code went out
    if (user) {
      await sails.helpers.pendingChanges.requestCode(user.id, PendingType.PASSWORD, email);
    }
  } catch (err) {
    // The daily cap is a shared quota rather than anything about this account, so reporting it
    // reveals nothing
    if (err?.code === CustomErrorType.SERVICE_UNAVAILABLE) {
      return res.status(503).json({ message: 'forgotPassword.error.sendingPaused' });
    }
    // Everything else, the cooldown included, is logged and swallowed: telling the caller their
    // request was throttled or failed would tell them the address has an account
    sails.log.error(err);
  }

  return res.ok({ retryAfter: UNIFORM_RETRY_AFTER });
};
