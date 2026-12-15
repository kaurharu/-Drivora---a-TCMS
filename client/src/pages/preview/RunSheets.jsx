import { useRef, useState } from 'react';
import PreviewBanner from '../../components/PreviewBanner.jsx';
import { addDays, mondayOf, niceDate, todayISO } from '../../utils/dates.js';
import { SAMPLE_OLD_WEEK, SAMPLE_RUN_SHEETS } from './sample.js';

export default function RunSheets() {
  const [sheets, setSheets] = useState(SAMPLE_RUN_SHEETS);
  const [sent, setSent] = useState({});          // weekMonday -> true once sent
  const [file, setFile] = useState(null);
  const fileRef = useRef(null);
  const today = todayISO();

  function save(e) {
    e.preventDefault();
    if (!file) return;
    setSheets(list => [...list, { id: Date.now(), date: today, file: file.name }]);
    setFile(null);
    if (fileRef.current) fileRef.current.value = '';
  }

  // Group the files by week (newest week first)
  const weeks = [...new Set(sheets.map(s => mondayOf(s.date)))].sort().reverse();

  return (
    <>
      <h1>Run sheets</h1>
      <PreviewBanner version={3} />
      <p className="chip warn" style={{ whiteSpace: 'normal', padding: 10, borderRadius: 10 }}>
        Run sheets are deleted 30 days after upload. Download any you need to keep.
      </p>

      <form className="card" onSubmit={save} style={{ gap: 10, maxWidth: 640 }}>
        <h2>Today · {niceDate(today)}</h2>
        <label>Photo or PDF of your run sheet
          <input ref={fileRef} type="file" accept="image/*,application/pdf" capture="environment" onChange={e => setFile(e.target.files?.[0] ?? null)} />
        </label>
        <button className="btn" disabled={!file}>Save run sheet</button>
      </form>

      {weeks.map(w => {
        const files = sheets.filter(s => mondayOf(s.date) === w).sort((a, b) => a.date.localeCompare(b.date));
        return (
          <div key={w} className="card" style={{ gap: 6 }}>
            <div className="row">
              <b>Week {niceDate(w)} – {niceDate(addDays(w, 6))}</b>
              <span className="chip info">{files.length} file{files.length === 1 ? '' : 's'}</span>
            </div>
            {files.map(f => (
              <div key={f.id} className="kv">
                <span>{niceDate(f.date)}</span>
                <span className="muted">{f.file} · deleted {niceDate(addDays(f.date, 30))}</span>
              </div>
            ))}
            <div className="btn-row" style={{ marginTop: 6 }}>
              <button className="btn" disabled={sent[w]} onClick={() => setSent(s => ({ ...s, [w]: true }))}>{sent[w] ? 'Sent ✓' : 'Send week to contractor'}</button>
              <button className="ghost" disabled title="Comes when this page is working">Download (ZIP)</button>
            </div>
            <p className="muted" style={{ fontSize: 13 }}>{sent[w] ? 'Your contractor can see these now.' : 'Not sent yet. Your contractor sees them once you send.'}</p>
          </div>
        );
      })}

      <div className="card row">
        <span><b>Week {niceDate(SAMPLE_OLD_WEEK.monday)} – {niceDate(addDays(SAMPLE_OLD_WEEK.monday, 6))}</b><br /><span className="muted" style={{ fontSize: 13 }}>{SAMPLE_OLD_WEEK.files} files</span></span>
        <span className="chip warn">Deleting soon</span>
      </div>
    </>
  );
}
