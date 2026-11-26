const rateLimit = require('express-rate-limit');
const env = require('../config/env');

const errorBody = (message) => ({ error: { code: 'TOO_MANY_REQUESTS', message } });

// Login: stops password brute forcing. Keyed by IP because the attacker is
// not logged in yet.
const loginLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: env.LOGIN_RATE_LIMIT,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: errorBody('Too many login attempts, try again in a minute'),
});

// Booking: stops one account from spamming the booking endpoint (bots
// grabbing all seats). Keyed by user id because it runs after requireAuth.
const bookingLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: env.BOOKING_RATE_LIMIT,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => `user:${req.user.id}`,
  message: errorBody('Too many booking requests, slow down'),
});

// A generous global limit for everything under /api.
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: errorBody('Too many requests'),
});

module.exports = { loginLimiter, bookingLimiter, apiLimiter };
