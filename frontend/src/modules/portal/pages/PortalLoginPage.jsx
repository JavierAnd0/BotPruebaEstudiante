import { useState } from 'react';
import { GraduationCap, Users, CheckCircle2, ArrowLeft } from 'lucide-react';
import { useAuth } from '../../auth/hooks/useAuth';

export default function PortalLoginPage() {
  const { requestLink } = useAuth();

  const [value,   setValue]   = useState('');
  const [status,  setStatus]  = useState('idle');   // 'idle' | 'loading' | 'sent' | 'error'
  const [devLink, setDevLink] = useState('');
  const [error,   setError]   = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    const v = value.trim();
    if (!v) return;
    setStatus('loading');
    setError('');

    const payload = v.includes('@')
      ? { email: v.toLowerCase() }
      : { documentNumber: v };

    try {
      const res = await requestLink(payload);
      setDevLink(res.devLink || '');
      setStatus('sent');
    } catch {
      setError('No se pudo enviar el enlace. Intenta de nuevo en un momento.');
      setStatus('error');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-emerald-800 to-emerald-600 px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-white shadow-lg mb-4 relative">
            <GraduationCap size={32} className="text-emerald-700" />
            <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-emerald-100 border-2 border-white flex items-center justify-center">
              <Users size={12} className="text-emerald-700" />
            </span>
          </div>
          <h1 className="text-3xl font-bold text-white">Portal de Padres</h1>
          <p className="text-emerald-200 mt-1 text-sm">Consulte el progreso académico de su hijo(a)</p>
        </div>

        <div className="card p-8">
          {status === 'sent' ? (
            <div className="text-center">
              <div className="w-14 h-14 rounded-full bg-emerald-100 flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 size={28} className="text-emerald-600" />
              </div>
              <h2 className="text-lg font-bold text-gray-900 mb-2">Revisa tu correo</h2>
              <p className="text-sm text-gray-500 leading-relaxed">
                Si tus datos están registrados en el colegio, recibirás un enlace de acceso
                en el correo del acudiente en los próximos minutos.
              </p>
              <p className="text-xs text-gray-400 mt-3">Revisa también la carpeta de spam.</p>

              {devLink && (
                <div className="mt-4 p-3 rounded-lg bg-amber-50 border border-amber-200 text-left">
                  <p className="text-xs font-medium text-amber-800 mb-1">Enlace de desarrollo</p>
                  <a href={devLink} className="text-xs text-amber-700 break-all underline">{devLink}</a>
                </div>
              )}

              <button
                onClick={() => { setStatus('idle'); setDevLink(''); }}
                className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-emerald-700 hover:text-emerald-900"
              >
                <ArrowLeft size={14} /> Volver a intentar
              </button>
            </div>
          ) : (
            <>
              <h2 className="text-xl font-semibold text-gray-900 mb-1">Ingresar</h2>
              <p className="text-sm text-gray-500 mb-6">
                Escribe tu cédula o tu correo y te enviaremos un enlace de acceso. Sin contraseñas.
              </p>

              {error && (
                <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Cédula del acudiente o correo electrónico
                  </label>
                  <input
                    type="text"
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm
                               focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                    placeholder="43567890  ó  correo@ejemplo.com"
                    required
                    autoFocus
                  />
                </div>

                <button
                  type="submit"
                  disabled={status === 'loading' || !value.trim()}
                  className="w-full py-2.5 mt-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800
                             text-white font-medium text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {status === 'loading' ? 'Enviando…' : 'Enviar enlace de acceso'}
                </button>
              </form>
            </>
          )}
        </div>

        <p className="text-center text-emerald-300 text-xs mt-6">
          SaasColegio — Portal Familiar · Colombia 2026
        </p>
      </div>
    </div>
  );
}
