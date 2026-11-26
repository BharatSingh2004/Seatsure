const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const morgan = require('morgan');
const { Prisma } = require('@prisma/client');
const env = require('./config/env');
const routes = require('./routes');
const { apiLimiter } = require('./middleware/rateLimiters');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();

// Prisma returns DECIMAL columns as Decimal objects: send them as numbers.
// (this[key] is the original value, before Decimal.toJSON turned it into a string.)
app.set('json replacer', function decimalToNumber(key, value) {
  return Prisma.Decimal.isDecimal(this[key]) ? Number(this[key]) : value;
});
app.disable('x-powered-by');

// ---- Global middleware. ORDER MATTERS. ------------------------------------
// 1. helmet first, so security headers are set on EVERY response, even errors
//    and 429s produced further down.
app.use(helmet());
// 2. CORS before any route, so the browser's preflight (OPTIONS) is answered.
//    Only our React app's origin may send cookies to this API.
app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
// 3. Request logging.
app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'));
// 4. Body + cookie parsing, before validation/auth that read req.body / req.cookies.
//    10kb limit: huge JSON bodies are rejected with 413.
app.use(express.json({ limit: '10kb' }));
app.use(cookieParser());
// 5. Global rate limit, then the versioned API routes.
app.use('/api', apiLimiter);
app.use('/api/v1', routes);
// 6. Unknown route -> 404, then the central error handler LAST
//    (Express recognises it by its 4 arguments).
app.use(notFound);
app.use(errorHandler);

module.exports = app;
