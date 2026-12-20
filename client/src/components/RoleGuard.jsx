import { Navigate } from 'react-router-dom';

export default function RoleGuard({ role, allowedRole, children }) {
  if (role !== allowedRole) {
    return <Navigate to={role === 'admin' ? '/admin/dashboard' : '/sales/dashboard'} replace />;
  }
  return children;
}
