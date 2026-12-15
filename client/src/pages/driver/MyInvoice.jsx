import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import WeekPicker from '../../components/WeekPicker.jsx';
import { addDays, fromISO, hoursText, mondayOf, niceDate, todayISO } from '../../utils/dates.js';

// The browser remembers your rate, GST and last invoice number on this device,
// so you don't have to type them every week. Change the number yourself for each new invoice. (Saved invoices come in Version 2.)
const saved = (key, fallback) => localStorage.getItem(`drivora.${key}`) ?? fallback;
const remember = (key, value) => localStorage.setItem(`drivora.${key}`, value);

const money = (n) => n.toLocaleString('en-AU', { style: 'currency', currency: 'AUD' });
const abnText = (abn) => abn ? abn.replace(/(\d{2})(\d{3})(\d{3})(\d{3})/, '$1 $2 $3 $4') : null;
const acnText = (acn) => acn ? acn.replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3') : null;
const longDate = (iso) => fromISO(iso).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' });

export default function MyInvoice() {
  // Default to last week: you invoice for work that's finished
  const [monday, setMonday] = useState(addDays(mondayOf(todayISO()), -7));
  const [profile, setProfile] = useState(null);
  const [entries, setEntries] = useState([]);
  const [rate, setRate] = useState(saved('rate', ''));
  const [gst, setGst] = useState(saved('gst', '10'));
  const [rateHasGst, setRateHasGst] = useState(saved('rateHasGst', 'no') === 'yes'); // is GST already inside the rate?
  const [number, setNumber] = useState(saved('invoiceNumber', 'INV-0001'));
  const [template, setTemplate] = useState('standard');
  const [error, setError] = useState('');
  const [sent, setSent] = useState([]);       // invoices already sent inside Drivora
  const [ask, setAsk] = useState(null);
  const [sending, setSending] = useState(false);

  useEffect(() => { api('/me/driver-profile').then(setProfile).catch(err => setError(err.message)); }, []);
  useEffect(() => { api('/invoices/mine').then(setSent).catch(() => {}); }, []);

  useEffect(() => {
    api(`/time-entries?from=${monday}&to=${addDays(monday, 6)}`)
      .then(r => setEntries(r.entries.filter(e => e.minutes != null))) // only finished days
      .catch(err => setError(err.message));
  }, [monday]);

  useEffect(() => remember('rate', rate), [rate]);
  useEffect(() => remember('gst', gst), [gst]);
  useEffect(() => remember('invoiceNumber', number), [number]);
  useEffect(() => remember('rateHasGst', rateHasGst ? 'yes' : 'no'), [rateHasGst]);

  if (!profile) return error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>;

  // ---- The sums ----
  const hourly = Number(rate) || 0;
  const gstRate = Math.min(Math.max(Number(gst) || 0, 0), 100);
  const lines = entries.map(e => ({ ...e, amount: Math.round((e.minutes / 60) * hourly * 100) / 100 }));
  const totalMinutes = lines.reduce((s, l) => s + l.minutes, 0);
  const lineTotal = lines.reduce((s, l) => s + l.amount, 0);
  // Two ways to charge GST:
  //  - Rate EXCLUDES GST: $50/h -> add 10% on top.        Total = lines + GST
  //  - Rate INCLUDES GST: $55/h -> GST is already inside.  GST = total x 10/110
  const included = rateHasGst && gstRate > 0;
  const gstAmount = included
    ? Math.round(lineTotal * gstRate / (100 + gstRate) * 100) / 100
    : Math.round(lineTotal * gstRate) / 100;
  const total = included ? lineTotal : lineTotal + gstAmount;
  const subtotal = total - gstAmount;  // the amount before GST

  // ---- Who it's from: the driver, or their own company if they ticked that box ----
  const useCompany = profile.use_company_on_invoice && profile.own_company_name;
  const from = useCompany
    ? { name: profile.own_company_name, abn: profile.own_company_abn, acn: profile.own_company_acn, extra: `Driver: ${profile.full_name}` }
    : { name: profile.full_name, abn: profile.abn, acn: null, extra: profile.home_address };

  const missing = [];
  if (!from.abn) missing.push('your ABN (tap your name in the menu to open your profile)');
  if (!hourly) missing.push('your hourly rate');

  // The invoice number isn't printed on the page: it becomes the PDF's file name,
  // e.g. "INV-0007 Mia Nguyen 7-13 Dec.pdf". The browser uses the page title for that.
  // Has this week already been sent? Then show that instead of the Send button.
  const sentThisWeek = sent.find(i => i.week_start === monday);

  async function sendInvoice() {
    setError(''); setSending(true);
    try {
      const created = await api('/invoices', { method: 'POST', body: {
        invoiceNumber: number, weekStart: monday, hourlyRate: hourly, gstRate, rateIncludesGst: rateHasGst,
      } });
      setSent(list => [...list, created]);
      // Suggest the next number for next time: INV-0007 -> INV-0008
      setNumber(n => n.replace(/(\d+)(?!.*\d)/, d => String(Number(d) + 1).padStart(d.length, '0')));
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  function printInvoice() {
    const oldTitle = document.title;
    const week = `${fromISO(monday).getDate()}-${fromISO(addDays(monday, 6)).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })}`;
    document.title = `${number} ${from.name} ${week}`;
    window.print();                       // waits here until the print window closes
    document.title = oldTitle;
  }

  return (
    <div className="invoice-page">
      <div className="no-print" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h1>Invoice</h1>
        <WeekPicker monday={monday} onChange={setMonday} />
        <div className="card" style={{ gap: 12 }}>
          <div className="two-col">
            <label>Invoice number (used as the PDF file name)<input value={number} onChange={e => setNumber(e.target.value)} placeholder="e.g. INV-0001" /></label>
            <label>Template
              <select value={template} onChange={e => setTemplate(e.target.value)}>
                <option value="standard">Standard (more templates later)</option>
              </select>
            </label>
            <label>Hourly rate ($)<input type="number" min="0" step="0.01" inputMode="decimal" value={rate} onChange={e => setRate(e.target.value)} placeholder="e.g. 45.00" /></label>
            <label>GST %<input type="number" min="0" max="100" value={gst} onChange={e => setGst(e.target.value)} placeholder="10" /></label>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <b style={{ fontSize: 14 }}>My hourly rate is</b>
            <div className="segmented" role="radiogroup" aria-label="Is GST included in your rate?">
              <button type="button" role="radio" aria-checked={!rateHasGst} className={!rateHasGst ? 'on' : ''} onClick={() => setRateHasGst(false)}>Excluding GST</button>
              <button type="button" role="radio" aria-checked={rateHasGst} className={rateHasGst ? 'on' : ''} onClick={() => setRateHasGst(true)}>Including GST</button>
            </div>
          </div>
          <p className="muted">{gstRate === 0
            ? 'GST is 0, so this is a plain invoice. Use 0 if you are not registered for GST.'
            : rateHasGst
              ? `GST is already inside your rate. The invoice shows how much of the total is GST.`
              : `${gstRate}% GST is added on top of your rate.`}</p>
        </div>
        {missing.length > 0 && <p className="chip warn" style={{ whiteSpace: 'normal', padding: 10, borderRadius: 10 }}>Before you send this, add {missing.join(' and ')}.</p>}
        {error && <p className="error" role="alert">{error}</p>}
      </div>

      {/* ---- The invoice itself (this is the part that prints) ---- */}
      <article className="invoice card">
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <div>
            <h1 style={{ fontSize: 26 }}>{gstRate > 0 ? 'Tax Invoice' : 'Invoice'}</h1>
            <p className="muted">Issued {longDate(todayISO())}</p>
            <p className="muted">Work week {niceDate(monday)} – {niceDate(addDays(monday, 6))}</p>
          </div>
          <div style={{ textAlign: 'right' }}>
            <p style={{ fontWeight: 700 }}>{from.name}</p>
            {from.abn && <p className="muted">ABN {abnText(from.abn)}</p>}
            {from.acn && <p className="muted">ACN {acnText(from.acn)}</p>}
            {from.extra && <p className="muted">{from.extra}</p>}
            {profile.phone && <p className="muted">{profile.phone}</p>}
            <p className="muted">{profile.email}</p>
          </div>
        </div>

        <div className="invoice-to">
          <p className="muted" style={{ fontWeight: 700, textTransform: 'uppercase', fontSize: 11 }}>Bill to</p>
          <p style={{ fontWeight: 700 }}>{profile.contractor_company}</p>
          <p className="muted">ABN {abnText(profile.contractor_abn)}{profile.contractor_acn ? ` · ACN ${acnText(profile.contractor_acn)}` : ''}</p>
          {profile.contractor_address && <p className="muted">{profile.contractor_address}</p>}
        </div>

        <table className="invoice-table">
          <thead>
            <tr><th>Date</th><th>Times</th><th className="num">Hours</th><th className="num">Rate{included ? ' (incl. GST)' : ''}</th><th className="num">Amount{included ? ' (incl. GST)' : ''}</th></tr>
          </thead>
          <tbody>
            {lines.length === 0 ? (
              <tr><td colSpan={5} className="muted">No finished days recorded this week.</td></tr>
            ) : lines.map(l => (
              <tr key={l.time_entry_id}>
                <td>{niceDate(l.work_date)}</td>
                <td>{l.start_time} – {l.end_time}</td>
                <td className="num">{(l.minutes / 60).toFixed(2)}</td>
                <td className="num">{money(hourly)}</td>
                <td className="num">{money(l.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr><td colSpan={4}>{gstRate > 0 ? 'Amount before GST' : 'Subtotal'} ({hoursText(totalMinutes)})</td><td className="num">{money(subtotal)}</td></tr>
            {gstRate > 0 && <tr><td colSpan={4}>GST ({gstRate}%){included ? ', included in the rate' : ''}</td><td className="num">{money(gstAmount)}</td></tr>}
            <tr className="grand"><td colSpan={4}>Total {gstRate > 0 ? '(incl. GST)' : ''}</td><td className="num">{money(total)}</td></tr>
          </tfoot>
        </table>

        <p className="muted" style={{ fontSize: 11 }}>Created with Drivora</p>
      </article>

      <div className="no-print btn-row">
        {sentThisWeek ? (
          <Link to="/driver/payments" className="btn quick">Sent ✓ as {sentThisWeek.invoice_number} · see Payments</Link>
        ) : (
          <button className="btn" disabled={lines.length === 0 || missing.length > 0 || sending}
            onClick={() => setAsk({
              title: `Send ${number} to ${profile.contractor_name}?`,
              message: `${hoursText(totalMinutes)} · ${money(total)}${gstRate > 0 ? ' incl. GST' : ''}. You can't change it after it's sent.`,
              confirmLabel: 'Yes, send it', onConfirm: sendInvoice,
            })}>
            {sending ? 'Sending…' : `Send to ${profile.contractor_name}`}
          </button>
        )}
        <button className="ghost" onClick={printInvoice} disabled={lines.length === 0}>Print or save as PDF</button>
      </div>
      <p className="muted no-print">Sending puts a copy in Payments for you and {profile.contractor_name}. Later changes to your hours don't change a sent invoice.</p>
      <ConfirmDialog ask={ask} onClose={() => setAsk(null)} />
    </div>
  );
}
