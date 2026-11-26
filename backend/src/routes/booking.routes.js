const { Router } = require('express');
const c = require('../controllers/booking.controller');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { bookingLimiter } = require('../middleware/rateLimiters');
const { idParam } = require('../validators/common');
const { createBookingSchema } = require('../validators/booking.schema');

const router = Router();

router.use(requireAuth); // every booking route needs a logged-in user

// POST /api/v1/bookings: requireAuth -> bookingLimiter (per user) -> validate -> controller
router.post('/', bookingLimiter, validate({ body: createBookingSchema }), c.create);
router.get('/me', c.mine);
router.get('/:id', validate({ params: idParam }), c.getOne);
router.patch('/:id/cancel', validate({ params: idParam }), c.cancel);

module.exports = router;
