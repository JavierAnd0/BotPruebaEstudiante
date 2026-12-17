import { useEffect, useRef, useState } from 'react';
import { Trash2, Check, Loader2, AlertCircle, Plus } from 'lucide-react';
import { studentsApi } from '../api/students.api';

const DOC_TYPES = ['TI', 'CC', 'RC', 'CE', 'PA', 'PEP'];

const COLS = [
  { key: 'lastName',       label: 'Apellidos',        type: 'text',   w: 'min-w-[180px]' },
  { key: 'firstName',      label: 'Nombres',          type: 'text',   w: 'min-w-[170px]' },
  { key: 'documentType',   label: 'Tipo',             type: 'select', w: 'w-[90px]' },
  { key: 'documentNumber', label: 'Documento',        type: 'text',   w: 'w-[150px]' },
  { key: 'parentPhone',    label: 'Celular acudiente', type: 'text',  w: 'w-[160px]' },
];

const STATUS_ROW = {
  valid:     'bg-white',
  duplicate: 'bg-amber-50',
  error:     'bg-red-50',
  imported:  'bg-emerald-50/60',
};

function errFor(row, field) {
  return (row.errors || []).find((e) => e.field === field)?.message;
}

/**
 * Tabla editable del borrador de importación. Cada cambio se guarda solo
 * (debounce ~600 ms) contra PUT /students/import/:batchId/rows/:rowNumber.
 */
