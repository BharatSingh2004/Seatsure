const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');

// Only the columns the list page needs, plus venue name/city in the SAME
// query (no N+1: we never loop over events and query the venue each time).
const listSelect = {
  id: true, title: true, category: true, startsAt: true, price: true,
  totalSeats: true, seatsLeft: true, status: true,
  venue: { select: { name: true, city: true } },
};

const SORT_FIELDS = { date: 'startsAt', price: 'price', title: 'title', seatsLeft: 'seatsLeft' };

function buildWhere(f, base = {}) {
  const where = { ...base };
  // Title search is ILIKE '%q%', which a normal B-tree index cannot help with.
  // (A pg_trgm GIN index could; not worth the write cost at our size.)
  if (f.q) where.title = { contains: f.q, mode: 'insensitive' };
  if (f.category) where.category = f.category;
  // Exact match (the UI sends a value from the /venues/cities dropdown), so
  // PostgreSQL can use the B-tree index venues_city_idx.
  if (f.city) where.venue = { city: f.city };
  if (f.from || f.to) where.startsAt = { ...(f.from && { gte: f.from }), ...(f.to && { lte: f.to }) };
  if (f.minPrice !== undefined || f.maxPrice !== undefined) {
    where.price = {
      ...(f.minPrice !== undefined && { gte: f.minPrice }),
      ...(f.maxPrice !== undefined && { lte: f.maxPrice }),
    };
  }
  return where;
}

// GET /events : filters + sorting + capped pagination (limit <= 50).
async function listEvents(filters) {
  const where = buildWhere(filters, {
    status: 'APPROVED',
    startsAt: { gte: new Date() }, // upcoming only, unless from/to is given
  });
  const { page, limit } = filters;
  const orderBy = [{ [SORT_FIELDS[filters.sort]]: filters.order }, { id: 'asc' }]; // id = stable tiebreak

  // Two queries in one round trip: the page of rows and the total count.
  const [data, total] = await prisma.$transaction([
    prisma.event.findMany({ where, select: listSelect, orderBy, skip: (page - 1) * limit, take: limit }),
    prisma.event.count({ where }),
  ]);

  return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

async function getEvent(id, user) {
  const event = await prisma.event.findUnique({
    where: { id },
    select: {
      ...listSelect, description: true, organiserId: true,
      venue: { select: { id: true, name: true, address: true, city: true } },
      organiser: { select: { id: true, name: true } },
    },
  });
  // Unapproved events are only visible to their organiser and admins.
  const canSeeHidden = user && (user.role === 'ADMIN' || user.id === event?.organiserId);
  if (!event || (event.status !== 'APPROVED' && !canSeeHidden)) throw AppError.notFound('Event not found');
  return event;
}

async function getSeatMap(eventId) {
  const event = await prisma.event.findUnique({ where: { id: eventId }, select: { id: true } });
  if (!event) throw AppError.notFound('Event not found');
  return prisma.seat.findMany({
    where: { eventId },
    select: { id: true, label: true, rowLabel: true, seatNo: true, status: true },
    orderBy: [{ rowLabel: 'asc' }, { seatNo: 'asc' }],
  });
}

// Creating an event also creates all of its seats. Both happen in ONE
// transaction: either the event and every seat exist, or nothing does.
async function createEvent(organiserId, input) {
  const venue = await prisma.venue.findUnique({ where: { id: input.venueId } });
  if (!venue) throw AppError.badRequest('Venue does not exist');
  const totalSeats = input.rows * input.seatsPerRow;
  if (totalSeats > venue.capacity) {
    throw AppError.badRequest(`Venue capacity is ${venue.capacity}, but layout has ${totalSeats} seats`);
  }

  return prisma.$transaction(async (tx) => {
    const event = await tx.event.create({
      data: {
        title: input.title, description: input.description, category: input.category,
        startsAt: input.startsAt, price: input.price, venueId: input.venueId, organiserId,
        totalSeats, seatsLeft: totalSeats, status: 'PENDING',
      },
    });
    const seats = [];
    for (let r = 0; r < input.rows; r += 1) {
      const rowLabel = String.fromCharCode(65 + r);
      for (let n = 1; n <= input.seatsPerRow; n += 1) {
        seats.push({ eventId: event.id, rowLabel, seatNo: n, label: `${rowLabel}${n}` });
      }
    }
    await tx.seat.createMany({ data: seats }); // one multi-row INSERT, not one per seat
    return event;
  });
}

// Ownership check: organisers may only touch their own events; admins any.
async function assertCanManage(eventId, user) {
  const event = await prisma.event.findUnique({ where: { id: eventId }, select: { id: true, organiserId: true, status: true } });
  if (!event) throw AppError.notFound('Event not found');
  if (user.role !== 'ADMIN' && event.organiserId !== user.id) {
    throw AppError.forbidden('You can only manage your own events');
  }
  return event;
}

async function updateEvent(eventId, user, data) {
  const event = await assertCanManage(eventId, user);
  if (event.status === 'CANCELLED') throw AppError.conflict('Cancelled events cannot be edited');
  return prisma.event.update({ where: { id: eventId }, data, select: listSelect });
}

async function cancelEvent(eventId, user) {
  await assertCanManage(eventId, user);
  return prisma.event.update({ where: { id: eventId }, data: { status: 'CANCELLED' }, select: listSelect });
}

async function listOrganiserEvents(organiserId) {
  return prisma.event.findMany({
    where: { organiserId },
    select: { ...listSelect, _count: { select: { bookings: { where: { status: 'CONFIRMED' } } } } },
    orderBy: { startsAt: 'asc' },
  });
}

// Attendee list for one event: bookings + user + seat labels, fetched with
// nested selects (Prisma batches these into a few queries, not one per row).
async function listEventBookings(eventId, user) {
  await assertCanManage(eventId, user);
  return prisma.booking.findMany({
    where: { eventId },
    select: {
      id: true, status: true, totalAmount: true, createdAt: true,
      user: { select: { id: true, name: true, email: true } },
      bookingSeats: { select: { seat: { select: { label: true } } } },
    },
    orderBy: { createdAt: 'desc' },
  });
}

async function listVenues() {
  return prisma.venue.findMany({ orderBy: [{ city: 'asc' }, { name: 'asc' }] });
}

async function createVenue(data) {
  return prisma.venue.create({ data });
}

async function listCities() {
  const rows = await prisma.venue.findMany({ distinct: ['city'], select: { city: true }, orderBy: { city: 'asc' } });
  return rows.map((r) => r.city);
}

module.exports = {
  listEvents, getEvent, getSeatMap, createEvent, updateEvent, cancelEvent,
  listOrganiserEvents, listEventBookings, listVenues, createVenue, listCities,
};
