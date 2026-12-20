import { Navigate } from 'react-router-dom';

export default function RoleGuard({ allowedRoles = [], userRole, children }) {
  if (!userRole || !allowedRoles.includes(userRole)) {
    return <Navigate to="/" replace />;
  }
  return children;
}
