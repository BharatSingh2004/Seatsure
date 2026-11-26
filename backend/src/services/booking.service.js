const crypto = require('crypto');
const { Prisma } = require('@prisma/client');
const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');

/**
 * Book seats for an event. This is the most important operation in the app.
 *
 * Everything below runs in ONE database transaction (atomicity): we
 *   1. lock the event row           SELECT ... FROM events WHERE id = $1 FOR UPDATE
 *   2. lock the chosen seat rows    SELECT ... FROM seats  WHERE id = ANY($2) FOR UPDATE
 *   3. check every seat is still AVAILABLE
 *   4. mark the seats BOOKED
 *   5. insert the booking, its booking_seats rows and the payment
 *   6. decrement events.seats_left (the denormalized counter)
 * If ANY step throws, PostgreSQL rolls the whole thing back: no booking
 * without seats, no seats marked BOOKED without a booking, no wrong counter.
 *
 * Concurrency: isolation level is READ COMMITTED (PostgreSQL's default) plus
 * explicit row locks. When two users try to book the last seat at the same
 * moment, the second transaction WAITS at step 1 until the first commits,
 * then re-reads the row, sees the seat is BOOKED and gets 409 Conflict.
 * Locking the event row first gives every booking for an event the same
 * lock order, so two bookings can never deadlock each other.
 */
async function createBooking(userId, { eventId, seatIds, paymentMethod }, { idempotencyKey, simulatePaymentFailure } = {}) {
  // Idempotency: if the client retries the same POST with the same
  // Idempotency-Key, return the booking that was already created.
  if (idempotencyKey) {
    const existing = await findByIdempotencyKey(userId, idempotencyKey);
    if (existing) return { booking: existing, replayed: true };
  }

  try {
    const booking = await prisma.$transaction(
      async (tx) => {
        // 1. Lock the event row.
        const [event] = await tx.$queryRaw`
          SELECT id, status, price, seats_left, starts_at
          FROM events WHERE id = ${eventId}
          FOR UPDATE`;
        if (!event) throw AppError.notFound('Event not found');
        if (event.status !== 'APPROVED') throw AppError.conflict('This event is not open for booking');
        if (event.starts_at < new Date()) throw AppError.conflict('This event has already started');

        // 2. Lock the requested seats (always in id order).
        const seats = await tx.$queryRaw`
          SELECT id, label, status
          FROM seats
          WHERE event_id = ${eventId} AND id = ANY(${seatIds}::int[])
          ORDER BY id
          FOR UPDATE`;
        if (seats.length !== seatIds.length) {
          throw AppError.badRequest('One or more seats do not belong to this event');
        }

        // 3. Are they all still free?
        const taken = seats.filter((s) => s.status !== 'AVAILABLE').map((s) => s.label);
        if (taken.length) {
          throw new AppError(409, 'SEAT_TAKEN', `Seat(s) already booked: ${taken.join(', ')}`, { seats: taken });
        }

        // 4. Mark seats as booked.
        await tx.seat.updateMany({ where: { id: { in: seatIds } }, data: { status: 'BOOKED' } });

        // 5. Booking + booking_seats (M:N rows) + payment, as one nested insert.
        const price = new Prisma.Decimal(event.price);
        const total = price.mul(seatIds.length);
        const created = await tx.booking.create({
          data: {
            userId,
            eventId,
            totalAmount: total,
            idempotencyKey: idempotencyKey ?? null,
            bookingSeats: { create: seatIds.map((seatId) => ({ seatId, price })) },
          },
        });

        // Mock payment gateway. In development you can force a failure to
        // show that the whole transaction rolls back.
        if (simulatePaymentFailure) {
          throw new AppError(402, 'PAYMENT_FAILED', 'Payment failed, nothing was booked (transaction rolled back)');
        }
        await tx.payment.create({
          data: {
            bookingId: created.id,
            amount: total,
            method: paymentMethod,
            status: 'SUCCESS',
            transactionRef: `TXN-${crypto.randomUUID()}`,
          },
        });

        // 6. Keep the denormalized counter in sync. The CHECK constraint
        //    seats_left >= 0 is the last line of defence if this ever goes wrong.
        await tx.$executeRaw`
          UPDATE events SET seats_left = seats_left - ${seatIds.length}, updated_at = now()
          WHERE id = ${eventId}`;

        return created;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, maxWait: 5000, timeout: 10000 },
    );

    return { booking: await getBookingDetails(booking.id), replayed: false };
  } catch (err) {
    // Two requests with the same Idempotency-Key raced: the UNIQUE
    // constraint on bookings.idempotency_key stopped the second one.
    if (idempotencyKey && err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      const existing = await findByIdempotencyKey(userId, idempotencyKey);
      if (existing) return { booking: existing, replayed: true };
    }
    throw err;
  }
}

