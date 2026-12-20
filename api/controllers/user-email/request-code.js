const PendingAuthType = require('../../../utils/PendingAuthType.json');
const CustomErrorType = require('../../errors/customErrorType');

module.exports = async function (req, res) {
  try {
    const { email } = req.body;
    const promotional = req.body.promotional === true;
    const userId = req.session.usr;

    // Only tell the caller an email is taken when it's already their own. An address verified by
    // someone else gets a code like any other, and verify rejects it, so only the mailbox owner
    // can learn that it's in use
    const owner = await User.findOne({ email });
    if (owner?.id === userId) {
      return res.status(409).json({ message: 'emailPreference.error.emailTaken' });
    }

    // Staged on the pending change, so abandoning verification leaves the stored email and
    // opt-in alone
    const { retryAfter } = await sails.helpers.pendingAuthChanges.requestCode.with({
      userId,
      pendingAuthType: PendingAuthType.EMAIL,
      email,
      promotional,
    });

    return res.ok({ retryAfter });
  } catch (err) {
    switch (err?.code) {
      case CustomErrorType.TOO_MANY_REQUESTS:
        return res.status(429).json({
          message: 'emailPreference.error.tooManyRequests',
          retryAfter: err.retryAfter,
        });
      case CustomErrorType.SERVICE_UNAVAILABLE:
        return res.status(503).json({ message: 'emailPreference.error.sendingPaused' });
      default:
        sails.log.error(err);
        return res.badRequest({ message: 'emailPreference.error.sendFailed' });
    }
  }
};
