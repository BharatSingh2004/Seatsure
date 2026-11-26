/* eslint-disable no-console */
/**
 * DEMO: two users try to book the LAST seat at exactly the same time.
 *
 *   npm run demo:concurrency            (API must be running: npm run dev)
 *   npm run demo:concurrency -- --direct (no server: calls the service directly)
 *   npm run demo:concurrency -- --unsafe (what happens WITHOUT row locks)
 *
 * Expected: exactly ONE gets 201 Created, the other gets 409 SEAT_TAKEN,
 * and seats_left ends at 0 (never -1). Watch the API terminal: with
 * PRISMA_LOG_QUERIES=true you can see both "SELECT ... FOR UPDATE" queries.
 */
process.env.PRISMA_LOG_QUERIES = 'false';
const prisma = require('../src/config/prisma');
const bookingService = require('../src/services/booking.service');

const API = process.env.API_URL || 'http://localhost:4000/api/v1';
const PLAYERS = ['bob@demo.com', 'charan@demo.com'];
const PASSWORD = 'Password@123';

async function resetDemoEvent() {
  const event = await prisma.event.findFirst({ where: { title: { startsWith: 'Last Seat Demo' } } });
  if (!event) throw new Error('Run `npm run seed` first');
  // Undo earlier runs: cancel any booking our two players hold on this event.
  const old = await prisma.booking.findMany({
    where: { eventId: event.id, status: 'CONFIRMED', user: { email: { in: PLAYERS } } },
  });
  for (const b of old) await bookingService.cancelBooking(b.id, { id: b.userId, role: 'USER' });
  const free = await prisma.seat.findMany({ where: { eventId: event.id, status: 'AVAILABLE' } });
  const fresh = await prisma.event.findUnique({ where: { id: event.id } });
  return { event: fresh, free };
}

async function login(email) {
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  if (!res.ok) throw new Error(`login ${email} failed: ${res.status} ${await res.text()}`);
  // Pull the access_token cookie out of Set-Cookie and send it back as a Cookie header.
  const cookie = res.headers.getSetCookie().find((c) => c.startsWith('access_token=')).split(';')[0];
  return cookie;
}

async function bookViaHttp(email, cookie, eventId, seatId) {
  const t0 = Date.now();
  const res = await fetch(`${API}/bookings`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ eventId, seatIds: [seatId] }),
  });
  const body = await res.json();
  return { email, status: res.status, ms: Date.now() - t0, body: body.error ?? { bookingId: body.data.id } };
}

async function bookDirect(email, eventId, seatId) {
  const user = await prisma.user.findUnique({ where: { email } });
  const t0 = Date.now();
  try {
    const { booking } = await bookingService.createBooking(user.id, { eventId, seatIds: [seatId], paymentMethod: 'UPI' });
    return { email, status: 201, ms: Date.now() - t0, body: { bookingId: booking.id } };
  } catch (e) {
    return { email, status: e.status ?? 500, ms: Date.now() - t0, body: { code: e.code, message: e.message } };
  }
}

// The WRONG way, for comparison: read, wait, then write, with NO row lock.
// Both transactions read "AVAILABLE", both try to book. Only the database's
// CHECK (seats_left >= 0) constraint stops the second one.
async function bookUnsafe(email, eventId, seatId) {
  const user = await prisma.user.findUnique({ where: { email } });
  const t0 = Date.now();
  try {
    const id = await prisma.$transaction(async (tx) => {
      const seat = await tx.seat.findUnique({ where: { id: seatId } }); // plain SELECT, no FOR UPDATE
      if (seat.status !== 'AVAILABLE') throw new Error('seat taken');
      await new Promise((r) => setTimeout(r, 300)); // widen the race window
      await tx.seat.update({ where: { id: seatId }, data: { status: 'BOOKED' } });
      const b = await tx.booking.create({
        data: { userId: user.id, eventId, totalAmount: 0, bookingSeats: { create: [{ seatId, price: 0 }] } },
      });
      await tx.$executeRaw`UPDATE events SET seats_left = seats_left - 1 WHERE id = ${eventId}`;
      return b.id;
    });
    return { email, status: 201, ms: Date.now() - t0, body: { bookingId: id } };
  } catch (e) {
    const msg = (e.message.match(/violates check constraint "[^"]+"/) || [e.message.split('\n').pop()])[0];
    return { email, status: 'DB ERROR', ms: Date.now() - t0, body: { message: msg } };
  }
}

async function main() {
  const unsafe = process.argv.includes('--unsafe');
  const direct = unsafe || process.argv.includes('--direct');
  const { event, free } = await resetDemoEvent();
  if (free.length !== 1) throw new Error(`Expected exactly 1 free seat, found ${free.length}. Run npm run seed.`);
  const seat = free[0];
  console.log(`Event #${event.id} "${event.title}"`);
  console.log(`Before: seats_left = ${event.seatsLeft}, only free seat = ${seat.label} (id ${seat.id})`);
  console.log(`Mode: ${unsafe ? 'UNSAFE (no row locks)' : direct ? 'direct service calls' : `HTTP against ${API}`}\n`);
  console.log(`Firing two bookings for seat ${seat.label} at the same time...`);

  let results;
  if (unsafe) {
    results = await Promise.all(PLAYERS.map((p) => bookUnsafe(p, event.id, seat.id)));
  } else if (direct) {
    results = await Promise.all(PLAYERS.map((p) => bookDirect(p, event.id, seat.id)));
  } else {
    const cookies = await Promise.all(PLAYERS.map(login));
    results = await Promise.all(PLAYERS.map((p, i) => bookViaHttp(p, cookies[i], event.id, seat.id)));
  }
  console.table(results.map((r) => ({ user: r.email, status: r.status, timeMs: r.ms, result: JSON.stringify(r.body) })));

  const after = await prisma.event.findUnique({ where: { id: event.id }, select: { seatsLeft: true } });
  const holders = await prisma.$queryRaw`
    SELECT u.email, b.id AS booking_id, s.label, b.status
    FROM bookings b
    JOIN users u ON u.id = b.user_id
    JOIN booking_seats bs ON bs.booking_id = b.id
    JOIN seats s ON s.id = bs.seat_id
    WHERE s.id = ${seat.id} AND b.status = 'CONFIRMED'`;
  console.log(`After: seats_left = ${after.seatsLeft}`);
  console.log('Confirmed bookings holding that seat:', holders);

  const wins = results.filter((r) => r.status === 201).length;
  if (unsafe) {
    console.log('\nWithout FOR UPDATE both transactions saw the seat as free. The second one was only');
    console.log('stopped because seats_left - 1 would be -1, which violates CHECK (seats_left >= 0).');
    return;
  }
  console.log(wins === 1 && holders.length === 1 && after.seatsLeft === 0
    ? '\nPASS: exactly one booking won, no double booking, seats_left never went below 0.'
    : '\nUNEXPECTED RESULT, check the output above.');
}

main()
  .catch((e) => { console.error(e.message); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
