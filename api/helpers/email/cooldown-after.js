// Wait before each new code, growing with every code sent since the user last succeeded. Real
// users rarely get past the first step, but an account that never finishes slows to one code an hour
const COOLDOWN_STEPS_SECONDS = [ 60, 120, 300, 900, 3600 ];

module.exports = {
  friendlyName: 'Cooldown After',

  description: 'Seconds a user must wait before another code may be sent to them',

  inputs: {
    sends: {
      type: 'number',
      description: 'Codes sent to this user since they last completed a verification',
      required: true,
    },
  },

  sync: true,

  fn: ({ sends }, exits) => {
    if (sends <= 0) {
      return exits.success(0);
    }
    return exits.success(COOLDOWN_STEPS_SECONDS[Math.min(sends, COOLDOWN_STEPS_SECONDS.length) - 1]);
  },
};
