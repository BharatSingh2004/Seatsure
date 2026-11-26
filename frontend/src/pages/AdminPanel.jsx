import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, fmtDate, fmtMoney } from '../api/client'
import { useAuth } from '../context/AuthContext'

export default function AdminPanel() {
  const { user: me } = useAuth()
  const [stats, setStats] = useState(null)
  const [users, setUsers] = useState([])
  const [events, setEvents] = useState([])
  const [status, setStatus] = useState('PENDING')
  const [error, setError] = useState('')

  const loadUsers = () => api('/admin/users').then((r) => setUsers(r.data))
  const loadEvents = () => api(`/admin/events${status ? `?status=${status}` : ''}`).then((r) => setEvents(r.data))
  const loadStats = () => api('/admin/stats').then((r) => setStats(r.data))

  useEffect(() => { loadStats(); loadUsers() }, [])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { loadEvents() }, [status])

  const updateUser = async (id, body) => {
    setError('')
    try { await api(`/admin/users/${id}`, { method: 'PATCH', body }); loadUsers() } catch (e) { setError(e.message) }
  }
  const setEventStatus = async (id, s) => {
    try { await api(`/admin/events/${id}/status`, { method: 'PATCH', body: { status: s } }); loadEvents(); loadStats() } catch (e) { setError(e.message) }
  }

  return (
    <div>
      <div className="panel-title"><h1>Admin panel</h1><span className="tag warn">ADMIN ONLY</span></div>
      {stats && (
        <div className="stats">
          <div className="card stat"><b>{stats.users}</b><span>Users</span></div>
          <div className="card stat"><b>{stats.events.APPROVED ?? 0}</b><span>Live events</span></div>
          <div className="card stat"><b>{stats.events.PENDING ?? 0}</b><span>Pending approval</span></div>
          <div className="card stat"><b>{stats.confirmedBookings}</b><span>Confirmed bookings</span></div>
          <div className="card stat"><b>{fmtMoney(stats.revenue)}</b><span>Revenue</span></div>
        </div>
      )}
      {error && <p className="error">{error}</p>}

      <div className="section-head"><h3>Events</h3>
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All</option><option>PENDING</option><option>APPROVED</option><option>REJECTED</option><option>CANCELLED</option>
        </select>
      </div>
      <div className="table-wrap">
      <table className="table">
        <thead><tr><th>Event</th><th>Organiser</th><th>Date</th><th>Seats</th><th>Status</th><th /></tr></thead>
        <tbody>
          {events.map((e) => (
            <tr key={e.id}>
              <td><Link to={`/events/${e.id}`}>{e.title}</Link><div className="muted small">{e.venue.city} · {fmtMoney(e.price)}</div></td>
              <td>{e.organiser.name}</td>
              <td className="small">{fmtDate(e.startsAt)}</td>
              <td>{e.seatsLeft}/{e.totalSeats}</td>
              <td><span className={`tag ${e.status === 'APPROVED' ? 'good' : 'warn'}`}>{e.status}</span></td>
              <td className="actions">
                {e.status !== 'APPROVED' && <button className="btn small" onClick={() => setEventStatus(e.id, 'APPROVED')}>Approve</button>}
                {e.status === 'PENDING' && <button className="btn ghost small danger" onClick={() => setEventStatus(e.id, 'REJECTED')}>Reject</button>}
              </td>
            </tr>
          ))}
          {events.length === 0 && <tr><td colSpan={6} className="muted">No events with this status.</td></tr>}
        </tbody>
      </table></div>

      <div className="section-head"><h3>Users</h3></div>
      <div className="table-wrap">
      <table className="table">
        <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Bookings</th><th>Events</th><th>Active</th></tr></thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id}>
              <td>{u.name}</td><td>{u.email}</td>
              <td>
                <select value={u.role} disabled={u.id === me.id} onChange={(e) => updateUser(u.id, { role: e.target.value })}>
                  <option>USER</option><option>ORGANISER</option><option>ADMIN</option>
                </select>
              </td>
              <td>{u._count.bookings}</td><td>{u._count.events}</td>
              <td><input type="checkbox" checked={u.isActive} disabled={u.id === me.id} onChange={(e) => updateUser(u.id, { isActive: e.target.checked })} /></td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </div>
  )
}
