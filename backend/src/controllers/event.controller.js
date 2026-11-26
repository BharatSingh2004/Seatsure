const eventService = require('../services/event.service');

async function list(req, res) {
  res.json(await eventService.listEvents(req.valid.query));
}
async function getOne(req, res) {
  res.json({ data: await eventService.getEvent(req.valid.params.id, req.user) });
}
async function seats(req, res) {
  res.json({ data: await eventService.getSeatMap(req.valid.params.id) });
}
async function create(req, res) {
  const event = await eventService.createEvent(req.user.id, req.valid.body);
  res.status(201).location(`/api/v1/events/${event.id}`).json({ data: event });
}
async function update(req, res) {
  res.json({ data: await eventService.updateEvent(req.valid.params.id, req.user, req.valid.body) });
}
async function cancel(req, res) {
  res.json({ data: await eventService.cancelEvent(req.valid.params.id, req.user) });
}
async function bookings(req, res) {
  res.json({ data: await eventService.listEventBookings(req.valid.params.id, req.user) });
}
async function mine(req, res) {
  res.json({ data: await eventService.listOrganiserEvents(req.user.id) });
}
async function venues(_req, res) {
  res.json({ data: await eventService.listVenues() });
}
async function createVenue(req, res) {
  res.status(201).json({ data: await eventService.createVenue(req.valid.body) });
}
async function cities(_req, res) {
  res.json({ data: await eventService.listCities() });
}

module.exports = { list, getOne, seats, create, update, cancel, bookings, mine, venues, createVenue, cities };
