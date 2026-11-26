const bookingService = require('../services/booking.service');
const { idempotencyHeader } = require('../validators/booking.schema');
const env = require('../config/env');

async function create(req, res) {
  const idempotencyKey = idempotencyHeader.parse(req.get('Idempotency-Key') || undefined);
  const simulatePaymentFailure = env.NODE_ENV !== 'production' && req.get('X-Simulate-Payment-Failure') === 'true';

  const { booking, replayed } = await bookingService.createBooking(req.user.id, req.valid.body, {
    idempotencyKey, simulatePaymentFailure,
  });
  // 201 the first time, 200 when the same Idempotency-Key is replayed.
  res.status(replayed ? 200 : 201).json({ data: booking, replayed });
}

async function mine(req, res) {
  res.json({ data: await bookingService.listMyBookings(req.user.id) });
}

async function getOne(req, res) {
  res.json({ data: await bookingService.getBookingForUser(req.valid.params.id, req.user) });
}

async function cancel(req, res) {
  res.json({ data: await bookingService.cancelBooking(req.valid.params.id, req.user) });
}

module.exports = { create, mine, getOne, cancel };
