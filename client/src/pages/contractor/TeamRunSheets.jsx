import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import FileViewer from '../../components/FileViewer.jsx';
import { addDays, niceDate } from '../../utils/dates.js';
import { sizeText } from '../../utils/upload.js';

// Run sheets your drivers have sent you (only weeks they pressed "Send" on)
export default function TeamRunSheets() {
  const [drivers, setDrivers] = useState([]);
  const [driverId, setDriverId] = useState('');
  const [sheets, setSheets] = useState(null);
  const [error, setError] = useState('');
  const [view, setView] = useState(null); // the file open in the viewer

  useEffect(() => {
    api('/drivers').then(list => {
      const others = list.filter(d => !d.is_owner_driver);
      setDrivers(others);
      const wanted = new URLSearchParams(window.location.search).get('driver');      // from a driver's page
        const pick = others.find(d => String(d.driver_id) === wanted) ?? others[0];
        if (pick) setDriverId(String(pick.driver_id)); else setSheets([]);
    }).catch(err => setError(err.message));
  }, []);

  useEffect(() => {
    if (!driverId) return;
    setSheets(null);
    api(`/run-sheets/team?driverId=${driverId}`).then(setSheets).catch(err => setError(err.message));
  }, [driverId]);

  const weeks = sheets ? [...new Set(sheets.map(s => s.week_start))].sort().reverse() : [];
  const name = drivers.find(d => String(d.driver_id) === driverId)?.full_name ?? '';

  return (
    <>
      {view && <FileViewer {...view} onClose={() => setView(null)} />}
      <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
        <h1>Run sheets</h1>
        {drivers.length > 0 && (
          <label style={{ maxWidth: 240 }}>Driver
            <select value={driverId} onChange={e => setDriverId(e.target.value)}>
              {drivers.map(d => <option key={d.driver_id} value={d.driver_id}>{d.full_name}</option>)}
            </select>
          </label>
        )}
      </div>
      <p className="muted" style={{ fontSize: 13 }}>You see a week once the driver sends it. Files are deleted 30 days after upload.</p>
      {error && <p className="error" role="alert">{error}</p>}

      {sheets === null ? <p className="muted">Loading…</p> : weeks.length === 0 ? (
        <div className="card"><p className="muted">{drivers.length ? `${name} hasn't sent any run sheets in the last 30 days.` : 'Add a driver first.'}</p></div>
      ) : weeks.map(w => {
        const files = sheets.filter(s => s.week_start === w).sort((a, b) => a.work_date.localeCompare(b.work_date));
        return (
          <div key={w} className="card" style={{ gap: 6, maxWidth: 640 }}>
            <div className="row">
              <b>Week {niceDate(w)} – {niceDate(addDays(w, 6))}</b>
              <span className="chip ok">{files.length} file{files.length === 1 ? '' : 's'}</span>
            </div>
            {files.map(f => (
              <div key={f.run_sheet_id} className="kv">
                <span>
                  <b>{niceDate(f.work_date)}</b><br />
                  <span className="muted" style={{ fontSize: 13 }}>{f.file_name} · {sizeText(f.size_bytes)} · deleted {niceDate(f.delete_on)}</span>
                </span>
                <button type="button" className="ghost quick" onClick={() => setView({ src: `/api/run-sheets/${f.run_sheet_id}/file`, title: f.file_name, isPdf: f.mime_type === 'application/pdf' })}>Open</button>
              </div>
            ))}
          </div>
        );
      })}
    </>
  );
}
