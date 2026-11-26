import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api, fmtDate, fmtMoney } from '../api/client'
import { useAuth } from '../context/AuthContext'
import SeatMap from '../components/SeatMap'

export default function EventDetailPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [event, setEvent] = useState(null)
  const [seats, setSeats] = useState([])
  const [selected, setSelected] = useState([])
  const [method, setMethod] = useState('UPI')
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const [idemKey, setIdemKey] = useState(() => crypto.randomUUID())

  const load = useCallback(async () => {
    try {
      const [e, s] = await Promise.all([api(`/events/${id}`), api(`/events/${id}/seats`)])
      setEvent(e.data)
      setSeats(s.data)
    } catch (err) {
      setMsg({ type: 'error', text: err.message })
    }
  }, [id])
  useEffect(() => { load() }, [load])

  const toggle = (seatId) =>
    setSelected((sel) => (sel.includes(seatId) ? sel.filter((x) => x !== seatId) : [...sel, seatId]))

  const book = async () => {
    if (!user) return navigate('/login', { state: { from: `/events/${id}` } })
    setBusy(true)
    setMsg(null)
    try {
      // Idempotency-Key: a double click / network retry sends the same key,
      // and the server returns the first booking instead of creating two.
      const r = await api('/bookings', {
        method: 'POST',
        body: { eventId: Number(id), seatIds: selected, paymentMethod: method },
        headers: { 'Idempotency-Key': idemKey },
      })
      const labels = r.data.bookingSeats.map((b) => b.seat.label).join(', ')
      setMsg({ type: 'success', text: `Booked ${labels}! Booking #${r.data.id}, paid ${fmtMoney(r.data.totalAmount)}.` })
      setSelected([])
      setIdemKey(crypto.randomUUID())
    } catch (err) {
      setMsg({ type: 'error', text: `${err.message}${err.status === 409 ? ' Refreshing the seat map…' : ''}` })
      if (err.status === 409) setSelected([])
    } finally {
      setBusy(false)
      load()
    }
  }

  if (!event) return msg ? <p className="error">{msg.text}</p> : <p className="muted">Loading…</p>
  const seatLabels = seats.filter((s) => selected.includes(s.id)).map((s) => s.label)

  return (
    <div className="detail">
      <div>
        <div className={`detail-head c-${event.category}`}>
          <span className="cat">{event.category}</span>
          {event.status !== 'APPROVED' && <span className="cat" style={{ marginLeft: 6 }}>{event.status}</span>}
          <h1>{event.title}</h1>
          <div className="meta">
            <span>🕒 {fmtDate(event.startsAt)}</span>
            <span>📍 {event.venue.name}, {event.venue.city}</span>
            <span>🎟️ {event.seatsLeft} of {event.totalSeats} seats left</span>
          </div>
        </div>
        <p className="about">{event.description}</p>
        <p className="muted small">{event.venue.address}, {event.venue.city} · Organised by {event.organiser.name}</p>
        <SeatMap seats={seats} selected={selected} onToggle={toggle} />
      </div>
      <aside className="card checkout">
        <h3>Your tickets</h3>
        <div className="seats-picked">
          {seatLabels.length ? seatLabels.map((l) => <span key={l}>{l}</span>) : <span className="muted small" style={{ background: 'none', padding: 0 }}>Tap seats on the map</span>}
        </div>
        <p>Price: {fmtMoney(event.price)} × {selected.length}</p>
        <p className="total">Total: ₹{(Number(event.price) * selected.length).toLocaleString('en-IN')}</p>
        <label>Pay with{' '}
          <select value={method} onChange={(e) => setMethod(e.target.value)}>
            <option>UPI</option><option>CARD</option><option>NETBANKING</option>
          </select>
        </label>
        <button className="btn full" disabled={busy || selected.length === 0 || event.status !== 'APPROVED'} onClick={book}>
          {busy ? 'Booking…' : user ? 'Pay & book ✸' : 'Log in to book'}
        </button>
        <p className="muted small">Payment is simulated (mock gateway).</p>
        {msg && <p className={msg.type}>{msg.text}</p>}
      </aside>
    </div>
  )
}
