const CustomErrorType = require('../../errors/customErrorType');

module.exports = async function (req, res) {
  const { email } = req.body;

  // Checked before the account is looked up, so a paused queue answers the same way for every
  // address. Reporting it only on the path that actually sends would let a caller fill the cap
  // through their own accounts and then read the difference to find registered addresses
  if (await sails.helpers.email.sendingIsPaused()) {
    return res.status(503).json({ message: 'forgotUsername.error.sendingPaused' });
  }

  try {
    const user = await User.findOne({ email });
    // No account on this address. Answer exactly as though a reminder went out
    if (user) {
      // Nothing is staged and nothing is verified, so unlike the flows built on
      // PendingAuthChange there is no pending row and no code: the mailbox the username arrives
      // in is the whole proof of control, and there is no second request to authorize. The send
      // is still reserved, because the daily cap protects one provider quota for every flow
      const { release: releaseSend } = await sails.helpers.email.reserveSend(user.id);

      // Deliberately not awaited. An unauthenticated caller must not be able to tell a
      // registered address from an unknown one, and waiting for delivery would time-stamp the
      // real ones: the address with an account takes as long as an email send, the one without
      // returns at once
      (async () => {
        try {
          await sails.helpers.email.sendUsernameEmail(email, user.username);
        } catch (err) {
          // Don't count an email the user never got against the cap
          await releaseSend();
          throw err;
        }
      })().catch((err) => {
        sails.log.error(`Could not deliver a username reminder for user ${user.id}: ${err}`);
      });
    }
  } catch (err) {
    // Backstop for a request that passed the check above and then lost the race to fill the last
    // slot. The window is one request wide and closes as soon as the cap is actually full, after
    // which the check above answers 503 for every address
    if (err?.code === CustomErrorType.SERVICE_UNAVAILABLE) {
      return res.status(503).json({ message: 'forgotUsername.error.sendingPaused' });
    }
    // Everything else is logged and swallowed: telling the caller their request failed would
    // tell them the address has an account
    sails.log.error(err);
  }

  // No body. There is no cooldown to count down, and anything derived from the account would
  // say whether one exists
  return res.ok();
};
