import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const TICKER = ['Limited seats', 'Live music', 'Comedy nights', 'Tech meetups', 'Book before it sells out', 'No double bookings']

export default function Navbar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  return (
    <>
      <header className="nav">
        <Link to="/" className="brand"><span className="brand-star">✸</span> SeatSure</Link>
        <nav>
          <NavLink to="/" end>Events</NavLink>
          {user && <NavLink to="/my-bookings">My bookings</NavLink>}
          {user && ['ORGANISER', 'ADMIN'].includes(user.role) && <NavLink to="/organiser">Organiser</NavLink>}
          {user?.role === 'ADMIN' && <NavLink to="/admin">Admin</NavLink>}
        </nav>
        <div className="nav-right">
          {user ? (
            <>
              <span className="who">{user.name}<span className="role-pill">{user.role}</span></span>
              <button className="btn ghost small" onClick={async () => { await logout(); navigate('/') }}>Log out</button>
            </>
          ) : (
            <>
              <Link className="btn ghost small" to="/login">Log in</Link>
              <Link className="btn small" to="/signup">Sign up</Link>
            </>
          )}
        </div>
      </header>
      <div className="marquee" aria-hidden="true">
        <div className="marquee-track">
          {[...TICKER, ...TICKER, ...TICKER, ...TICKER].map((t, i) => (
            <span key={i}>{t} <span className="star">✸</span></span>
          ))}
        </div>
      </div>
    </>
  )
}
