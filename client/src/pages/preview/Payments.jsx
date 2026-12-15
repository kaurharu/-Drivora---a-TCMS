import { useState } from 'react';
import { useAuth } from '../../auth/AuthContext.jsx';
import PreviewBanner from '../../components/PreviewBanner.jsx';
import { addDays, niceDate, todayISO } from '../../utils/dates.js';
import { money, SAMPLE_DRIVERS, SAMPLE_PAYMENTS } from './sample.js';

const INVOICE_CHIP = { Paid: 'ok', Sent: 'info', New: 'warn', Delayed: 'warn' };

// One private thread per driver: invoices and payment updates only, no typing.
// Drivers just read it. Contractors can mark an invoice paid or delayed.
export default function Payments() {
  const { user } = useAuth();
  const isContractor = user?.role === 'contractor';
  const [driver, setDriver] = useState(SAMPLE_DRIVERS[0]);
  const [items, setItems] = useState(SAMPLE_PAYMENTS);
  const [expected, setExpected] = useState(addDays(todayISO(), 7));

  const open = [...items].reverse().find(i => i.kind === 'invoice' && i.status !== 'Paid');

  function update(status) {
    if (!open) return;
    setItems(list => [
      ...list.map(i => i.id === open.id ? { ...i, status } : i),
      { id: Date.now(), kind: 'event', who: 'contractor', at: todayISO(), tone: status === 'Paid' ? 'ok' : 'warn',
        text: status === 'Paid' ? 'Payment done' : `Payment delayed: expected by ${niceDate(expected)}` },
    ]);
  }

  const other = isContractor ? driver : 'Swift Haulage';

  return (
    <>
      <div className="row">
        <div>
          <p className="muted">Private · you and {other}</p>
          <h1>Payments</h1>
        </div>
        {isContractor && (
          <label style={{ maxWidth: 220 }}>Driver
            <select value={driver} onChange={e => setDriver(e.target.value)}>
              {SAMPLE_DRIVERS.map(d => <option key={d}>{d}</option>)}
            </select>
          </label>
        )}
      </div>
      <PreviewBanner version={2} />
      <p className="muted" style={{ textAlign: 'center', fontSize: 13 }}>Only invoices and payment updates appear here. There is no typing.</p>

      <div className="timeline">
        {items.map(i => i.kind === 'invoice' ? (
          <div key={i.id} className="card pay-invoice">
            <div className="row">
              <b>Invoice {i.number}</b>
              <span className={`chip ${INVOICE_CHIP[i.status]}`}>{i.status}</span>
            </div>
            <p className="muted">Week {niceDate(i.week)} – {niceDate(addDays(i.week, 6))} · {i.hours} · <b>{money(i.amount)}</b></p>
            <button className="ghost" style={{ alignSelf: 'flex-start' }} disabled title="Comes when this page is working">View invoice (PDF)</button>
          </div>
        ) : (
          <div key={i.id} className={`pay-event ${i.tone}`}>
            <b>{i.text}</b>
            <span className="muted" style={{ fontSize: 12 }}>
              {i.who === 'system' ? 'Drivora' : i.who === 'contractor' ? (isContractor ? 'You' : 'Swift Haulage') : other} · {niceDate(i.at)}
            </span>
          </div>
        ))}
      </div>

      {isContractor && open && (
        <div className="card" style={{ gap: 10, maxWidth: 640 }}>
          <h2>Update {driver.split(' ')[0]} on {open.number}</h2>
          <div className="btn-row">
            <button className="btn" onClick={() => update('Paid')}>Payment done</button>
            <button className="ghost" onClick={() => update('Delayed')}>Payment delayed</button>
          </div>
          <label style={{ maxWidth: 260 }}>If delayed, expected date<input type="date" value={expected} onChange={e => setExpected(e.target.value)} /></label>
        </div>
      )}
    </>
  );
}
