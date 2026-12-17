const PendingType = require('../../../utils/PendingType.json');
const BadRequestError = require('../../errors/badRequestError');
const CustomErrorType = require('../../errors/customErrorType');

module.exports = async function (req, res) {
  try {
    const { email, password } = req.body;
    const resetToken = typeof req.body.resetToken === 'string' ? req.body.resetToken : '';
    if (!resetToken) {
      throw new BadRequestError('forgotPassword.error.invalidToken');
    }

    const user = await User.findOne({ email });
    if (!user) {
      throw new BadRequestError('forgotPassword.error.invalidToken');
    }

    // Spends the token and destroys the pending row, so it can't reset a password twice
    await sails.helpers.pendingChanges.consumeToken(user.id, PendingType.PASSWORD, resetToken);

    const encryptedPassword = await sails.hooks['custompasswordhook'].encryptPass(password);
    await User.updateOne({ id: user.id }).set({ encryptedPassword });

    // They control the mailbox and just chose the password, so a second login screen would add
    // friction and no security
    req.session.loggedIn = true;
    req.session.usr = user.id;

    return res.ok(user.id);
  } catch (err) {
    // Every bad request here is a token the server won't accept -- missing, forged, expired,
    // already spent, or minted for a different change. The helper's reason is for the log, not
    // for the user, so it never reaches the response
    if (err?.code === CustomErrorType.BAD_REQUEST) {
      return res.badRequest({ message: 'forgotPassword.error.invalidToken' });
    }
    sails.log.error(err);
    return res.badRequest({ message: 'forgotPassword.error.resetFailed' });
  }
};
