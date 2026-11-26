import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, fmtDate, fmtMoney } from '../api/client'

export default function MyBookingsPage() {
  const [bookings, setBookings] = useState(null)
  const [error, setError] = useState('')

  const load = () => api('/bookings/me').then((r) => setBookings(r.data)).catch((e) => setError(e.message))
  useEffect(() => { load() }, [])

  const cancel = async (id) => {
    if (!confirm('Cancel this booking? Your seats will be released and payment refunded.')) return
    try {
      await api(`/bookings/${id}/cancel`, { method: 'PATCH' })
      load()
    } catch (e) {
      setError(e.message)
    }
  }

  if (!bookings) return error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>
  return (
    <div>
      <h1>My bookings</h1>
      {error && <p className="error">{error}</p>}
      {bookings.length === 0 && <div className="card empty"><b>No tickets yet</b><Link to="/">Find an event →</Link></div>}
      <div className="list">
        {bookings.map((b) => (
          <div className={`card booking ${b.status === 'CANCELLED' ? 'cancelled' : ''}`} key={b.id}>
            <div className="booking-main">
              <h3><Link to={`/events/${b.event.id}`}>{b.event.title}</Link></h3>
              <p className="muted">{fmtDate(b.event.startsAt)} · {b.event.venue.name}, {b.event.venue.city}</p>
              <p>Seats: <b>{b.bookingSeats.map((s) => s.seat.label).join(', ')}</b></p>
              <p className="muted small">
                Booking #{b.id} · {b.payment ? `${b.payment.method} ${b.payment.status} (${b.payment.transactionRef.slice(0, 13)}…)` : 'no payment'}
              </p>
            </div>
            <div className="booking-side">
              <span className="amount">{fmtMoney(b.totalAmount)}</span>
              <span className={`tag ${b.status === 'CANCELLED' ? 'warn' : 'good'}`}>{b.status}</span>
              {b.status === 'CONFIRMED' && new Date(b.event.startsAt) > new Date() && (
                <button className="btn ghost danger" onClick={() => cancel(b.id)}>Cancel</button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
