const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');

async function listUsers() {
  return prisma.user.findMany({
    select: {
      id: true, name: true, email: true, role: true, isActive: true, createdAt: true,
      _count: { select: { bookings: true, events: true } },
    },
    orderBy: { id: 'asc' },
  });
}

async function updateUser(adminId, userId, data) {
  if (adminId === userId) throw AppError.badRequest('Admins cannot change their own role or status');
  const user = await prisma.user.update({
    where: { id: userId },
    data,
    select: { id: true, name: true, email: true, role: true, isActive: true },
  });
  if (data.isActive === false) {
    // Disabling a user logs them out everywhere.
    await prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
  }
  return user;
}

async function listEvents({ status }) {
  return prisma.event.findMany({
    where: status ? { status } : {},
    select: {
      id: true, title: true, startsAt: true, status: true, totalSeats: true, seatsLeft: true, price: true,
      venue: { select: { name: true, city: true } },
      organiser: { select: { id: true, name: true } },
    },
    orderBy: [{ status: 'asc' }, { startsAt: 'asc' }],
  });
}

async function setEventStatus(eventId, status) {
  return prisma.event.update({ where: { id: eventId }, data: { status }, select: { id: true, title: true, status: true } });
}

// Dashboard numbers, computed with SQL aggregates in the database.
async function stats() {
  const [users, events, bookings, revenue] = await prisma.$transaction([
    prisma.user.count(),
    prisma.event.groupBy({ by: ['status'], _count: { _all: true }, orderBy: { status: 'asc' } }),
    prisma.booking.count({ where: { status: 'CONFIRMED' } }),
    prisma.payment.aggregate({ where: { status: 'SUCCESS' }, _sum: { amount: true } }),
  ]);
  return {
    users,
    events: Object.fromEntries(events.map((e) => [e.status, e._count._all])),
    confirmedBookings: bookings,
    revenue: revenue._sum.amount ?? 0,
  };
}

module.exports = { listUsers, updateUser, listEvents, setEventStatus, stats };
