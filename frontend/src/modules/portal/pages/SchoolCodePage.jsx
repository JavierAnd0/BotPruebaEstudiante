import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GraduationCap } from 'lucide-react';

/** Normaliza lo que escriba el usuario a un slug: minúsculas, guiones, sin espacios. */
function toSlug(input) {
  return input
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '');
}

export default function SchoolCodePage() {
  const navigate = useNavigate();
  const [code, setCode] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    const slug = toSlug(code);
    if (slug) navigate(`/c/${slug}`);
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-gradient-to-br from-emerald-800 to-emerald-600">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-white shadow-lg mb-4">
            <GraduationCap size={32} className="text-emerald-700" />
          </div>
          <h1 className="text-2xl font-bold text-white">Portal del Estudiante</h1>
          <p className="text-emerald-100 mt-1 text-sm">Ingresa el código de tu colegio para continuar</p>
        </div>

        <div className="card p-8">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="school-code" className="block text-sm font-medium text-gray-700 mb-1">Código del colegio</label>
              <input
                id="school-code"
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm
                           focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                placeholder="colegio-san-jose"
                required
                autoFocus
              />
              <p className="text-xs text-gray-400 mt-1">Te lo entrega la institución junto con tus credenciales.</p>
            </div>
            <button
              type="submit"
              disabled={!toSlug(code)}
              className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-sm
                         transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Continuar
            </button>
          </form>
        </div>

        <p className="text-center text-emerald-200 text-xs mt-6">SaasColegio · Colombia 2026</p>
      </div>
    </div>
  );
}
