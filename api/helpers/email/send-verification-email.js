const nodemailer = require('nodemailer');
const PendingType = require('../../../utils/PendingType.json');

// Subject and body differ per flow, so the mail says what the code is actually for
const COPY = {
  [PendingType.EMAIL]: {
    subject: 'Your Cuttle verification code',
    purpose: 'verification code',
  },
  [PendingType.PASSWORD]: {
    subject: 'Your Cuttle password reset code',
    purpose: 'password reset code',
  },
  [PendingType.USERNAME]: {
    subject: 'Your Cuttle username change code',
    purpose: 'username change code',
  },
};

module.exports = {
  friendlyName: 'Send Verification Email',

  description: 'Emails a 6 digit verification code using the configured gmail account',

  inputs: {
    email: {
      type: 'string',
      required: true,
    },
    code: {
      type: 'string',
      required: true,
    },
    expiresInMinutes: {
      type: 'number',
      required: true,
    },
    pendingType: {
      type: 'string',
      description: 'Which flow the code is for, choosing the subject and body copy',
      isIn: Object.values(PendingType),
      defaultsTo: PendingType.EMAIL,
    },
  },

  fn: async function ({ email, code, expiresInMinutes, pendingType }, exits) {
    const { GMAIL_USER, GMAIL_APP_PASSWORD } = process.env;
    const { subject, purpose } = COPY[pendingType];

    // Without credentials, log the code locally instead of sending it
    if (!GMAIL_USER || !GMAIL_APP_PASSWORD) {
      if (sails.config.environment === 'production') {
        return exits.error(new Error('Email credentials are not configured'));
      }
      sails.log.info(`Email ${purpose} for ${email}: ${code}`);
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
        subject,
        text: `Your Cuttle ${purpose} is ${code}. It expires in ${expiresInMinutes} minutes.\n\n`
          + 'If you didn\'t request this code, you can safely ignore this email.',
      });

      return exits.success();
    } catch (err) {
      return exits.error(err);
    }
  },
};
