import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Download, UploadCloud, FileSpreadsheet,
  CheckCircle2, AlertTriangle, Loader2, Trash2,
} from 'lucide-react';
import { studentsApi } from '../api/students.api';
import { academicApi } from '../../academic/api/academic.api';
import { downloadExcel } from '../../../shared/utils/exportBlob';
import { useToast, Toast } from '../../../shared/hooks/useToast';
import ImportPreviewTable from '../components/ImportPreviewTable';

function Spinner({ size = 16 }) {
  return <Loader2 size={size} className="animate-spin inline" />;
}

/** Lee un File como base64 (sin el prefijo data:). */
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',').pop());
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function StudentImportPage() {
  const navigate = useNavigate();
  const [toast, showToast, dismissToast] = useToast();

  const [step, setStep]       = useState('upload');      // 'upload' | 'review' | 'done'
  const [batch, setBatch]     = useState(null);
  const [rows, setRows]       = useState([]);
  const [summary, setSummary] = useState(null);
  const [classrooms, setClassrooms] = useState([]);
  const [classroomId, setClassroomId] = useState('');
  const [busy, setBusy]       = useState(false);
  const [drafts, setDrafts]   = useState([]);
  const [result, setResult]   = useState(null);
  const flushRows = useRef(null);

  // Grupos + borradores pendientes al montar
  useEffect(() => {
    academicApi.getClassrooms().then(({ data }) => setClassrooms(data.data || [])).catch(() => {});
    studentsApi.importList().then(({ data }) => setDrafts(data.data || [])).catch(() => {});
  }, []);

  const openBatch = useCallback((b) => {
    setBatch(b);
    setRows(b.rows);
    setSummary(b.summary);
    setClassroomId(b.classroom_id || '');
    setStep('review');
  }, []);

  const handleTemplate = async () => {
    try {
      await downloadExcel('/students/import/template', {}, 'plantilla_estudiantes.xlsx');
    } catch {
      showToast('No se pudo descargar la plantilla.', 'error');
    }
  };

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      showToast('El archivo debe ser un Excel (.xlsx).', 'error');
      return;
    }
    setBusy(true);
    try {
      const fileBase64 = await fileToBase64(file);
      const { data } = await studentsApi.importParse({
        fileBase64, filename: file.name,
        classroomId: classroomId || null,
      });
      openBatch(data.data);
    } catch (err) {
      showToast(err.response?.data?.error || 'No se pudo procesar el archivo.', 'error');
    } finally { setBusy(false); }
  };

  const resumeDraft = async (id) => {
    try {
      const { data } = await studentsApi.importGet(id);
      openBatch(data.data);
    } catch {
      showToast('No se pudo abrir el borrador.', 'error');
    }
  };

  const discardDraft = async (id) => {
    if (!confirm('¿Descartar este borrador de importación?')) return;
    try {
      await studentsApi.importDiscard(id);
      setDrafts((d) => d.filter((x) => x.id !== id));
      if (batch?.id === id) { setBatch(null); setStep('upload'); }
    } catch {
      showToast('No se pudo descartar.', 'error');
    }
  };

  const confirmImport = async () => {
    // Las ediciones con autosave pendiente deben llegar al servidor antes de confirmar.
    setBusy(true);
    let latest = summary;
    try {
      latest = (await flushRows.current?.()) || summary;
    } finally { setBusy(false); }
    const errors = latest?.error || 0;
    if ((latest?.valid || 0) === 0) return;
    if (errors > 0 && !confirm(`${errors} fila(s) con error no se importarán. ¿Continuar?`)) return;
    setBusy(true);
    try {
      const { data } = await studentsApi.importConfirm(batch.id);
      setResult(data.data);
      setStep('done');
    } catch (err) {
      showToast(err.response?.data?.error || 'No se pudo confirmar la importación.', 'error');
    } finally { setBusy(false); }
  };

  // ─────────────────────────────────────────────────────────────────────────

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate('/app/students')} className="p-1.5 rounded-lg hover:bg-gray-100" title="Volver">
          <ArrowLeft size={20} style={{ color: 'var(--color-muted)' }} />
        </button>
        <div>
          <h1 className="page-title">Importar estudiantes</h1>
          <p className="page-subtitle">Sube un Excel, revisa la tabla y confirma</p>
        </div>
      </div>

      <Toast toast={toast} onDismiss={dismissToast} />

      {/* ── Paso 1: Subir ──────────────────────────────────────────────── */}
      {step === 'upload' && (
        <div className="space-y-5">
          {drafts.length > 0 && (
            <div className="card p-4 border-amber-200 bg-amber-50">
              <p className="text-sm font-medium text-amber-800 mb-2">Tienes importaciones sin terminar</p>
              <div className="space-y-2">
                {drafts.map((d) => (
                  <div key={d.id} className="flex items-center justify-between gap-3 text-sm">
                    <span className="text-amber-900 truncate">
                      {d.original_filename} · {d.summary.total} filas ({d.summary.valid} listas)
                    </span>
                    <div className="flex gap-2 shrink-0">
                      <button onClick={() => resumeDraft(d.id)} className="btn-secondary text-xs">Continuar</button>
                      <button onClick={() => discardDraft(d.id)} className="p-1 text-amber-600 hover:text-red-600" title="Descartar">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="card p-6 space-y-4">
            <div className="flex items-start gap-3">
              <FileSpreadsheet size={22} className="text-emerald-600 shrink-0 mt-0.5" />
              <div className="text-sm text-gray-600">
                <p className="font-medium text-gray-800">1. Descarga la plantilla y llénala</p>
                <p>Columnas: <strong>Apellidos, Nombres, Tipo Doc, Documento, Celular acudiente</strong>. No cambies los encabezados.</p>
              </div>
            </div>
            <button onClick={handleTemplate} className="btn-secondary text-sm">
              <Download size={14} /> Descargar plantilla (.xlsx)
            </button>

            <hr className="border-gray-100" />

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Matricular a todos en un grupo <span className="text-gray-400">(opcional)</span>
              </label>
              <select value={classroomId} onChange={(e) => setClassroomId(e.target.value)} className="input text-sm max-w-sm">
                <option value="">No matricular ahora</option>
                {classrooms.map((c) => (
                  <option key={c.id} value={c.id}>{c.grade_level_name} {c.name}</option>
                ))}
              </select>
            </div>

            <label className={`flex flex-col items-center justify-center gap-2 border-2 border-dashed rounded-xl py-10 cursor-pointer transition-colors ${
              busy ? 'opacity-60 pointer-events-none' : 'border-gray-300 hover:border-emerald-400 hover:bg-emerald-50/40'
            }`}>
              {busy ? <Spinner size={22} /> : <UploadCloud size={26} className="text-gray-400" />}
              <span className="text-sm text-gray-600">
                {busy ? 'Procesando…' : '2. Selecciona tu archivo .xlsx'}
              </span>
              <input type="file" accept=".xlsx" className="hidden" onChange={handleFile} disabled={busy} />
            </label>
          </div>
        </div>
      )}

      {/* ── Paso 2: Revisar ────────────────────────────────────────────── */}
      {step === 'review' && batch && (
        <div className="space-y-4">
          <div className="card p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-4 text-sm">
              <span className="text-gray-500">{batch.original_filename}</span>
              <span className="text-emerald-700 font-medium">{summary?.valid || 0} listas</span>
              {(summary?.duplicate || 0) > 0 && <span className="text-amber-600">{summary.duplicate} ya existen</span>}
              {(summary?.error || 0) > 0 && <span className="text-red-600">{summary.error} con error</span>}
              {(summary?.imported || 0) > 0 && <span className="text-emerald-600">{summary.imported} importadas</span>}
            </div>
            <div className="flex gap-2">
              <button onClick={() => discardDraft(batch.id)} className="btn-secondary text-sm">Descartar</button>
              <button
                onClick={confirmImport}
                disabled={busy || (summary?.valid || 0) === 0}
                className="btn-primary text-sm"
              >
                {busy ? <Spinner size={14} /> : <CheckCircle2 size={15} />}
                Confirmar importación
              </button>
            </div>
          </div>

          <p className="text-xs text-gray-400">
            Corrige las celdas en rojo; los cambios se guardan solos. Las filas en ámbar (ya existen)
            se omitirán al confirmar.
          </p>

          <ImportPreviewTable
            flushRef={flushRows}
            batchId={batch.id}
            rows={rows}
            onRowsChange={setRows}
            onSummary={setSummary}
            showToast={showToast}
          />
        </div>
      )}

      {/* ── Paso 3: Resultado ──────────────────────────────────────────── */}
      {step === 'done' && result && (
        <div className="card p-8 text-center max-w-md mx-auto">
          <div className="w-14 h-14 rounded-full bg-emerald-100 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 size={28} className="text-emerald-600" />
          </div>
          <h2 className="text-lg font-bold text-gray-900 mb-1">Importación completada</h2>
          <p className="text-sm text-gray-500">
            {result.created} estudiante(s) creado(s)
            {result.skippedDuplicate > 0 && ` · ${result.skippedDuplicate} omitido(s) (ya existían)`}
            {result.skippedError > 0 && ` · ${result.skippedError} con error sin importar`}
            {result.enrolled && ' · matriculados en el grupo'}
          </p>
          {result.skippedError > 0 && (
            <div className="mt-3 flex items-center gap-2 justify-center text-xs text-amber-600">
              <AlertTriangle size={13} /> Quedaron filas con error en el borrador para corregir.
            </div>
          )}
          <button onClick={() => navigate('/app/students')} className="btn-primary w-full justify-center mt-6">
            Ir a estudiantes
          </button>
        </div>
      )}
    </div>
  );
}
