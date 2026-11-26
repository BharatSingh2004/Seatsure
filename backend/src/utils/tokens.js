const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../config/env');

const ACCESS_COOKIE = 'access_token';
const REFRESH_COOKIE = 'refresh_token';

function signAccessToken(user) {
  // Keep the payload small: id + role is all the middleware needs.
  return jwt.sign({ sub: String(user.id), role: user.role }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.ACCESS_TOKEN_TTL,
  });
}

function verifyAccessToken(token) {
  return jwt.verify(token, env.JWT_ACCESS_SECRET);
}

// Refresh tokens are random opaque strings (not JWTs). Only a SHA-256 hash
// is stored in the refresh_tokens table, so a DB leak does not leak tokens.
function newRefreshToken() {
  return crypto.randomBytes(48).toString('hex');
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

const baseCookie = {
  httpOnly: true, // JavaScript in the browser cannot read it -> XSS cannot steal it
  secure: env.NODE_ENV === 'production', // HTTPS only in production
  sameSite: 'strict', // not sent on cross-site requests -> CSRF protection
};

function setAuthCookies(res, accessToken, refreshToken) {
  res.cookie(ACCESS_COOKIE, accessToken, { ...baseCookie, path: '/', maxAge: 15 * 60 * 1000 });
  res.cookie(REFRESH_COOKIE, refreshToken, {
    ...baseCookie,
    path: '/api/v1/auth', // only sent to the auth endpoints
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  });
}

function clearAuthCookies(res) {
  res.clearCookie(ACCESS_COOKIE, { ...baseCookie, path: '/' });
  res.clearCookie(REFRESH_COOKIE, { ...baseCookie, path: '/api/v1/auth' });
}

module.exports = {
  ACCESS_COOKIE, REFRESH_COOKIE,
  signAccessToken, verifyAccessToken, newRefreshToken, hashToken,
  setAuthCookies, clearAuthCookies,
};
