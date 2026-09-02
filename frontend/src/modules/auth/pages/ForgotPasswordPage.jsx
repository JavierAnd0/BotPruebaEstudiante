import { Navigate } from 'react-router-dom';

/**
 * El sistema ya no usa contraseñas: el acceso es siempre por enlace (magic link).
 * Esta ruta se mantiene por compatibilidad con enlaces antiguos y redirige al login.
 */
export default function ForgotPasswordPage() {
  return <Navigate to="/login" replace />;
}
