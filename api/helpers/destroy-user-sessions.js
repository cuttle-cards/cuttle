module.exports = {
  friendlyName: 'Destroy User Sessions',

  description: 'Sign out a user\'s other sessions',

  extendedDescription:
    'A session is only checked against the password when it is created, so changing a password '
    + 'leaves every session already signed in to that account still signed in. Call this after a '
    + 'credential change to evict them.\n\n'
    + 'Works through the express-session Store interface rather than any one store\'s internals, '
    + 'so dev (MemoryStore) and production (connect-redis) take the same path. all() is optional '
    + 'in that interface: a store without it cannot be swept, and that is logged rather than '
    + 'failing the credential change that has already happened.',

  inputs: {
    userId: { type: 'number', required: true },
    // The session doing the credential change, which stays signed in
    exceptSessionId: { type: 'string', allowNull: true, defaultsTo: null },
  },

  fn: async ({ userId, exceptSessionId }, exits) => {
    const store = sails.config.session?.store;
    if (typeof store?.all !== 'function' || typeof store?.destroy !== 'function') {
      sails.log.warn(
        `Session store cannot enumerate sessions, so user ${userId}'s other sessions stay signed in`,
      );
      return exits.success(0);
    }

    const stored = await new Promise((resolve, reject) => {
      store.all((err, result) => (err ? reject(err) : resolve(result)));
    });

    // connect-redis answers with an array whose entries carry their own id; MemoryStore answers
    // with an object keyed by session id. Normalize to [ sid, session ] either way
    const entries = Array.isArray(stored)
      ? stored.map((session) => [ session?.id, session ])
      : Object.entries(stored ?? {});

    const doomed = entries.filter(
      ([ sid, session ]) => sid && sid !== exceptSessionId && session?.usr === userId,
    );

    await Promise.all(doomed.map(([ sid ]) => new Promise((resolve) => {
      // One failure must not strand the rest, so log and carry on
      store.destroy(sid, (err) => {
        if (err) {
          sails.log.error(`Could not destroy session ${sid} for user ${userId}: ${err}`);
        }
        return resolve();
      });
    })));

    return exits.success(doomed.length);
  },
};
