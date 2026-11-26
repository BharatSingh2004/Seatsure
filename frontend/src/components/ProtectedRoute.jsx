import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

// UI-level guard only, for convenience. The REAL checks are on the server
// (requireAuth / requireRole); hiding a page here is not security.
export default function ProtectedRoute({ roles, children }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <p className="muted">Loading…</p>
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />
  if (roles && !roles.includes(user.role)) return <p className="error">You do not have access to this page.</p>
  return children
}
