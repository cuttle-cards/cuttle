const nodemailer = require('nodemailer');

module.exports = {
  friendlyName: 'Send Username Email',

  description: 'Emails a user the username their account signs in with',

  inputs: {
    email: {
      type: 'string',
      required: true,
    },
    username: {
      type: 'string',
      required: true,
    },
  },

  fn: async function ({ email, username }, exits) {
    const { GMAIL_USER, GMAIL_APP_PASSWORD } = process.env;

    // Without credentials, log the username locally instead of sending it
    if (!GMAIL_USER || !GMAIL_APP_PASSWORD) {
      if (sails.config.environment === 'production') {
        return exits.error(new Error('Email credentials are not configured'));
      }
      sails.log.info(`Email username reminder for ${email}: ${username}`);
      return exits.success();
    }

    try {
      const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: {
          user: GMAIL_USER,
          pass: GMAIL_APP_PASSWORD,
        },
      });

      await transporter.sendMail({
        from: `Cuttle <${GMAIL_USER}>`,
        to: email,
        subject: 'Your Cuttle username',
        text: `Your Cuttle username is ${username}.\n\n`
          + 'If you didn\'t request this email, you can safely ignore it. Nothing about your '
          + 'account has changed.',
      });

      return exits.success();
    } catch (err) {
      return exits.error(err);
    }
  },
};
