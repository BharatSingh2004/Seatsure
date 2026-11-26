import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await login(form.email, form.password)
      navigate(location.state?.from || '/')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-wrap">
    <div className="auth-art"><h2>Welcome back to the front row.</h2><p>Your seats are waiting.</p></div>
    <form className="auth" onSubmit={submit}>
      <h1>Log in</h1>
      <input type="email" placeholder="Email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
      <input type="password" placeholder="Password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
      {error && <p className="error">{error}</p>}
      <button className="btn full" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
      <div className="demo-box">Demo logins: alice@demo.com (user), priya@demo.com (organiser), admin@demo.com (admin). Password: Password@123</div>
      <p>No account? <Link to="/signup">Sign up</Link></p>
    </form>
    </div>
  )
}
