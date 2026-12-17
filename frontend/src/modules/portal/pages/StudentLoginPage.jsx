import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { GraduationCap, User, Lock, AlertCircle } from 'lucide-react';
import apiClient from '../../../shared/api/client';
import { useAuth } from '../../auth/hooks/useAuth';

export default function StudentLoginPage() {
  const { slug }  = useParams();
  const navigate  = useNavigate();
  const { studentLogin } = useAuth();

  const [school,   setSchool]   = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [status,   setStatus]   = useState('idle');   // 'idle' | 'loading' | 'error'
  const [error,    setError]    = useState('');

  useEffect(() => {
    let alive = true;
    apiClient.get(`/schools/public/${encodeURIComponent(slug)}`)
      .then(({ data }) => { if (alive) setSchool(data.data); })
      .catch(() => { if (alive) setNotFound(true); });
    return () => { alive = false; };
  }, [slug]);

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
      setError(err?.response?.data?.error || 'Usuario o contraseña incorrectos.');
      setStatus('error');
    }
  };

  const accent = school?.primary_color || '#047857';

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

              {error && (
                <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Usuario</label>
                  <div className="relative">
                    <User size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                    <input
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
                  <label className="block text-sm font-medium text-gray-700 mb-1">Contraseña</label>
                  <div className="relative">
                    <Lock size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                    <input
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
                  className="w-full py-2.5 mt-2 rounded-lg text-white font-medium text-sm transition-colors
                             disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{ backgroundColor: accent }}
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
