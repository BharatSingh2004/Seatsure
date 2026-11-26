/* eslint-disable no-console */
// Seed script: wipes the tables and inserts realistic demo data.
// Run with: npm run seed   (also runs automatically after `prisma migrate reset`)
process.env.PRISMA_LOG_QUERIES = 'false'; // keep seed output readable

const bcrypt = require('bcrypt');
const prisma = require('../src/config/prisma');
const bookingService = require('../src/services/booking.service');

const PASSWORD = 'Password@123';

const venues = [
  { name: 'HICC Novotel', address: 'Madhapur', city: 'Hyderabad', capacity: 500 },
  { name: 'Shilpakala Vedika', address: 'Hitech City', city: 'Hyderabad', capacity: 300 },
  { name: 'Palace Grounds', address: 'Jayamahal Road', city: 'Bengaluru', capacity: 800 },
  { name: 'Chowdiah Memorial Hall', address: 'Malleshwaram', city: 'Bengaluru', capacity: 200 },
  { name: 'NSCI Dome', address: 'Worli', city: 'Mumbai', capacity: 600 },
  { name: 'Siri Fort Auditorium', address: 'Khel Gaon Marg', city: 'Delhi', capacity: 400 },
  { name: 'Music Academy', address: 'TTK Road', city: 'Chennai', capacity: 250 },
  { name: 'Balgandharva Rang Mandir', address: 'JM Road', city: 'Pune', capacity: 150 },
];

const eventTemplates = [
  ['Arijit Singh Live', 'Music', 1499],
  ['Stand-up Night with Zakir', 'Comedy', 799],
  ['React India Meetup', 'Tech', 0],
  ['Node.js Workshop', 'Tech', 499],
  ['Classical Carnatic Evening', 'Music', 599],
  ['Startup Pitch Day', 'Business', 299],
  ['Bollywood Retro Night', 'Music', 999],
  ['Open Mic Poetry', 'Arts', 149],
  ['AI and You: Panel', 'Tech', 349],
  ['Kathak Dance Recital', 'Arts', 449],
  ['IPL Screening Party', 'Sports', 199],
  ['Photography Walk & Talk', 'Arts', 249],
];

function daysFromNow(d, hour = 19) {
  const dt = new Date();
  dt.setDate(dt.getDate() + d);
  dt.setHours(hour, 0, 0, 0);
  return dt;
}

async function main() {
  console.log('Clearing tables...');
  // TRUNCATE ... RESTART IDENTITY CASCADE resets ids so the demo is repeatable.
  await prisma.$executeRawUnsafe(
    'TRUNCATE payments, booking_seats, bookings, seats, events, venues, refresh_tokens, users RESTART IDENTITY CASCADE',
  );

  console.log('Creating users...');
  const hash = await bcrypt.hash(PASSWORD, 12);
  const mk = (name, email, role) => prisma.user.create({ data: { name, email, role, passwordHash: hash } });
  const admin = await mk('Admin', 'admin@demo.com', 'ADMIN');
  const org1 = await mk('Priya Organiser', 'priya@demo.com', 'ORGANISER');
  const org2 = await mk('Rahul Organiser', 'rahul@demo.com', 'ORGANISER');
  const users = [];
  for (const [name, email] of [
    ['Alice', 'alice@demo.com'], ['Bob', 'bob@demo.com'], ['Charan', 'charan@demo.com'],
    ['Divya', 'divya@demo.com'], ['Esha', 'esha@demo.com'],
  ]) users.push(await mk(name, email, 'USER'));

  console.log('Creating venues...');
  const venueRows = [];
  for (const v of venues) venueRows.push(await prisma.venue.create({ data: v }));

  console.log('Creating events and seats...');
  const events = [];
  let i = 0;
  for (const venue of venueRows) {
    for (let k = 0; k < 3; k += 1) {
      const [title, category, price] = eventTemplates[i % eventTemplates.length];
      const rows = 4 + (i % 3); // 4-6 rows
      const perRow = 8 + (i % 2) * 2; // 8 or 10 seats per row
      const status = i % 8 === 7 ? 'PENDING' : 'APPROVED';
      const event = await prisma.event.create({
        data: {
          title: `${title} - ${venue.city}`,
          description: `${title} at ${venue.name}, ${venue.city}. Limited seats, book early!`,
          category, price, status,
          startsAt: daysFromNow(3 + i * 2, 17 + (i % 4)),
          venueId: venue.id,
          organiserId: i % 2 === 0 ? org1.id : org2.id,
          totalSeats: rows * perRow,
          seatsLeft: rows * perRow,
        },
      });
      const seats = [];
      for (let r = 0; r < rows; r += 1) {
        const rowLabel = String.fromCharCode(65 + r);
        for (let n = 1; n <= perRow; n += 1) seats.push({ eventId: event.id, rowLabel, seatNo: n, label: `${rowLabel}${n}` });
      }
      await prisma.seat.createMany({ data: seats });
      events.push(event);
      i += 1;
    }
  }

  // A tiny event used to demo "two people want the last seat".
  const lastSeat = await prisma.event.create({
    data: {
      title: 'Last Seat Demo - Exclusive Masterclass', description: 'Only 2 seats. Used to demo concurrency.',
      category: 'Tech', price: 999, status: 'APPROVED', startsAt: daysFromNow(10, 18),
      venueId: venueRows[0].id, organiserId: org1.id, totalSeats: 2, seatsLeft: 2,
    },
  });
  await prisma.seat.createMany({
    data: [1, 2].map((n) => ({ eventId: lastSeat.id, rowLabel: 'A', seatNo: n, label: `A${n}` })),
  });

  console.log('Creating bookings through the real booking transaction...');
  const approved = events.filter((e) => e.status === 'APPROVED');
  let count = 0;
  for (let b = 0; b < 30; b += 1) {
    const user = users[b % users.length];
    const event = approved[(b * 7) % approved.length];
    const free = await prisma.seat.findMany({ where: { eventId: event.id, status: 'AVAILABLE' }, take: 1 + (b % 3), orderBy: { id: 'asc' } });
    if (!free.length) continue;
    await bookingService.createBooking(user.id, {
      eventId: event.id, seatIds: free.map((s) => s.id), paymentMethod: ['UPI', 'CARD', 'NETBANKING'][b % 3],
    });
    count += 1;
  }
  // Book one of the two "last seat" seats so exactly ONE is left.
  const [a1] = await prisma.seat.findMany({ where: { eventId: lastSeat.id }, orderBy: { id: 'asc' }, take: 1 });
  await bookingService.createBooking(users[4].id, { eventId: lastSeat.id, seatIds: [a1.id], paymentMethod: 'UPI' });

  // Cancel a couple so "cancelled" rows and refunds exist too.
  const toCancel = await prisma.booking.findMany({ take: 2, orderBy: { id: 'asc' } });
  for (const bk of toCancel) await bookingService.cancelBooking(bk.id, { id: bk.userId, role: 'USER' });

  console.log(`\nSeeded: ${users.length + 3} users, ${venueRows.length} venues, ${events.length + 1} events, ${count + 1} bookings.`);
  console.log(`All accounts use the password: ${PASSWORD}`);
  console.log('  admin@demo.com (ADMIN), priya@demo.com / rahul@demo.com (ORGANISER), alice|bob|charan|divya|esha@demo.com (USER)');
  console.log(`  "Last Seat Demo" event id = ${lastSeat.id} (1 seat left)`);
  void admin;
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
