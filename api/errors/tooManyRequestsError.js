const CustomErrorType = require('./customErrorType');

/**
 * Thrown when a caller must wait before retrying. `retryAfter` is the number of
 * seconds left, so the response can tell the client what to count down
 */
class TooManyRequestsError extends Error {
  constructor(message, retryAfter = 0) {
    super(message);
    this.code = CustomErrorType.TOO_MANY_REQUESTS;
    this.retryAfter = retryAfter;
  }
}

module.exports = TooManyRequestsError;
