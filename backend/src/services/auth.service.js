const bcrypt = require('bcrypt');
const prisma = require('../config/prisma');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const { signAccessToken, newRefreshToken, hashToken } = require('../utils/tokens');

// bcrypt cost factor: 2^12 rounds. bcrypt generates a random salt per
// password and stores it inside the hash string ($2b$12$<salt><hash>).
// The async bcrypt.hash/compare run on libuv's thread pool, so hashing does
// not block the event loop for other requests.
const BCRYPT_ROUNDS = 12;

const publicUser = { id: true, name: true, email: true, role: true, createdAt: true };

async function issueTokens(user) {
  const accessToken = signAccessToken(user);
  const refreshToken = newRefreshToken();
  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000),
    },
  });
  return { accessToken, refreshToken };
}

async function register({ name, email, password, role }) {
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) throw AppError.conflict('An account with this email already exists');

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const user = await prisma.user.create({
    data: { name, email, passwordHash, role },
    select: publicUser,
  });
  const tokens = await issueTokens(user);
  return { user, ...tokens };
}

async function login({ email, password }) {
  const user = await prisma.user.findUnique({ where: { email } });
  // Same message for "no such user" and "wrong password" so attackers
  // cannot find out which emails are registered.
  const ok = user && (await bcrypt.compare(password, user.passwordHash));
  if (!ok) throw AppError.unauthorized('Invalid email or password');
  if (!user.isActive) throw AppError.forbidden('This account has been disabled');

  const tokens = await issueTokens(user);
  const { passwordHash, isActive, ...safe } = user;
  return { user: safe, ...tokens };
}

// Refresh token ROTATION: the old token is revoked and a new pair issued.
// If a revoked token is used again (someone stole it), every token of that
// user is revoked.
async function refresh(rawToken) {
  if (!rawToken) throw AppError.unauthorized('Refresh token missing');
  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    include: { user: { select: { id: true, name: true, email: true, role: true, isActive: true } } },
  });
  if (!stored) throw AppError.unauthorized('Invalid refresh token');

  if (stored.revokedAt) {
    await prisma.refreshToken.updateMany({
      where: { userId: stored.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    throw AppError.unauthorized('Refresh token reuse detected, please log in again');
  }
  if (stored.expiresAt < new Date()) throw AppError.unauthorized('Refresh token expired');
  if (!stored.user.isActive) throw AppError.forbidden('This account has been disabled');

  await prisma.refreshToken.update({ where: { id: stored.id }, data: { revokedAt: new Date() } });
  const tokens = await issueTokens(stored.user);
  const { isActive, ...user } = stored.user;
  return { user, ...tokens };
}

async function logout(rawToken) {
  if (!rawToken) return;
  await prisma.refreshToken.updateMany({
    where: { tokenHash: hashToken(rawToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

async function me(userId) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: publicUser });
  if (!user) throw AppError.unauthorized('User no longer exists');
  return user;
}

module.exports = { register, login, refresh, logout, me };
