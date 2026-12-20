const PendingAuthType = require('../../../utils/PendingAuthType.json');
const BadRequestError = require('../../errors/badRequestError');
const CustomErrorType = require('../../errors/customErrorType');

module.exports = async function (req, res) {
  try {
    const code = typeof req.body.code === 'string' ? req.body.code.trim() : '';
    if (!/^\d{6}$/.test(code)) {
      throw new BadRequestError('forgotPassword.error.invalidCode');
    }

    const user = await User.findOne({ email: req.body.email });
    if (!user) {
      throw new BadRequestError('forgotPassword.error.invalidCode');
    }

    const resetToken = await sails.helpers.pendingAuthChanges.verifyCode(
      user.id,
      PendingAuthType.PASSWORD,
      code,
    );

    return res.ok({ resetToken });
  } catch (err) {
    if (err?.code !== CustomErrorType.BAD_REQUEST) {
      sails.log.error(err);
    }
    // One answer for every failure: unknown address, no pending reset, wrong code, expired code
    // and exhausted attempts are indistinguishable from outside
    return res.badRequest({ message: 'forgotPassword.error.invalidCode' });
  }
};
