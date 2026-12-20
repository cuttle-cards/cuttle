const { resolveDailyCap, sendWindowStart } = require('../../../utils/email-send-cap');

module.exports = {
  friendlyName: 'Sending Is Paused',

  description: 'Whether the shared daily send cap has been reached',

  extendedDescription:
    'A read-only check that depends on nothing about the caller. Flows that must not reveal '
    + 'whether an address belongs to an account call this before they look the account up, so a '
    + 'full quota answers the same way for every address. Reserving a send is still what '
    + 'enforces the cap; this only reports it.',

  fn: async (_unused, exits) => {
    const sentToday = await EmailSend.count({ createdAt: { '>=': sendWindowStart() } });
    return exits.success(sentToday >= resolveDailyCap());
  },
};
