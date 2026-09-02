import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { GraduationCap, AlertCircle } from 'lucide-react';
import { useAuth, landingPathForRole } from '../hooks/useAuth';

/**
 * Recibe el enlace de acceso (`/auth/verify?token=…`), canjea el token por una
 * sesión y redirige según el rol. Sirve tanto para staff como para el portal.
 */
export default function VerifyMagicLinkPage() {
  const [params]   = useSearchParams();
  const navigate   = useNavigate();
  const { verify } = useAuth();
  const ran        = useRef(false);
  const [status, setStatus] = useState('verifying'); // 'verifying' | 'error'

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;

    const token = params.get('token');
    if (!token) { setStatus('error'); return; }

    verify(token)
      .then((user) => navigate(landingPathForRole(user.role), { replace: true }))
      .catch(() => setStatus('error'));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary-900 to-primary-700 px-4">
      <div className="w-full max-w-sm text-center">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-white shadow-lg mb-6">
          <GraduationCap size={28} className="text-primary-700" />
        </div>

        {status === 'verifying' ? (
          <div className="card p-8">
            <svg className="animate-spin h-8 w-8 text-primary-600 mx-auto mb-3" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
            </svg>
            <p className="text-sm text-gray-500">Verificando tu enlace de acceso…</p>
          </div>
        ) : (
          <div className="card p-8">
            <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-4">
              <AlertCircle size={24} className="text-red-600" />
            </div>
            <h2 className="text-lg font-bold text-gray-900 mb-2">Enlace no válido</h2>
            <p className="text-sm text-gray-500">
              Este enlace de acceso expiró o ya fue utilizado. Solicita uno nuevo.
            </p>
            <Link to="/login" className="btn-primary w-full justify-center mt-6">
              Volver a iniciar sesión
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
