import { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { addDays, hoursText, niceDate, todayISO } from '../utils/dates.js';

const money = (n) => Number(n).toLocaleString('en-AU', { style: 'currency', currency: 'AUD' });
const STATUS = { sent: ['Sent', 'info'], paid: ['Paid', 'ok'], delayed: ['Delayed', 'warn'] };
const dayOf = (timestamp) => timestamp?.slice(0, 10);

// What each payment update says on the timeline
function eventText(e) {
  if (e.kind === 'sent') return 'Invoice sent';
  if (e.kind === 'paid') return 'Payment done';
  return `Payment delayed: expected by ${niceDate(e.expectedDate)}`;
}

// One private thread per driver: invoices and payment updates only, no typing.
// Drivers just read it. Contractors can mark an invoice paid or delayed.
export default function Payments() {
  const { user } = useAuth();
  const { refreshCounts } = useOutletContext() ?? {};
  const isContractor = user?.role === 'contractor';

  const [drivers, setDrivers] = useState([]);
  const [driverId, setDriverId] = useState('');
  const [invoices, setInvoices] = useState(null);
  const [expected, setExpected] = useState(addDays(todayISO(), 7));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Contractor: load the team once and pick the first driver
  useEffect(() => {
    if (!isContractor) return;
    api('/drivers')
      .then(list => {
        const others = list.filter(d => !d.is_owner_driver);
        setDrivers(others);
        const wanted = new URLSearchParams(window.location.search).get('driver');      // from a driver's page
        const pick = others.find(d => String(d.driver_id) === wanted) ?? others[0];
        if (pick) setDriverId(String(pick.driver_id));
        else setInvoices([]);
      })
      .catch(err => setError(err.message));
  }, [isContractor]);

  const load = useCallback(() => {
    if (isContractor && !driverId) return;
    const url = isContractor ? `/invoices/team?driverId=${driverId}` : '/invoices/mine';
    api(url)
      .then(list => setInvoices([...list].sort((a, b) => a.week_start.localeCompare(b.week_start))))
      .catch(err => setError(err.message));
  }, [isContractor, driverId]);

  useEffect(() => { load(); }, [load]);

  if (!user) return null;

  const driverName = drivers.find(d => String(d.driver_id) === driverId)?.full_name ?? '';
  const other = isContractor ? driverName : 'your contractor';
  const open = invoices ? [...invoices].reverse().find(i => i.status !== 'paid') : null;

  async function update(status) {
    setError(''); setBusy(true);
    try {
      await api(`/invoices/${open.invoice_id}/payment`, {
        method: 'PATCH', body: status === 'delayed' ? { status, expectedDate: expected } : { status },
      });
      load();
      refreshCounts?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const who = (e) => e.byRole === 'contractor' ? (isContractor ? 'You' : e.byName) : (isContractor ? e.byName : 'You');

  return (
    <>
      <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
        <div>
          <p className="muted">Private · you and {other}</p>
          <h1>Payments</h1>
        </div>
        {isContractor && drivers.length > 0 && (
          <label style={{ maxWidth: 240 }}>Driver
            <select value={driverId} onChange={e => { setInvoices(null); setDriverId(e.target.value); }}>
              {drivers.map(d => <option key={d.driver_id} value={d.driver_id}>{d.full_name}</option>)}
            </select>
          </label>
        )}
      </div>
      <p className="muted" style={{ fontSize: 13 }}>Only invoices and payment updates appear here. There is no typing.</p>
      {error && <p className="error" role="alert">{error}</p>}

      {invoices === null ? <p className="muted">Loading…</p> : invoices.length === 0 ? (
        <div className="card">
          <p className="muted">{isContractor
            ? (drivers.length ? `${driverName} hasn't sent an invoice yet.` : 'Add a driver first. Their invoices show up here.')
            : 'No invoices sent yet.'}</p>
          {!isContractor && <Link to="/driver/invoice" className="btn quick" style={{ alignSelf: 'flex-start' }}>Make an invoice</Link>}
        </div>
      ) : (
        <div className="timeline">
          {invoices.map(i => (
            <div key={i.invoice_id} style={{ display: 'contents' }}>
              <div className="card pay-invoice">
                <div className="row">
                  <b>Invoice {i.invoice_number}</b>
                  <span className={`chip ${STATUS[i.status][1]}`}>{STATUS[i.status][0]}</span>
                </div>
                <p className="muted">Week {niceDate(i.week_start)} – {niceDate(addDays(i.week_start, 6))} · {hoursText(i.total_minutes)} · <b>{money(i.total)}</b></p>
                <div className="btn-row">
                  <Link to={`/invoices/${i.invoice_id}`} className="ghost quick">View invoice</Link>
                  <a href={`/api/invoices/${i.invoice_id}/pdf`} className="ghost quick">Download PDF</a>
                </div>
              </div>
              {(i.events ?? []).filter(e => e.kind !== 'sent').map(e => (
                <div key={e.eventId} className={`pay-event ${e.kind === 'paid' ? 'ok' : 'warn'}`}>
                  <b>{eventText(e)}</b>
                  <span className="muted" style={{ fontSize: 12 }}>{who(e)} · {niceDate(dayOf(e.at))}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      {isContractor && open && (
        <div className="card" style={{ gap: 10, maxWidth: 640 }}>
          <h2>Update {driverName.split(' ')[0]} on {open.invoice_number}</h2>
          <div className="btn-row">
            <button className="btn" disabled={busy} onClick={() => update('paid')}>Payment done</button>
            <button className="ghost" disabled={busy || !expected} onClick={() => update('delayed')}>Payment delayed</button>
          </div>
          <label style={{ maxWidth: 260 }}>If delayed, expected date
            <input type="date" min={todayISO()} value={expected} onChange={e => setExpected(e.target.value)} />
          </label>
        </div>
      )}
    </>
  );
}
