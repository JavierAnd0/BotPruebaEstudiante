import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { GraduationCap, User, Lock, AlertCircle } from 'lucide-react';
import apiClient from '../../../shared/api/client';
import { useAuth } from '../../auth/hooks/useAuth';

/** Blanco o casi negro según la luminancia del color del colegio (contraste WCAG ≥ 4.5:1 en lo posible). */
function readableTextOn(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return '#ffffff';
  const lin = (c) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const n = parseInt(m[1], 16);
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  // Contraste con blanco: 1.05/(L+0.05); con #111827 (L≈0.012): (L+0.05)/0.062
  return 1.05 / (L + 0.05) >= (L + 0.05) / 0.062 ? '#ffffff' : '#111827';
}

export default function StudentLoginPage() {
  const { slug }  = useParams();
  const navigate  = useNavigate();
  const { studentLogin } = useAuth();

  const [school,   setSchool]   = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [status,   setStatus]   = useState('idle');   // 'idle' | 'loading' | 'error'
  const [error,    setError]    = useState('');

  useEffect(() => {
    let alive = true;
    setLoadFailed(false);
    apiClient.get(`/schools/public/${encodeURIComponent(slug)}`)
      .then(({ data }) => { if (alive) setSchool(data.data); })
      .catch((err) => {
        if (!alive) return;
        // Solo un 404 significa que el colegio no existe; lo demás es un fallo de conexión.
        if (err?.response?.status === 404) setNotFound(true);
        else setLoadFailed(true);
      });
    return () => { alive = false; };
  }, [slug, reloadKey]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!username.trim() || !password) return;
    setStatus('loading');
    setError('');
    try {
      await studentLogin({ slug, username: username.trim(), password });
      try { localStorage.setItem('portal-school-slug', slug); } catch { /* noop */ }
      navigate('/portal/home', { replace: true });
    } catch (err) {
      const httpStatus = err?.response?.status;
      if (httpStatus === 400 || httpStatus === 401 || httpStatus === 422) {
        setError('Usuario o contraseña incorrectos.');
      } else if (httpStatus === 429) {
        setError(err.response.data?.error || 'Demasiados intentos. Espera un minuto.');
      } else {
        setError('No pudimos conectar con el colegio. Revisa tu conexión e intenta de nuevo.');
      }
      setStatus('error');
    }
  };

  const accent = school?.primary_color || '#047857';
  const accentText = readableTextOn(accent);

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-gradient-to-br from-emerald-800 to-emerald-600">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-white shadow-lg mb-4 overflow-hidden">
            {school?.logo_url
              ? <img src={school.logo_url} alt="" className="w-full h-full object-contain" />
              : <GraduationCap size={32} className="text-emerald-700" />}
          </div>
          <h1 className="text-2xl font-bold text-white">
            {notFound ? 'Colegio no encontrado' : (school?.name || 'Portal del Estudiante')}
          </h1>
          <p className="text-emerald-100 mt-1 text-sm">Consulta de notas, asistencia y boletines</p>
        </div>

        <div className="card p-8">
          {notFound ? (
            <div className="text-center text-sm text-gray-500">
              <AlertCircle size={28} className="mx-auto mb-3 text-red-400" />
              <p>El enlace del colegio no es válido. Verifica la dirección con la institución.</p>
              <Link to="/portal/login" className="mt-4 inline-block text-emerald-700 font-medium hover:underline">
                Ingresar código de colegio
              </Link>
            </div>
          ) : (
            <>
              <h2 className="text-xl font-semibold text-gray-900 mb-1">Ingresar</h2>
              <p className="text-sm text-gray-500 mb-6">
                Usa el usuario y la contraseña que te entregó el colegio.
              </p>

              {loadFailed && (
                <div className="mb-4 p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-sm">
                  No pudimos cargar los datos del colegio.{' '}
                  <button type="button" onClick={() => setReloadKey((k) => k + 1)} className="font-medium underline">
                    Reintentar
                  </button>
                </div>
              )}

              {error && (
                <div role="alert" className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="student-username" className="block text-sm font-medium text-gray-700 mb-1">Usuario</label>
                  <div className="relative">
                    <User size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                    <input
                      id="student-username"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full rounded-lg border border-gray-300 pl-9 pr-3 py-2 text-sm
                                 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                      placeholder="Número de documento del estudiante"
                      autoComplete="username"
                      required
                      autoFocus
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="student-password" className="block text-sm font-medium text-gray-700 mb-1">Contraseña</label>
                  <div className="relative">
                    <Lock size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                    <input
                      id="student-password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-lg border border-gray-300 pl-9 pr-3 py-2 text-sm
                                 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                      autoComplete="current-password"
                      required
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={status === 'loading' || !username.trim() || !password}
                  className="w-full py-2.5 mt-2 rounded-lg font-medium text-sm transition-colors
                             disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{ backgroundColor: accent, color: accentText }}
                >
                  {status === 'loading' ? 'Ingresando…' : 'Ingresar'}
                </button>
              </form>

              <p className="text-xs text-gray-400 mt-5 text-center">
                ¿Olvidaste la contraseña? Solicítala en la secretaría del colegio.
              </p>
            </>
          )}
        </div>

        <p className="text-center text-emerald-200 text-xs mt-6">SaasColegio · Colombia 2026</p>
      </div>
    </div>
  );
}
