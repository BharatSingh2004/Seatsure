const adminService = require('../services/admin.service');

async function users(_req, res) { res.json({ data: await adminService.listUsers() }); }
async function updateUser(req, res) {
  res.json({ data: await adminService.updateUser(req.user.id, req.valid.params.id, req.valid.body) });
}
async function events(req, res) { res.json({ data: await adminService.listEvents(req.valid.query) }); }
async function setEventStatus(req, res) {
  res.json({ data: await adminService.setEventStatus(req.valid.params.id, req.valid.body.status) });
}
async function stats(_req, res) { res.json({ data: await adminService.stats() }); }

module.exports = { users, updateUser, events, setEventStatus, stats };
