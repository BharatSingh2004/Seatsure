const { Router } = require('express');
const c = require('../controllers/event.controller');
const validate = require('../middleware/validate');
const { requireAuth, requireRole, optionalAuth } = require('../middleware/auth');
const { idParam } = require('../validators/common');
const { listEventsQuery, createEventSchema, updateEventSchema } = require('../validators/event.schema');

const router = Router();

// Public
router.get('/', validate({ query: listEventsQuery }), c.list);
router.get('/:id', optionalAuth, validate({ params: idParam }), c.getOne);
router.get('/:id/seats', validate({ params: idParam }), c.seats);

// Organiser / admin. requireAuth (401) must come before requireRole (403).
router.post('/', requireAuth, requireRole('ORGANISER', 'ADMIN'), validate({ body: createEventSchema }), c.create);
router.patch('/:id', requireAuth, requireRole('ORGANISER', 'ADMIN'), validate({ params: idParam, body: updateEventSchema }), c.update);
router.delete('/:id', requireAuth, requireRole('ORGANISER', 'ADMIN'), validate({ params: idParam }), c.cancel);
router.get('/:id/bookings', requireAuth, requireRole('ORGANISER', 'ADMIN'), validate({ params: idParam }), c.bookings);

module.exports = router;
