import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, fmtDate, fmtMoney } from '../api/client'

const empty = { title: '', description: '', category: 'Music', startsAt: '', price: '', venueId: '', rows: 5, seatsPerRow: 10 }

export default function OrganiserDashboard() {
  const [events, setEvents] = useState([])
  const [venues, setVenues] = useState([])
  const [form, setForm] = useState(empty)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState('')
  const [attendees, setAttendees] = useState(null)
  const [editing, setEditing] = useState(null)

  const load = () => api('/organiser/events').then((r) => setEvents(r.data)).catch((e) => setError(e))
  useEffect(() => {
    load()
    api('/venues').then((r) => setVenues(r.data))
  }, [])

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const create = async (e) => {
    e.preventDefault()
    setError(null)
    try {
      await api('/events', { method: 'POST', body: { ...form, startsAt: form.startsAt && new Date(form.startsAt).toISOString() } })
      setForm(empty)
      setNotice('Event created. It will appear publicly once an admin approves it.')
      load()
    } catch (err) { setError(err) }
  }

  const showAttendees = async (ev) => {
    const r = await api(`/events/${ev.id}/bookings`)
    setAttendees({ event: ev, rows: r.data })
  }

  const saveEdit = async (e) => {
    e.preventDefault()
    try {
      await api(`/events/${editing.id}`, { method: 'PATCH', body: { title: editing.title, price: editing.price } })
      setEditing(null)
      load()
    } catch (err) { setError(err) }
  }

  const cancelEvent = async (ev) => {
    if (!confirm(`Cancel "${ev.title}"?`)) return
    await api(`/events/${ev.id}`, { method: 'DELETE' }).catch(setError)
    load()
  }

  return (
    <div>
      <div className="panel-title"><h1>Organiser dashboard</h1><span className="tag">YOUR EVENTS</span></div>
      <div className="two-col">
        <form className="card form" onSubmit={create}>
          <h3>Create event</h3>
          <input placeholder="Title" value={form.title} onChange={set('title')} required />
          <textarea placeholder="Description" value={form.description} onChange={set('description')} />
          <select value={form.category} onChange={set('category')}>
            {['Music', 'Comedy', 'Tech', 'Business', 'Arts', 'Sports'].map((c) => <option key={c}>{c}</option>)}
          </select>
          <label>Starts at <input type="datetime-local" value={form.startsAt} onChange={set('startsAt')} required /></label>
          <input type="number" min="0" placeholder="Price ₹" value={form.price} onChange={set('price')} required />
          <select value={form.venueId} onChange={set('venueId')} required>
            <option value="">Choose venue…</option>
            {venues.map((v) => <option key={v.id} value={v.id}>{v.name}, {v.city} (cap {v.capacity})</option>)}
          </select>
          <div className="inline">
            <label>Rows <input type="number" min="1" max="26" value={form.rows} onChange={set('rows')} /></label>
            <label>Seats/row <input type="number" min="1" max="40" value={form.seatsPerRow} onChange={set('seatsPerRow')} /></label>
          </div>
          {error && (
            <div className="error">{error.message}
              {error.details && <ul>{error.details.map((d) => <li key={d.path}>{d.path}: {d.message}</li>)}</ul>}
            </div>
          )}
          {notice && <p className="success">{notice}</p>}
          <button className="btn full">Create event</button>
        </form>

        <div>
          <div className="section-head"><h3>My events</h3></div>
          <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Event</th><th>Date</th><th>Status</th><th>Seats left</th><th>Bookings</th><th /></tr></thead>
            <tbody>
              {events.map((ev) => (
                <tr key={ev.id}>
                  <td><Link to={`/events/${ev.id}`}>{ev.title}</Link><div className="muted small">{fmtMoney(ev.price)}</div></td>
                  <td className="small">{fmtDate(ev.startsAt)}</td>
                  <td><span className={`tag ${ev.status === 'APPROVED' ? 'good' : 'warn'}`}>{ev.status}</span></td>
                  <td>{ev.seatsLeft}/{ev.totalSeats}</td>
                  <td>{ev._count.bookings}</td>
                  <td className="actions">
                    <button className="btn ghost small" onClick={() => showAttendees(ev)}>Attendees</button>
                    {ev.status !== 'CANCELLED' && <button className="btn ghost small" onClick={() => setEditing({ id: ev.id, title: ev.title, price: ev.price })}>Edit</button>}
                    {ev.status !== 'CANCELLED' && <button className="btn ghost small danger" onClick={() => cancelEvent(ev)}>Cancel</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>

          {editing && (
            <form className="card form" onSubmit={saveEdit}>
              <h3>Edit event #{editing.id}</h3>
              <input value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
              <input type="number" min="0" value={editing.price} onChange={(e) => setEditing({ ...editing, price: e.target.value })} />
              <div className="inline"><button className="btn">Save</button><button type="button" className="btn ghost" onClick={() => setEditing(null)}>Close</button></div>
            </form>
          )}

          {attendees && (
            <div className="card">
              <div className="row-between"><h3>Attendees: {attendees.event.title}</h3><button className="btn ghost small" onClick={() => setAttendees(null)}>Close</button></div>
              {attendees.rows.length === 0 ? <p className="muted">No bookings yet.</p> : (
                <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>#</th><th>Name</th><th>Email</th><th>Seats</th><th>Amount</th><th>Status</th></tr></thead>
                  <tbody>
                    {attendees.rows.map((b) => (
                      <tr key={b.id}>
                        <td>{b.id}</td><td>{b.user.name}</td><td>{b.user.email}</td>
                        <td>{b.bookingSeats.map((s) => s.seat.label).join(', ')}</td>
                        <td>{fmtMoney(b.totalAmount)}</td><td>{b.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table></div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
