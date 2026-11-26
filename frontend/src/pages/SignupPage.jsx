import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function SignupPage() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'USER' })
  const [error, setError] = useState(null)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    setError(null)
    try {
      await register(form)
      navigate('/')
    } catch (err) {
      setError(err)
    }
  }

  return (
    <div className="auth-wrap">
    <div className="auth-art"><h2>Join the crowd.</h2><p>Book seats in seconds, or host your own events.</p></div>
    <form className="auth" onSubmit={submit}>
      <h1>Create account</h1>
      <input placeholder="Full name" required value={form.name} onChange={set('name')} />
      <input type="email" placeholder="Email" required value={form.email} onChange={set('email')} />
      <input type="password" placeholder="Password (min 8 chars)" required value={form.password} onChange={set('password')} />
      <label>I want to{' '}
        <select value={form.role} onChange={set('role')}>
          <option value="USER">book tickets</option>
          <option value="ORGANISER">organise events</option>
        </select>
      </label>
      {error && (
        <div className="error">
          {error.message}
          {error.details && <ul>{error.details.map((d) => <li key={d.path}>{d.path}: {d.message}</li>)}</ul>}
        </div>
      )}
      <button className="btn full">Sign up</button>
      <p>Already registered? <Link to="/login">Log in</Link></p>
    </form>
    </div>
  )
}
