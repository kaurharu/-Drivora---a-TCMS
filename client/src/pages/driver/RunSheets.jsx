import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../api.js';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import FileViewer from '../../components/FileViewer.jsx';
import { EditIcon, TrashIcon } from '../../components/Icons.jsx';
import { addDays, niceDate, todayISO } from '../../utils/dates.js';
import { sizeText, uploadFile } from '../../utils/upload.js';

export default function RunSheets() {
  const [data, setData] = useState(null);
  const [date, setDate] = useState(todayISO());
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ask, setAsk] = useState(null);
  const [view, setView] = useState(null); // the file open in the viewer
  const fileRef = useRef(null);
  const replaceRef = useRef(null);
  const [replaceId, setReplaceId] = useState(null); // the run sheet being swapped for a new photo
  const today = todayISO();

  const load = useCallback(() => {
    api('/run-sheets/mine').then(setData).catch(err => setError(err.message));
  }, []);
  useEffect(() => { load(); }, [load]);

  async function save(e) {
    e.preventDefault();
    if (!file) return;
    setError(''); setBusy(true);
    try {
      await uploadFile(`/run-sheets?date=${date}`, file);
      setFile(null);
      if (fileRef.current) fileRef.current.value = '';
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function sendWeek(weekStart) {
    setError('');
    try { await api('/run-sheets/send', { method: 'POST', body: { weekStart } }); load(); }
    catch (err) { setError(err.message); }
  }

  async function replace(e) {
    const newFile = e.target.files?.[0];
    e.target.value = '';
    if (!newFile || !replaceId) return;
    setError(''); setBusy(true);
    try { await uploadFile(`/run-sheets/${replaceId}`, newFile, 'PUT'); load(); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); setReplaceId(null); }
  }

  function pickReplacement(id) {
    setReplaceId(id);
    replaceRef.current?.click();
  }

  async function remove(id) {
    try { await api(`/run-sheets/${id}`, { method: 'DELETE' }); load(); }
    catch (err) { setError(err.message); }
  }

  if (!data) return error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>;

  const sent = new Map(data.sentWeeks.map(s => [s.week_start, s.sent_at]));
  const weeks = [...new Set(data.sheets.map(s => s.week_start))].sort().reverse();

  return (
    <>
      {view && <FileViewer {...view} onClose={() => setView(null)} />}
      {/* Hidden picker used by the Replace (pencil) button */}
      <input ref={replaceRef} type="file" accept="image/*,application/pdf,.heic,.heif" hidden onChange={replace} />
      <h1>Run sheets</h1>
      <p className="chip warn" style={{ whiteSpace: 'normal', padding: 10, borderRadius: 10, maxWidth: 640 }}>
        Run sheets are deleted 30 days after upload. Download any you need to keep.
      </p>

      <form className="card" onSubmit={save} style={{ gap: 10, maxWidth: 640 }}>
        <h2>Add a run sheet</h2>
        <label>Day worked
          <input type="date" value={date} min={addDays(today, -14)} max={today} onChange={e => setDate(e.target.value)} />
        </label>
        <label>Photo or PDF of your run sheet
          <input ref={fileRef} type="file" accept="image/*,.heic,.heif,application/pdf" onChange={e => setFile(e.target.files?.[0] ?? null)} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn" disabled={!file || busy}>{busy ? 'Uploading…' : 'Save run sheet'}</button>
      </form>

      {weeks.length === 0 && <p className="muted">No run sheets in the last 30 days.</p>}

      {weeks.map(w => {
        const files = data.sheets.filter(s => s.week_start === w).sort((a, b) => a.work_date.localeCompare(b.work_date));
        const sentAt = sent.get(w);
        return (
          <div key={w} className="card" style={{ gap: 6, maxWidth: 640 }}>
            <div className="row">
              <b>Week {niceDate(w)} – {niceDate(addDays(w, 6))}</b>
              <span className={`chip ${sentAt ? 'ok' : 'info'}`}>{sentAt ? 'Sent' : `${files.length} file${files.length === 1 ? '' : 's'}`}</span>
            </div>
            {files.map(f => (
              <div key={f.run_sheet_id} className="kv">
                <span>
                  <b>{niceDate(f.work_date)}</b><br />
                  <span className="muted" style={{ fontSize: 13 }}>{f.file_name} · {sizeText(f.size_bytes)} · deleted {niceDate(f.delete_on)}</span>
                </span>
                <span className="btn-row">
                  <button type="button" className="ghost quick" onClick={() => setView({ src: `/api/run-sheets/${f.run_sheet_id}/file`, title: f.file_name, isPdf: f.mime_type === 'application/pdf' })}>Open</button>
                  <button className="icon-btn-sm" title="Replace with a different photo" aria-label="Replace this run sheet" disabled={busy}
                    onClick={() => setAsk({ title: 'Replace this run sheet?', message: `${niceDate(f.work_date)} · ${f.file_name}. Pick the right photo next${sentAt ? '. Your contractor will see the new one.' : '.'}`, confirmLabel: 'Choose photo', cancelLabel: 'Cancel', onConfirm: () => pickReplacement(f.run_sheet_id) })}>
                    <EditIcon />
                  </button>
                  <button className="icon-btn-sm red" title="Delete this run sheet" aria-label="Delete this run sheet" disabled={busy}
                    onClick={() => setAsk({ title: 'Delete this run sheet?', message: `${niceDate(f.work_date)} · ${f.file_name}${sentAt ? '. This week was already sent, so it disappears for your contractor too.' : ''}`, confirmLabel: 'Yes, delete', cancelLabel: 'Cancel', onConfirm: () => remove(f.run_sheet_id) })}>
                    <TrashIcon />
                  </button>
                </span>
              </div>
            ))}
            {!sentAt && (
              <div className="btn-row" style={{ marginTop: 6 }}>
                <button className="btn" onClick={() => setAsk({ title: 'Send this week to your contractor?', message: 'They can see these files once sent. Files you add to this week later are shared too.', confirmLabel: 'Yes, send', onConfirm: () => sendWeek(w) })}>Send week to contractor</button>
              </div>
            )}
            <p className="muted" style={{ fontSize: 13 }}>{sentAt ? `Sent ${niceDate(sentAt.slice(0, 10))}. Your contractor can see these.` : 'Not sent yet. Your contractor sees them once you send.'}</p>
          </div>
        );
      })}
      <ConfirmDialog ask={ask} onClose={() => setAsk(null)} />
    </>
  );
}
