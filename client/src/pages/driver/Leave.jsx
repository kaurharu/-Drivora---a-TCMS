import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api.js';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import { addDays, fromISO, niceDate, todayISO, toISO } from '../../utils/dates.js';

export const LEAVE_CHIP = { approved: 'ok', pending: 'warn', declined: 'off', cancelled: 'off' };
export const LEAVE_WORD = { annual: 'Annual', personal: 'Personal' };
const cap = (s) => s[0].toUpperCase() + s.slice(1);

// A month calendar with leave days coloured in (pending leave is shown lighter)
export function MonthCalendar({ month, leave }) {
  const first = fromISO(month);
  const startPad = (first.getDay() + 6) % 7;                       // Monday first
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells = [...Array(startPad).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => toISO(new Date(first.getFullYear(), first.getMonth(), i + 1)))];
  const leaveOn = (iso) => leave.find(l => ['approved', 'pending'].includes(l.status) && iso >= l.from_date && iso <= l.to_date);

  return (
    <div className="cal">
      {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i} className="cal-head">{d}</span>)}
      {cells.map((iso, i) => {
        if (!iso) return <span key={i} />;
        const l = leaveOn(iso);
        return (
          <span key={iso} className={`cal-day ${l ? l.leave_type : ''} ${l?.status === 'pending' ? 'pending' : ''} ${iso === todayISO() ? 'today' : ''}`}
            title={l ? `${LEAVE_WORD[l.leave_type]} leave (${l.status})${l.full_name ? ` · ${l.full_name}` : ''}` : ''}>
            {fromISO(iso).getDate()}
          </span>
        );
      })}
    </div>
  );
}

export function MonthHeader({ month, setMonth }) {
  const move = (n) => { const d = fromISO(month); setMonth(toISO(new Date(d.getFullYear(), d.getMonth() + n, 1))); };
  return (
    <div className="row">
      <button className="ghost" aria-label="Previous month" onClick={() => move(-1)}>‹</button>
      <b>{fromISO(month).toLocaleDateString('en-AU', { month: 'long', year: 'numeric' })}</b>
      <button className="ghost" aria-label="Next month" onClick={() => move(1)}>›</button>
    </div>
  );
}

export default function Leave() {
  const [leave, setLeave] = useState([]);
  const [month, setMonth] = useState(todayISO().slice(0, 8) + '01');
  const [form, setForm] = useState({ leaveType: 'annual', fromDate: addDays(todayISO(), 7), toDate: addDays(todayISO(), 7), reason: '' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(null);
  const closeAsk = useCallback(() => setAsk(null), []);

  const load = useCallback(() => { api('/leave/mine').then(setLeave).catch(err => setError(err.message)); }, []);
  useEffect(load, [load]);

  const update = (e) => setForm(f => ({ ...f, [e.target.name]: e.target.value }));

  async function apply(e) {
    e.preventDefault();
    setError(''); setMessage('');
    if (form.toDate < form.fromDate) return setError('The "To" date must be on or after the "From" date.');
    setBusy(true);
    try {
      const created = await api('/leave', { method: 'POST', body: form });
      setLeave(list => [created, ...list]);
      setMessage('Sent to your contractor. You will see Approved or Declined here.');
      setForm(f => ({ ...f, reason: '' }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function cancel(l) {
    try {
      await api(`/leave/${l.leave_id}`, { method: 'DELETE' });
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  const canCancel = (l) => l.status === 'pending' || (l.status === 'approved' && l.from_date > todayISO());

  return (
    <>
      <h1>Leave</h1>

      <div className="card" style={{ gap: 10 }}>
        <MonthHeader month={month} setMonth={setMonth} />
        <MonthCalendar month={month} leave={leave} />
        <div className="btn-row" style={{ fontSize: 13 }}>
          <span className="chip info">Annual</span><span className="chip warn">Personal</span>
          <span className="muted">Lighter = waiting for approval</span>
        </div>
      </div>

      <form className="card" onSubmit={apply} style={{ gap: 10, maxWidth: 640 }}>
        <h2>Apply for leave</h2>
        <label>Type
          <select name="leaveType" value={form.leaveType} onChange={update}>
            <option value="annual">Annual leave</option>
            <option value="personal">Personal leave</option>
          </select>
        </label>
        <div className="two-col">
          <label>From<input type="date" name="fromDate" min={todayISO()} value={form.fromDate} onChange={update} required /></label>
          <label>To<input type="date" name="toDate" min={form.fromDate} value={form.toDate} onChange={update} required /></label>
        </div>
        <label>Reason (optional)<input name="reason" maxLength={300} value={form.reason} onChange={update} placeholder="e.g. Family visit" /></label>
        {error && <p className="error" role="alert">{error}</p>}
        {message && <p className="chip ok" style={{ whiteSpace: 'normal', padding: 10, borderRadius: 10 }} role="status">{message}</p>}
        <button className="btn" disabled={busy}>{busy ? 'Sending…' : 'Send request'}</button>
      </form>

      <div className="card" style={{ gap: 0 }}>
        <h2 style={{ marginBottom: 6 }}>My requests</h2>
        {leave.length === 0 && <p className="muted">No leave requests yet.</p>}
        {leave.map(l => (
          <div key={l.leave_id} className="kv">
            <span>
              <b>{LEAVE_WORD[l.leave_type]} · {niceDate(l.from_date)}{l.to_date !== l.from_date ? ` – ${niceDate(l.to_date)}` : ''}</b>
              <span className="muted"> ({l.days} day{l.days === 1 ? '' : 's'})</span><br />
              <span className="muted" style={{ fontSize: 13 }}>
                {l.reason || 'No reason given'}{l.decision_note ? ` · Contractor: "${l.decision_note}"` : ''}
              </span>
            </span>
            <span className="icon-row">
              <span className={`chip ${LEAVE_CHIP[l.status]}`}>{cap(l.status)}</span>
              {canCancel(l) && (
                <button className="ghost" style={{ minHeight: 32, fontSize: 13 }}
                  onClick={() => setAsk({
                    title: 'Cancel this leave?',
                    message: `${LEAVE_WORD[l.leave_type]} leave, ${niceDate(l.from_date)}${l.to_date !== l.from_date ? ` – ${niceDate(l.to_date)}` : ''}.`,
                    confirmLabel: 'Yes, cancel it', onConfirm: () => cancel(l),
                  })}>Cancel</button>
              )}
            </span>
          </div>
        ))}
      </div>

      <ConfirmDialog ask={ask} onClose={closeAsk} />
    </>
  );
}
