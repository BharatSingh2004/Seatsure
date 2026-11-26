// Errors we throw on purpose. The central error handler turns these into
// { error: { code, message, details } } with the given HTTP status.
class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }

  static badRequest(message, details) { return new AppError(400, 'BAD_REQUEST', message, details); }
  static unauthorized(message = 'Authentication required') { return new AppError(401, 'UNAUTHENTICATED', message); }
  static forbidden(message = 'You are not allowed to do this') { return new AppError(403, 'FORBIDDEN', message); }
  static notFound(message = 'Resource not found') { return new AppError(404, 'NOT_FOUND', message); }
  static conflict(message, details) { return new AppError(409, 'CONFLICT', message, details); }
}

module.exports = AppError;
