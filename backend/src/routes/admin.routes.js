const { Router } = require('express');
const c = require('../controllers/admin.controller');
const validate = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const { idParam } = require('../validators/common');
const { updateUserSchema, eventStatusSchema, adminEventsQuery } = require('../validators/admin.schema');

const router = Router();

router.use(requireAuth, requireRole('ADMIN')); // whole router is admin-only

router.get('/stats', c.stats);
router.get('/users', c.users);
router.patch('/users/:id', validate({ params: idParam, body: updateUserSchema }), c.updateUser);
router.get('/events', validate({ query: adminEventsQuery }), c.events);
router.patch('/events/:id/status', validate({ params: idParam, body: eventStatusSchema }), c.setEventStatus);

module.exports = router;
