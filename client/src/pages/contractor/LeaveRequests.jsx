import { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { api } from '../../api.js';
import { niceDate, todayISO } from '../../utils/dates.js';
import { LEAVE_CHIP, LEAVE_WORD, MonthCalendar, MonthHeader } from '../driver/Leave.jsx';

const TABS = [
  { value: 'pending', label: 'Waiting' },
  { value: 'approved', label: 'Approved' },
  { value: '', label: 'All' },
];
const cap = (s) => s[0].toUpperCase() + s.slice(1);

export default function LeaveRequests() {
  const { refreshCounts } = useOutletContext() ?? {};
  const [tab, setTab] = useState('pending');
  const [all, setAll] = useState([]);
  const [month, setMonth] = useState(todayISO().slice(0, 8) + '01');
  const [declining, setDeclining] = useState(null);   // { id, note } while typing a reason
  const [error, setError] = useState('');

  const load = useCallback(() => { api('/leave/team').then(setAll).catch(err => setError(err.message)); }, []);
  useEffect(load, [load]);

  async function decide(id, status, note) {
    setError('');
    try {
      await api(`/leave/${id}/decision`, { method: 'PATCH', body: { status, note } });
      setDeclining(null);
      load();
      refreshCounts?.();
    } catch (err) {
      setError(err.message); // e.g. "Mia Nguyen is on shifts on ... Take them off those shifts first."
    }
  }

  const shown = tab ? all.filter(l => l.status === tab) : all;

  return (
    <>
      <h1>Leave requests</h1>

      <div className="card" style={{ gap: 10 }}>
        <MonthHeader month={month} setMonth={setMonth} />
        <MonthCalendar month={month} leave={all} />
        <p className="muted" style={{ fontSize: 13 }}>Everyone's leave. Lighter days are still waiting for you. Hover a day to see who.</p>
      </div>

      <div className="segmented" role="tablist" style={{ maxWidth: 420 }}>
        {TABS.map(t => (
          <button key={t.value} role="tab" aria-selected={tab === t.value} className={tab === t.value ? 'on' : ''} onClick={() => setTab(t.value)}>
            {t.label}{t.value === 'pending' ? ` (${all.filter(l => l.status === 'pending').length})` : ''}
          </button>
        ))}
      </div>
      {error && <p className="error" role="alert">{error}</p>}

      {shown.length === 0 ? <div className="card"><p className="muted">Nothing here.</p></div> : shown.map(l => (
        <div key={l.leave_id} className="card" style={{ gap: 6, maxWidth: 720 }}>
          <div className="row">
            <b>{l.full_name}</b>
            <span className={`chip ${LEAVE_CHIP[l.status]}`}>{cap(l.status)}</span>
          </div>
          <p>{LEAVE_WORD[l.leave_type]} leave · <b>{niceDate(l.from_date)}{l.to_date !== l.from_date ? ` – ${niceDate(l.to_date)}` : ''}</b> ({l.days} day{l.days === 1 ? '' : 's'})</p>
          <p className="muted" style={{ fontSize: 13 }}>{l.reason || 'No reason given'} · asked {niceDate(l.created_at.slice(0, 10))}{l.decision_note ? ` · your note: "${l.decision_note}"` : ''}</p>

          {l.status === 'pending' && (declining?.id === l.leave_id ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label>Reason for declining (optional, the driver sees it)
                <input value={declining.note} maxLength={300} onChange={e => setDeclining(d => ({ ...d, note: e.target.value }))} placeholder="e.g. Two drivers already off that week" />
              </label>
              <div className="btn-row">
                <button className="btn danger" onClick={() => decide(l.leave_id, 'declined', declining.note)}>Decline</button>
                <button className="ghost" onClick={() => setDeclining(null)}>Back</button>
              </div>
            </div>
          ) : (
            <div className="btn-row">
              <button className="btn" onClick={() => decide(l.leave_id, 'approved')}>Approve</button>
              <button className="ghost" onClick={() => setDeclining({ id: l.leave_id, note: '' })}>Decline</button>
            </div>
          ))}
        </div>
      ))}
      <p className="muted" style={{ fontSize: 13 }}>Approving marks those days as Off, so the driver can't be put on a shift then.</p>
    </>
  );
}
