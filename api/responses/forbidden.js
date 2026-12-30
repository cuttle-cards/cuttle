// Sails calls custom responses with `this` bound to the request context
/** @this {SailsResponseContext} */
module.exports = function forbidden(reason) {
  const data = reason ?? { message: 'Forbidden' };
  return this.res.status(403).json(data);
};
