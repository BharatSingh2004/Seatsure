const AppError = require('../utils/AppError');
const { ACCESS_COOKIE, verifyAccessToken } = require('../utils/tokens');

// Authentication: who are you? Reads the JWT from the httpOnly cookie
// (or an "Authorization: Bearer" header, handy for Postman) -> 401 if missing/invalid.
function requireAuth(req, _res, next) {
  const header = req.get('authorization');
  const token = req.cookies?.[ACCESS_COOKIE] || (header?.startsWith('Bearer ') ? header.slice(7) : null);
  if (!token) return next(AppError.unauthorized('Authentication required'));

  try {
    const payload = verifyAccessToken(token);
    req.user = { id: Number(payload.sub), role: payload.role };
    return next();
  } catch (err) {
    const msg = err.name === 'TokenExpiredError' ? 'Access token expired' : 'Invalid access token';
    return next(AppError.unauthorized(msg));
  }
}

// Authorization: are you allowed? Must run AFTER requireAuth -> 403 if wrong role.
function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(AppError.unauthorized());
    if (!roles.includes(req.user.role)) {
      return next(AppError.forbidden(`This action requires role: ${roles.join(' or ')}`));
    }
    return next();
  };
}

module.exports = { requireAuth, requireRole };

// For public routes that show more to logged-in users. Never fails.
function optionalAuth(req, _res, next) {
  const token = req.cookies?.[ACCESS_COOKIE];
  if (token) {
    try {
      const payload = verifyAccessToken(token);
      req.user = { id: Number(payload.sub), role: payload.role };
    } catch { /* ignore: treat as anonymous */ }
  }
  next();
}

module.exports.optionalAuth = optionalAuth;
