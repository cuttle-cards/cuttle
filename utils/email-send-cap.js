/**
 * Shared resolution of the daily email send cap, so the helper that reserves a send and the one
 * that reports whether sending is paused can never disagree about the limit or the window.
 */
const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
dayjs.extend(utc);

// Total codes the app may send per rolling 24 hours, kept under gmail's limit of ~500
const DEFAULT_DAILY_SEND_CAP = 400;

const resolveDailyCap = () => Number(process.env.EMAIL_SEND_DAILY_CAP) || DEFAULT_DAILY_SEND_CAP;

const sendWindowStart = () => dayjs.utc().subtract(24, 'hour')
  .toDate();

module.exports = {
  DEFAULT_DAILY_SEND_CAP,
  resolveDailyCap,
  sendWindowStart,
};
