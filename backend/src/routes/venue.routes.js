const { Router } = require('express');
const c = require('../controllers/event.controller');
const validate = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const { createVenueSchema } = require('../validators/event.schema');

const router = Router();

router.get('/', c.venues);
router.get('/cities', c.cities);
router.post('/', requireAuth, requireRole('ORGANISER', 'ADMIN'), validate({ body: createVenueSchema }), c.createVenue);

module.exports = router;
