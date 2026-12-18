const PendingAuthType = require('../../../utils/PendingAuthType.json');
const PendingAuthChangeReason = require('../../../utils/PendingAuthChangeReason.json');
const CustomErrorType = require('../../errors/customErrorType');

// This flow is authenticated, so there is no account to probe for: the user is told whether to
// retype the code or request a new one
const MESSAGE_FOR_REASON = {
  [PendingAuthChangeReason.NO_PENDING_CHANGE]: 'emailPreference.error.noPendingEmail',
  [PendingAuthChangeReason.CODE_EXPIRED]: 'emailPreference.error.codeExpired',
  [PendingAuthChangeReason.INVALID_CODE]: 'emailPreference.error.invalidCode',
  [PendingAuthChangeReason.INVALID_TOKEN]: 'emailPreference.error.noPendingEmail',
};

module.exports = async function (req, res) {
  try {
    const code = typeof req.body.code === 'string' ? req.body.code.trim() : '';
    if (!/^\d{6}$/.test(code)) {
      return res.badRequest({ message: 'emailPreference.error.invalidCode' });
    }

    const userId = req.session.usr;
    const pending = await PendingAuthChange.findOne({ user: userId });
    if (!pending || pending.pendingAuthType !== PendingAuthType.EMAIL) {
      return res.badRequest({ message: 'emailPreference.error.noPendingEmail' });
    }
    const requested = pending.payload?.email;

    const token = await sails.helpers.pendingAuthChanges.verifyCode(userId, PendingAuthType.EMAIL, code);

    // Another user verified this email after the code was sent. Checked before the token is
    // spent, so the user keeps their pending change and can retry with a different address
    const owner = await User.findOne({ email: requested });
    if (owner && owner.id !== userId) {
      return res.status(409).json({ message: 'emailPreference.error.emailTaken' });
    }

    // Verifying is the whole change for this flow, so the token is spent straight away. The
    // payload comes back from the row the token was actually spent against, which is the only
    // address this code authorizes -- the read above can be stale if a parallel request replaced
    // the pending change in between, and saving that would verify an address nobody proved
    const spent = await sails.helpers.pendingAuthChanges.consumeToken(userId, PendingAuthType.EMAIL, token);
    const { email, promotional } = spent ?? {};
    if (!email) {
      sails.log.error(`A spent EMAIL token for user ${userId} carried no address: ${JSON.stringify(spent)}`);
      return res.badRequest({ message: 'emailPreference.error.verifyFailed' });
    }

    // Only when the authorized address is not the one already checked above, which is the same
    // race. The unique index below is the last line of defence either way
    if (email !== requested) {
      const authorizedOwner = await User.findOne({ email });
      if (authorizedOwner && authorizedOwner.id !== userId) {
        return res.status(409).json({ message: 'emailPreference.error.emailTaken' });
      }
    }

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
