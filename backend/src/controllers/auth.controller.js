const authService = require('../services/auth.service');
const { REFRESH_COOKIE, setAuthCookies, clearAuthCookies } = require('../utils/tokens');

// Controllers only deal with HTTP (req/res, status codes, cookies).
// Business logic and database access live in the services.

async function register(req, res) {
  const { user, accessToken, refreshToken } = await authService.register(req.valid.body);
  setAuthCookies(res, accessToken, refreshToken);
  res.status(201).json({ data: user });
}

async function login(req, res) {
  const { user, accessToken, refreshToken } = await authService.login(req.valid.body);
  setAuthCookies(res, accessToken, refreshToken);
  res.status(200).json({ data: user });
}

async function refresh(req, res) {
  try {
    const { user, accessToken, refreshToken } = await authService.refresh(req.cookies[REFRESH_COOKIE]);
    setAuthCookies(res, accessToken, refreshToken);
    res.json({ data: user });
  } catch (err) {
    clearAuthCookies(res);
    throw err;
  }
}

async function logout(req, res) {
  await authService.logout(req.cookies[REFRESH_COOKIE]);
  clearAuthCookies(res);
  res.status(204).end();
}

async function me(req, res) {
  res.json({ data: await authService.me(req.user.id) });
}

module.exports = { register, login, refresh, logout, me };
