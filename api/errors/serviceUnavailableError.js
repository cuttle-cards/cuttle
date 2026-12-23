const CustomErrorType = require('./customErrorType');

/**
 * Thrown when the app can't do the work right now, but the request itself was fine
 * e.g. the daily email send cap has been reached
 */
class ServiceUnavailableError extends Error {
  constructor(message) {
    super(message);
    this.code = CustomErrorType.SERVICE_UNAVAILABLE;
  }
}

module.exports = ServiceUnavailableError;
