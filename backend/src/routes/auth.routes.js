const { Router } = require('express');
const c = require('../controllers/auth.controller');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { loginLimiter } = require('../middleware/rateLimiters');
const { registerSchema, loginSchema } = require('../validators/auth.schema');

const router = Router();

// Order per route: rate limiter -> validation -> controller.
router.post('/register', loginLimiter, validate({ body: registerSchema }), c.register);
router.post('/login', loginLimiter, validate({ body: loginSchema }), c.login);
router.post('/refresh', c.refresh);
router.post('/logout', c.logout);
router.get('/me', requireAuth, c.me);

module.exports = router;
