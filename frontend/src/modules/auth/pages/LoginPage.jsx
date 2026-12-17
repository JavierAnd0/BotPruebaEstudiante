import { useState } from 'react';
import { GraduationCap, Mail, CheckCircle2, ArrowLeft } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

export default function LoginPage() {
  const { requestLink } = useAuth();

  const [email,     setEmail]     = useState('');
  const [status,    setStatus]    = useState('idle');   // 'idle' | 'loading' | 'sent' | 'error'
  const [devLink,   setDevLink]   = useState('');
  const [delivered, setDelivered] = useState(undefined);
  const [error,     setError]     = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setStatus('loading');
    setError('');
    try {
      const res = await requestLink({ email: email.trim().toLowerCase() });
      setDevLink(res.devLink || '');
      setDelivered(res.delivered);
      setStatus('sent');
    } catch {
      setError('No se pudo enviar el enlace. Intenta de nuevo en un momento.');
      setStatus('error');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary-900 to-primary-700 px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-white shadow-lg mb-4">
            <GraduationCap size={36} className="text-primary-700" />
          </div>
          <h1 className="text-3xl font-bold text-white">SaasColegio</h1>
          <p className="text-primary-200 mt-1 text-sm">Sistema de Gestión Académica</p>
        </div>

        <div className="card p-8">
          {status === 'sent' ? (
            <div className="text-center">
              <div className="w-14 h-14 rounded-full bg-emerald-100 flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 size={28} className="text-emerald-600" />
              </div>
              <h2 className="text-lg font-bold text-gray-900 mb-2">Revisa tu correo</h2>
              <p className="text-sm text-gray-500 leading-relaxed">
                Si <strong className="text-gray-700">{email}</strong> tiene una cuenta activa,
                recibirás un enlace para iniciar sesión en los próximos minutos.
              </p>
              <p className="text-xs text-gray-400 mt-3">Revisa también la carpeta de spam.</p>

              {devLink && (
                <div className="mt-4 p-3 rounded-lg bg-amber-50 border border-amber-200 text-left">
                  <p className="text-xs font-medium text-amber-800 mb-1">
                    Enlace de desarrollo
                    {delivered === false && ' · el correo no se pudo enviar (revisa RESEND_API_KEY)'}
                  </p>
                  <a href={devLink} className="text-xs text-amber-700 break-all underline">{devLink}</a>
                </div>
              )}

              <button
                onClick={() => { setStatus('idle'); setDevLink(''); }}
                className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-primary-700 hover:text-primary-900"
              >
                <ArrowLeft size={14} /> Usar otro correo
              </button>
            </div>
          ) : (
            <>
              <h2 className="text-xl font-semibold text-gray-900 mb-1">Iniciar sesión</h2>
              <p className="text-sm text-gray-500 mb-6">
                Te enviaremos un enlace de acceso a tu correo. No necesitas contraseña.
              </p>

              {error && (
                <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Correo electrónico</label>
                  <div className="relative">
                    <Mail size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-lg border border-gray-300 pl-9 pr-3 py-2 text-sm
                                 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                      placeholder="docente@colegio.edu.co"
                      required
                      autoComplete="email"
                      autoFocus
                    />
                  </div>
                </div>

                <button type="submit" disabled={status === 'loading' || !email.trim()} className="btn-primary w-full py-2.5 mt-2">
                  {status === 'loading' ? 'Enviando…' : 'Enviar enlace de acceso'}
                </button>
              </form>
            </>
          )}
        </div>

        <p className="text-center text-primary-300 text-xs mt-6">
          SaasColegio — Colombia 2026 · Normativa Decreto 1290/2009
        </p>
      </div>
    </div>
  );
}
