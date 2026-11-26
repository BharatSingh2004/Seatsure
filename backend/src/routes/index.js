const { Router } = require('express');
const prisma = require('../config/prisma');

const router = Router();

router.get('/health', async (_req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  res.json({ status: 'ok', time: new Date().toISOString() });
});

router.use('/auth', require('./auth.routes'));
router.use('/events', require('./event.routes'));
router.use('/venues', require('./venue.routes'));
router.use('/bookings', require('./booking.routes'));
router.use('/organiser', require('./organiser.routes'));
router.use('/admin', require('./admin.routes'));

module.exports = router;
