import { Navigate } from 'react-router-dom';

/**
 * El portal ya no usa contraseñas: el acceso es por enlace (magic link).
 * Se mantiene por compatibilidad y redirige al login del portal.
 */
export default function PortalForgotPasswordPage() {
  return <Navigate to="/portal/login" replace />;
}
