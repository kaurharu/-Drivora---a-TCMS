import { useState } from 'react';
import { useAuth } from '../../auth/AuthContext.jsx';
import PreviewBanner from '../../components/PreviewBanner.jsx';
import { addDays, fromISO, niceDate, todayISO, toISO } from '../../utils/dates.js';
import { SAMPLE_LEAVE } from './sample.js';

const STATUS = { Approved: 'ok', Pending: 'warn', Declined: 'off' };

// A month calendar with leave days coloured in
function MonthCalendar({ month, leave }) {
  const first = fromISO(month);
  const startPad = (first.getDay() + 6) % 7;                       // Monday first
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells = [...Array(startPad).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => toISO(new Date(first.getFullYear(), first.getMonth(), i + 1)))];
  const typeOn = (iso) => leave.find(l => l.status !== 'Declined' && iso >= l.from && iso <= l.to)?.type;

  return (
    <div className="cal">
      {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i} className="cal-head">{d}</span>)}
      {cells.map((iso, i) => {
        if (!iso) return <span key={i} />;
        const type = typeOn(iso);
        return (
          <span key={iso} className={`cal-day ${type ? type.toLowerCase() : ''} ${iso === todayISO() ? 'today' : ''}`} title={type ? `${type} leave` : ''}>
            {fromISO(iso).getDate()}
          </span>
        );
      })}
    </div>
  );
}

export default function Leave() {
  const { user } = useAuth();
  const [leave, setLeave] = useState(SAMPLE_LEAVE);
  const [month, setMonth] = useState(todayISO().slice(0, 8) + '01');
  const [form, setForm] = useState({ type: 'Annual', from: addDays(todayISO(), 7), to: addDays(todayISO(), 7), reason: '' });
  const [message, setMessage] = useState('');

  const moveMonth = (n) => { const d = fromISO(month); setMonth(toISO(new Date(d.getFullYear(), d.getMonth() + n, 1))); };
  const update = (e) => setForm(f => ({ ...f, [e.target.name]: e.target.value }));

  function apply(e) {
    e.preventDefault();
    if (form.to < form.from) return setMessage('The "To" date must be on or after the "From" date.');
    setLeave(list => [{ id: Date.now(), ...form, status: 'Pending', sent: todayISO() }, ...list]);
    setMessage(`Sent to your contractor (preview only). ${user?.role === 'contractor' ? '' : 'You will see Approved or Declined here.'}`);
    setForm(f => ({ ...f, reason: '' }));
  }

  return (
    <>
      <h1>Leave</h1>
      <PreviewBanner version={2} />

      <div className="card" style={{ gap: 10 }}>
        <div className="row">
          <button className="ghost" aria-label="Previous month" onClick={() => moveMonth(-1)}>‹</button>
          <b>{fromISO(month).toLocaleDateString('en-AU', { month: 'long', year: 'numeric' })}</b>
          <button className="ghost" aria-label="Next month" onClick={() => moveMonth(1)}>›</button>
        </div>
        <MonthCalendar month={month} leave={leave} />
        <div className="btn-row"><span className="chip info">Annual</span><span className="chip warn">Personal</span></div>
      </div>

      <form className="card" onSubmit={apply} style={{ gap: 10, maxWidth: 640 }}>
        <h2>Apply for leave</h2>
        <label>Type
          <select name="type" value={form.type} onChange={update}>
            <option value="Annual">Annual leave</option>
            <option value="Personal">Personal leave</option>
          </select>
        </label>
        <div className="two-col">
          <label>From<input type="date" name="from" value={form.from} onChange={update} required /></label>
          <label>To<input type="date" name="to" value={form.to} onChange={update} required /></label>
        </div>
        <label>Reason (optional)<input name="reason" value={form.reason} onChange={update} placeholder="e.g. Family visit" /></label>
        {message && <p className="chip info" style={{ whiteSpace: 'normal', padding: 10, borderRadius: 10 }} role="status">{message}</p>}
        <button className="btn">Send request</button>
      </form>

      <div className="card" style={{ gap: 0 }}>
        <h2 style={{ marginBottom: 6 }}>My requests</h2>
        {leave.map(l => (
          <div key={l.id} className="kv">
            <span>
              <b>{l.type} · {niceDate(l.from)}{l.to !== l.from ? ` – ${niceDate(l.to)}` : ''}</b><br />
              <span className="muted" style={{ fontSize: 13 }}>Sent {niceDate(l.sent)}{l.reason ? ` · ${l.reason}` : ''}</span>
            </span>
            <span className={`chip ${STATUS[l.status]}`}>{l.status}</span>
          </div>
        ))}
      </div>
    </>
  );
}
