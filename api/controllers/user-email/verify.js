const PendingType = require('../../../utils/PendingType.json');
const PendingChangeReason = require('../../../utils/PendingChangeReason.json');
const CustomErrorType = require('../../errors/customErrorType');

// This flow is authenticated, so there is no account to probe for: the user is told whether to
// retype the code or request a new one
const MESSAGE_FOR_REASON = {
  [PendingChangeReason.NO_PENDING_CHANGE]: 'emailPreference.error.noPendingEmail',
  [PendingChangeReason.CODE_EXPIRED]: 'emailPreference.error.codeExpired',
  [PendingChangeReason.INVALID_CODE]: 'emailPreference.error.invalidCode',
  [PendingChangeReason.INVALID_TOKEN]: 'emailPreference.error.noPendingEmail',
};

module.exports = async function (req, res) {
  try {
    const code = typeof req.body.code === 'string' ? req.body.code.trim() : '';
    if (!/^\d{6}$/.test(code)) {
      return res.badRequest({ message: 'emailPreference.error.invalidCode' });
    }

    const userId = req.session.usr;
    const pending = await PendingChange.findOne({ user: userId });
    if (!pending || pending.pendingType !== PendingType.EMAIL) {
      return res.badRequest({ message: 'emailPreference.error.noPendingEmail' });
    }
    const { email, promotional } = pending.payload;

    const token = await sails.helpers.pendingChanges.verifyCode(userId, PendingType.EMAIL, code);

    // Another user verified this email after the code was sent. Checked before the token is
    // spent, so the user keeps their pending change and can retry with a different address
    const owner = await User.findOne({ email });
    if (owner && owner.id !== userId) {
      return res.status(409).json({ message: 'emailPreference.error.emailTaken' });
    }

    // Verifying is the whole change for this flow, so the token is spent straight away
    await sails.helpers.pendingChanges.consumeToken(userId, PendingType.EMAIL, token);

    let saved;
    try {
      saved = await User.updateOne({ id: userId }).set({ email, promotional });
    } catch (err) {
      // Postgres unique index caught a concurrent verification of the same email
      if (err.code === 'E_UNIQUE') {
        return res.status(409).json({ message: 'emailPreference.error.emailTaken' });
      }
      throw err;
    }

    return res.ok({ email: saved.email, promotional: saved.promotional });
  } catch (err) {
    if (err?.code === CustomErrorType.BAD_REQUEST) {
      return res.badRequest({
        message: MESSAGE_FOR_REASON[err.reason] ?? 'emailPreference.error.verifyFailed',
      });
    }
    sails.log.error(err);
    return res.badRequest({ message: 'emailPreference.error.verifyFailed' });
  }
};