async function findByIdempotencyKey(userId, key) {
  const b = await prisma.booking.findUnique({ where: { idempotencyKey: key }, select: { id: true, userId: true } });
  if (!b) return null;
  if (b.userId !== userId) throw AppError.conflict('Idempotency-Key already used');
  return getBookingDetails(b.id);
}

const bookingDetailsSelect = {
  id: true, status: true, totalAmount: true, createdAt: true, cancelledAt: true, userId: true,
  event: {
    select: { id: true, title: true, startsAt: true, venue: { select: { name: true, city: true } } },
  },
  bookingSeats: { select: { price: true, seat: { select: { id: true, label: true } } } },
  payment: { select: { method: true, status: true, transactionRef: true, amount: true } },
};

function getBookingDetails(id) {
  return prisma.booking.findUnique({ where: { id }, select: bookingDetailsSelect });
}

// "My bookings": only rows where user_id = the logged-in user.
async function listMyBookings(userId) {
  return prisma.booking.findMany({
    where: { userId },
    select: bookingDetailsSelect,
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
}

// Ownership check: User A cannot read User B's booking (admins can).
async function getBookingForUser(id, user) {
  const booking = await getBookingDetails(id);
  if (!booking) throw AppError.notFound('Booking not found');
  if (booking.userId !== user.id && user.role !== 'ADMIN') {
    throw AppError.forbidden('You can only view your own bookings');
  }
  return booking;
}

/**
 * Cancel a booking: the reverse of createBooking, also in one transaction.
 * Seats go back to AVAILABLE, seats_left goes up, payment is REFUNDED.
 */
async function cancelBooking(id, user) {
  await prisma.$transaction(async (tx) => {
    const [booking] = await tx.$queryRaw`
      SELECT id, user_id, event_id, status FROM bookings WHERE id = ${id} FOR UPDATE`;
    if (!booking) throw AppError.notFound('Booking not found');
    if (booking.user_id !== user.id && user.role !== 'ADMIN') {
      throw AppError.forbidden('You can only cancel your own bookings');
    }
    if (booking.status === 'CANCELLED') throw AppError.conflict('Booking is already cancelled');

    // Same lock order as createBooking: event row first.
    await tx.$queryRaw`SELECT id FROM events WHERE id = ${booking.event_id} FOR UPDATE`;

    const rows = await tx.bookingSeat.findMany({ where: { bookingId: id }, select: { seatId: true } });
    const seatIds = rows.map((r) => r.seatId);

    await tx.seat.updateMany({ where: { id: { in: seatIds } }, data: { status: 'AVAILABLE' } });
    await tx.$executeRaw`
      UPDATE events SET seats_left = seats_left + ${seatIds.length}, updated_at = now()
      WHERE id = ${booking.event_id}`;
    await tx.booking.update({ where: { id }, data: { status: 'CANCELLED', cancelledAt: new Date() } });
    await tx.payment.updateMany({ where: { bookingId: id }, data: { status: 'REFUNDED' } });
  });

  return getBookingDetails(id);
}

module.exports = { createBooking, listMyBookings, getBookingForUser, cancelBooking };
