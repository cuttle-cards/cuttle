const nodemailer = require('nodemailer');
const PendingAuthType = require('../../../utils/PendingAuthType.json');

// Subject and body differ per flow, so the mail says what the code is actually for
const COPY = {
  [PendingAuthType.EMAIL]: {
    subject: 'Your Cuttle verification code',
    purpose: 'verification code',
  },
  [PendingAuthType.PASSWORD]: {
    subject: 'Your Cuttle password reset code',
    purpose: 'password reset code',
  },
  [PendingAuthType.USERNAME]: {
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
    pendingAuthType: {
      type: 'string',
      description: 'Which flow the code is for, choosing the subject and body copy',
      isIn: Object.values(PendingAuthType),
      defaultsTo: PendingAuthType.EMAIL,
    },
  },

  fn: async function ({ email, code, expiresInMinutes, pendingAuthType }, exits) {
    const { GMAIL_USER, GMAIL_APP_PASSWORD } = process.env;
    const { subject, purpose } = COPY[pendingAuthType];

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
