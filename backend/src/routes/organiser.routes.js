const { Router } = require('express');
const c = require('../controllers/event.controller');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = Router();

router.use(requireAuth, requireRole('ORGANISER', 'ADMIN'));
router.get('/events', c.mine);

module.exports = router;
