const { ZodError } = require('zod');
const { Prisma } = require('@prisma/client');
const AppError = require('../utils/AppError');

// 404 for unknown routes, in the same error format.
function notFound(req, _res, next) {
  next(AppError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
}

// Central error handler. EVERY error response has the shape:
//   { "error": { "code": "...", "message": "...", "details": ... } }
// Express 5 forwards rejected promises from async handlers here automatically.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  let status = 500;
  let code = 'INTERNAL_ERROR';
  let message = 'Something went wrong';
  let details;

  if (err instanceof AppError) {
    ({ status, code, message, details } = err);
  } else if (err instanceof ZodError) {
    status = 400;
    code = 'VALIDATION_ERROR';
    message = 'Request validation failed';
    details = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
  } else if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      status = 409; code = 'CONFLICT';
      message = `Duplicate value for ${[].concat(err.meta?.target ?? 'field').join(', ')}`;
    } else if (err.code === 'P2025') {
      status = 404; code = 'NOT_FOUND'; message = 'Resource not found';
    } else if (err.code === 'P2003') {
      status = 400; code = 'FOREIGN_KEY_VIOLATION'; message = 'Referenced record does not exist';
    }
  } else if (err.type === 'entity.parse.failed') {
    status = 400; code = 'INVALID_JSON'; message = 'Malformed JSON body';
  } else if (err.type === 'entity.too.large') {
    status = 413; code = 'PAYLOAD_TOO_LARGE'; message = 'Request body too large';
  } else if (/violates check constraint/.test(err.message || '')) {
    // A DB CHECK constraint caught something the app missed.
    status = 409; code = 'CONSTRAINT_VIOLATION'; message = 'The change would break a data rule';
  }

  if (status >= 500) {
    // Full detail (stack trace, SQL error) goes to the server log only.
    // The client only ever sees the generic message above.
    console.error(`[error] ${req.method} ${req.originalUrl}`, err);
  }

  const body = { error: { code, message } };
  if (details) body.error.details = details;
  res.status(status).json(body);
}

module.exports = { notFound, errorHandler };
