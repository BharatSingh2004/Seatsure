import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, toQuery, fmtDate, fmtMoney } from '../api/client'
import Pagination from '../components/Pagination'

const CATEGORIES = ['Music', 'Comedy', 'Tech', 'Business', 'Arts', 'Sports']
const FILTER_KEYS = ['q', 'city', 'category', 'from', 'to', 'minPrice', 'maxPrice', 'sort', 'order', 'page']

export default function EventsPage() {
  // Filters live in the URL, so a filtered page can be shared / refreshed.
  const [params, setParams] = useSearchParams()
  const filters = Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) ?? '']))
  const [form, setForm] = useState(filters)
  const [cities, setCities] = useState([])
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => { api('/venues/cities').then((r) => setCities(r.data)).catch(() => {}) }, [])

  const queryString = params.toString()
  useEffect(() => {
    setError('')
    const q = Object.fromEntries(new URLSearchParams(queryString))
    api(`/events${toQuery({ limit: 9, ...q })}`)
      .then(setResult)
      .catch((e) => setError(e.message))
  }, [queryString])

  const apply = (e) => {
    e?.preventDefault()
    const next = { ...form, page: '' }
    setParams(Object.fromEntries(Object.entries(next).filter(([, v]) => v !== '')))
  }
  const reset = () => { setForm({}); setParams({}) }
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const pickCategory = (c) => {
    const next = { ...filters, category: filters.category === c ? '' : c, page: '' }
    setForm(next)
    setParams(Object.fromEntries(Object.entries(next).filter(([, v]) => v !== '')))
  }

  return (
    <div>
      <section className="hero">
        <svg className="burst" viewBox="0 0 200 200" aria-hidden="true">
          <polygon fill="currentColor" points={Array.from({ length: 32 }, (_, i) => {
            const r = i % 2 ? 72 : 100
            const a = (Math.PI * i) / 16
            return `${100 + r * Math.cos(a)},${100 + r * Math.sin(a)}`
          }).join(' ')} />
        </svg>
        <div className="burst-label">only<b>LIMITED</b>seats</div>
        <span className="kicker">✸ Season 2026 is live</span>
        <h1>Grab your seat <em>before</em> it’s gone.</h1>
        <p>Concerts, comedy, tech meetups and more across India. Pick the exact seat you want on a live seat map.</p>
        <div className="hero-stats">
          <div><b>{result?.meta.total ?? '–'}</b><span>events found</span></div>
          <div><b>{cities.length || '–'}</b><span>cities</span></div>
          <div><b>0</b><span>double bookings, ever</span></div>
        </div>
      </section>

      <form className="filters card" onSubmit={apply}>
        <input className="search" placeholder="Search events…" value={form.q || ''} onChange={set('q')} />
        <select value={form.city || ''} onChange={set('city')}>
          <option value="">All cities</option>
          {cities.map((c) => <option key={c}>{c}</option>)}
        </select>
        <label>From <input type="date" value={form.from || ''} onChange={set('from')} /></label>
        <label>To <input type="date" value={form.to || ''} onChange={set('to')} /></label>
        <input type="number" min="0" placeholder="Min ₹" value={form.minPrice || ''} onChange={set('minPrice')} />
        <input type="number" min="0" placeholder="Max ₹" value={form.maxPrice || ''} onChange={set('maxPrice')} />
        <select value={form.sort || 'date'} onChange={set('sort')}>
          <option value="date">Sort: Date</option>
          <option value="price">Sort: Price</option>
          <option value="title">Sort: Title</option>
          <option value="seatsLeft">Sort: Seats left</option>
        </select>
        <select value={form.order || 'asc'} onChange={set('order')}>
          <option value="asc">Ascending</option>
          <option value="desc">Descending</option>
        </select>
        <button className="btn" type="submit">Apply</button>
        <button className="btn ghost" type="button" onClick={reset}>Reset</button>
      </form>

      <div className="chips">
        <button type="button" className={`chip ${!filters.category ? 'on' : ''}`} onClick={() => pickCategory('')}>All</button>
        {CATEGORIES.map((c) => (
          <button type="button" key={c} className={`chip ${filters.category === c ? 'on' : ''}`} onClick={() => pickCategory(c)}>{c}</button>
        ))}
      </div>

      {error && <p className="error">{error}</p>}
      {!result ? <p className="muted">Loading…</p> : (
        <>
          {result.data.length === 0 && (
            <div className="card empty"><b>Nothing on stage</b><span className="muted">No events match these filters. Try resetting them.</span></div>
          )}
          <div className="grid">
            {result.data.map((e, i) => {
              const d = new Date(e.startsAt)
              const pct = Math.round((e.seatsLeft / e.totalSeats) * 100)
              return (
                <Link to={`/events/${e.id}`} key={e.id} className={`ticket c-${e.category}`} style={{ animationDelay: `${i * 45}ms` }}>
                  <div className="ticket-top">
                    <span className="cat">{e.category}</span>
                    <div className="date-badge">
                      <b>{d.getDate()}</b>
                      <span>{d.toLocaleString('en-IN', { month: 'short' }).toUpperCase()}</span>
                    </div>
                    <h3>{e.title}</h3>
                  </div>
                  <div className="perf" />
                  <div className="ticket-body">
                    <p className="muted small">🕒 {fmtDate(e.startsAt)}</p>
                    <p className="muted small">📍 {e.venue.name}, {e.venue.city}</p>
                    <div className="row-between">
                      <span className="price">{fmtMoney(e.price)}</span>
                      <span className={e.seatsLeft === 0 ? 'soldout' : e.seatsLeft <= 5 ? 'few' : 'ok'}>
                        {e.seatsLeft === 0 ? 'Sold out' : e.seatsLeft <= 5 ? `Only ${e.seatsLeft} left!` : `${e.seatsLeft} / ${e.totalSeats} left`}
                      </span>
                    </div>
                    <div className="bar"><i style={{ width: `${100 - pct}%` }} /></div>
                  </div>
                </Link>
              )
            })}
          </div>
          <Pagination meta={result.meta} onPage={(p) => { params.set('page', p); setParams(params) }} />
        </>
      )}
    </div>
  )
}
