import { useState, useEffect } from 'react';
import { Eye, FileDown, AlertTriangle, Users, TrendingDown } from 'lucide-react';
import { attendanceApi } from '../api/attendance.api';
import apiClient from '../../../shared/api/client';
import { downloadExcel } from '../../../shared/utils/exportBlob';

function Spinner({ label = 'Cargando…' }) {
  return (
    <div className="flex items-center justify-center h-32 text-gray-400 text-sm gap-2">
      <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24" fill="none">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
      </svg>
      {label}
    </div>
  );
}

function rateColor(v) {
  if (v == null) return 'text-gray-300';
  if (v < 85) return 'text-red-600 font-semibold';
  if (v < 90) return 'text-yellow-600';
  return 'text-green-600 font-semibold';
}

function KpiCard({ Icon, label, value, tone = 'gray' }) {
  const tones = {
    gray:   'text-gray-800',
    red:    'text-red-600',
    yellow: 'text-yellow-600',
    green:  'text-green-600',
  };
  return (
    <div className="card p-4 flex items-center gap-3">
      <div className="w-10 h-10 rounded-xl bg-gray-50 flex items-center justify-center flex-shrink-0">
        <Icon size={18} className="text-gray-400" />
      </div>
      <div>
        <div className={`text-xl font-bold ${tones[tone]}`}>{value}</div>
        <div className="text-xs text-gray-400">{label}</div>
      </div>
    </div>
  );
}

export default function CoordinatorAttendancePage() {
  const [periods,  setPeriods]  = useState([]);
  const [periodId, setPeriodId] = useState('');
  const [data,     setData]     = useState(null);   // { kpis, classrooms }
  const [alerts,   setAlerts]   = useState([]);
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState(null);
  const [exportingId, setExportingId] = useState(null);

  useEffect(() => {
    apiClient.get('/periods').then(r => {
      const ps = r.data?.data || [];
      setPeriods(ps);
      const active = ps.find(p => !p.is_closed) || ps[0];
      if (active) setPeriodId(String(active.id));
    }).catch(() => setError('No se pudieron cargar los períodos.'));
  }, []);

  useEffect(() => {
    if (!periodId) return;
    setLoading(true);
    setError(null);
    Promise.all([
      attendanceApi.getOverview(periodId),
      attendanceApi.getAlerts(periodId, 3),
    ])
      .then(([ovRes, alRes]) => {
        setData(ovRes.data?.data || null);
        setAlerts(alRes.data?.data || []);
      })
      .catch(err => setError(err.response?.data?.error || 'Error al cargar la asistencia.'))
      .finally(() => setLoading(false));
  }, [periodId]);

  const handleExport = async (classroomId) => {
    setExportingId(classroomId);
    try {
      await downloadExcel('/export/attendance', { classroomId, periodId }, `asistencia_${Date.now()}.xlsx`);
    } catch { /* noop */ } finally { setExportingId(null); }
  };

  const kpis = data?.kpis;

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Asistencia por Grupo</h1>
          <p className="text-gray-500 text-sm mt-0.5">
            Vista de solo lectura. La asistencia la registran los docentes.
          </p>
        </div>
        <select
          value={periodId}
          onChange={e => setPeriodId(e.target.value)}
          className="text-sm rounded-lg border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary-500"
        >
          {periods.map(p => (
            <option key={p.id} value={p.id}>{p.name}{!p.is_closed ? ' (activo)' : ''}</option>
          ))}
        </select>
      </div>

      {error && (
        <div className="p-3 rounded-lg text-sm border bg-red-50 border-red-200 text-red-700">{error}</div>
      )}

      {loading && <Spinner label="Cargando asistencia…" />}

      {!loading && kpis && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <KpiCard
              Icon={TrendingDown}
              label="Asistencia global"
              value={kpis.overall_attendance_rate != null ? `${kpis.overall_attendance_rate}%` : '—'}
              tone={kpis.overall_attendance_rate == null ? 'gray' : kpis.overall_attendance_rate < 90 ? 'yellow' : 'green'}
            />
            <KpiCard Icon={AlertTriangle} label="Ausencias injustificadas" value={kpis.total_unjustified} tone={kpis.total_unjustified > 0 ? 'red' : 'gray'} />
            <KpiCard Icon={AlertTriangle} label="Grupos en alerta (<90%)" value={kpis.classrooms_below_threshold} tone={kpis.classrooms_below_threshold > 0 ? 'yellow' : 'gray'} />
            <KpiCard Icon={Users} label="Estudiantes en alerta (≥3)" value={kpis.students_at_alert} tone={kpis.students_at_alert > 0 ? 'red' : 'gray'} />
          </div>

          {/* Tabla por grupo */}
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 text-xs text-gray-500 uppercase tracking-wide">
                    <th className="text-left px-4 py-2 font-medium">Grupo</th>
                    <th className="text-right px-4 py-2 font-medium w-20">Estud.</th>
                    <th className="text-right px-4 py-2 font-medium w-24">Asistencia</th>
                    <th className="text-right px-4 py-2 font-medium w-20">Injust.</th>
                    <th className="text-right px-4 py-2 font-medium w-20">Justif.</th>
                    <th className="text-right px-4 py-2 font-medium w-16">Tarde</th>
                    <th className="px-4 py-2 w-12" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {data.classrooms.map(c => (
                    <tr key={c.classroom_id} className="hover:bg-gray-50">
                      <td className="px-4 py-2.5 text-gray-800">
                        {c.grade_level_name ? `${c.grade_level_name} ` : ''}{c.classroom_name}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-gray-500">{c.total_students}</td>
                      <td className={`px-4 py-2.5 text-right tabular-nums ${rateColor(c.attendance_rate)}`}>
                        {c.attendance_rate != null ? `${c.attendance_rate}%` : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-red-600">{c.unjustified || ''}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-gray-500">{c.justified || ''}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-gray-500">{c.late || ''}</td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          onClick={() => handleExport(c.classroom_id)}
                          disabled={exportingId === c.classroom_id}
                          title="Exportar a Excel"
                          className="text-gray-400 hover:text-primary-600 disabled:opacity-40"
                        >
                          <FileDown size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Alertas de estudiantes */}
          <div>
            <h2 className="text-sm font-semibold text-gray-700 mb-2">
              Estudiantes con ≥3 inasistencias injustificadas
            </h2>
            {alerts.length === 0 ? (
              <div className="card p-6 text-center text-sm text-gray-400">Sin alertas en este período.</div>
            ) : (
              <div className="card divide-y divide-gray-100">
                {alerts.map(a => (
                  <div key={`${a.student_id}-${a.classroom_id}`} className="flex items-center justify-between px-4 py-2.5 text-sm">
                    <span className="text-gray-800">{a.last_name}, {a.first_name}</span>
                    <span className="text-gray-400 text-xs">{a.classroom_name}</span>
                    <span className="text-red-600 font-semibold tabular-nums">{a.unjustified_absences}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {!loading && !kpis && !error && (
        <div className="card p-12 text-center">
          <Eye size={44} className="mx-auto mb-4 text-gray-200" />
          <p className="font-medium text-gray-500">Selecciona un período</p>
        </div>
      )}
    </div>
  );
}