export default function ImportPreviewTable({ batchId, rows, onRowsChange, onSummary, showToast, flushRef }) {
  const [saveState, setSaveState] = useState({}); // rowNumber -> 'saving'|'saved'|'error'
  const timers  = useRef({});
  const pending = useRef({});
  const inflight = useRef(new Set());
  const lastSummary = useRef(null);

  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), []);

  const flush = (rowNumber) => {
    const p = save(rowNumber);
    inflight.current.add(p);
    return p.finally(() => inflight.current.delete(p));
  };

  // Guarda todo lo pendiente y espera los guardados en curso (antes de confirmar).
  if (flushRef) {
    flushRef.current = async () => {
      Object.values(timers.current).forEach(clearTimeout);
      Object.keys(pending.current).forEach((rn) => { if (pending.current[rn]) flush(Number(rn)); });
      await Promise.all([...inflight.current]);
      return lastSummary.current; // resumen más reciente del servidor (o null si no hubo guardados)
    };
  }

  const save = async (rowNumber) => {
    const patch = pending.current[rowNumber];
    if (!patch) return;
    pending.current[rowNumber] = null;
    setSaveState((s) => ({ ...s, [rowNumber]: 'saving' }));
    try {
      const { data } = await studentsApi.importUpdateRow(batchId, rowNumber, patch);
      onRowsChange((cur) => cur.map((r) => (r.rowNumber === rowNumber ? data.data.row : r)));
      lastSummary.current = data.data.summary;
      onSummary(data.data.summary);
      setSaveState((s) => ({ ...s, [rowNumber]: 'saved' }));
      setTimeout(() => setSaveState((s) => (s[rowNumber] === 'saved' ? { ...s, [rowNumber]: undefined } : s)), 1500);
    } catch (err) {
      setSaveState((s) => ({ ...s, [rowNumber]: 'error' }));
      showToast(err.response?.data?.error || 'No se pudo guardar la fila.', 'error');
    }
  };

  const handleChange = (rowNumber, field, value) => {
    onRowsChange((cur) => cur.map((r) => (r.rowNumber === rowNumber ? { ...r, [field]: value } : r)));
    pending.current[rowNumber] = { ...(pending.current[rowNumber] || {}), [field]: value };
    clearTimeout(timers.current[rowNumber]);
    timers.current[rowNumber] = setTimeout(() => flush(rowNumber), 600);
  };

  const handleBlur = (rowNumber) => {
    if (pending.current[rowNumber]) { clearTimeout(timers.current[rowNumber]); flush(rowNumber); }
  };

  const deleteRow = async (rowNumber) => {
    try {
      const { data } = await studentsApi.importDeleteRow(batchId, rowNumber);
      onRowsChange((cur) => cur.filter((r) => r.rowNumber !== rowNumber));
      onSummary(data.data.summary);
    } catch (err) {
      showToast(err.response?.data?.error || 'No se pudo eliminar la fila.', 'error');
    }
  };

  const addRow = async () => {
    try {
      const { data } = await studentsApi.importAddRow(batchId);
      onRowsChange((cur) => [...cur, data.data.row]);
      onSummary(data.data.summary);
    } catch (err) {
      showToast(err.response?.data?.error || 'No se pudo agregar la fila.', 'error');
    }
  };

  return (
    <div>
      <div className="overflow-x-auto border border-gray-200 rounded-xl">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200">
              <th className="w-10 px-2 py-2 text-xs font-medium text-gray-400">#</th>
              {COLS.map((c) => (
                <th key={c.key} className="px-2 py-2 text-left text-xs font-semibold text-gray-600">{c.label}</th>
              ))}
              <th className="w-24 px-2 py-2 text-xs font-medium text-gray-400">Estado</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const imported = row.status === 'imported';
              const st = saveState[row.rowNumber];
              return (
                <tr key={row.rowNumber} className={`border-b border-gray-100 last:border-0 ${STATUS_ROW[row.status] || 'bg-white'}`}>
                  <td className="px-2 py-1.5 text-center text-xs text-gray-400">{row.rowNumber}</td>
                  {COLS.map((c) => {
                    const e = errFor(row, c.key);
                    const base = `w-full rounded border px-2 py-1 text-sm bg-white disabled:bg-transparent disabled:border-transparent ${
                      e ? 'border-red-400' : 'border-gray-200 focus:border-emerald-500'
                    } focus:outline-none focus:ring-1 focus:ring-emerald-500`;
                    return (
                      <td key={c.key} className={`px-2 py-1.5 align-top ${c.w}`}>
                        {c.type === 'select' ? (
                          <select
                            className={base}
                            value={row[c.key] || 'TI'}
                            disabled={imported}
                            onChange={(ev) => handleChange(row.rowNumber, c.key, ev.target.value)}
                            onBlur={() => handleBlur(row.rowNumber)}
                          >
                            {DOC_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                          </select>
                        ) : (
                          <input
                            className={base}
                            value={row[c.key] ?? ''}
                            disabled={imported}
                            onChange={(ev) => handleChange(row.rowNumber, c.key, ev.target.value)}
                            onBlur={() => handleBlur(row.rowNumber)}
                          />
                        )}
                        {e && <p className="text-[11px] text-red-500 mt-0.5">{e}</p>}
                      </td>
                    );
                  })}
                  <td className="px-2 py-1.5 text-center">
                    {st === 'saving' && <Loader2 size={14} className="animate-spin text-gray-400 inline" />}
                    {st === 'saved'  && <Check size={14} className="text-emerald-600 inline" />}
                    {!st && row.status === 'duplicate' && <span className="text-[11px] text-amber-600">ya existe</span>}
                    {!st && row.status === 'error' && <AlertCircle size={14} className="text-red-500 inline" />}
                    {!st && row.status === 'valid' && <Check size={14} className="text-emerald-500 inline opacity-60" />}
                    {!st && row.status === 'imported' && <span className="text-[11px] text-emerald-600">importado</span>}
                  </td>
                  <td className="px-1 py-1.5 text-center">
                    {!imported && (
                      <button
                        onClick={() => deleteRow(row.rowNumber)}
                        className="p-1 rounded text-gray-300 hover:text-red-500 hover:bg-red-50"
                        title="Quitar fila"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <button onClick={addRow} className="mt-3 inline-flex items-center gap-1.5 text-sm text-emerald-700 hover:text-emerald-900 font-medium">
        <Plus size={14} /> Agregar fila
      </button>
    </div>
  );
}
