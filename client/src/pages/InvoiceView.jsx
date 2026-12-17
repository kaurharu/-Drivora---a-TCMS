import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { fromISO, hoursText, niceDate, addDays } from '../utils/dates.js';

const money = (n) => Number(n).toLocaleString('en-AU', { style: 'currency', currency: 'AUD' });
const abnText = (abn) => abn ? abn.replace(/(\d{2})(\d{3})(\d{3})(\d{3})/, '$1 $2 $3 $4') : '';
const acnText = (acn) => acn ? acn.replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3') : '';
const longDate = (iso) => fromISO(iso).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' });

// A sent invoice, exactly as it was sent (from the saved copy, not today's hours).
export default function InvoiceView() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [inv, setInv] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => { api(`/invoices/${id}`).then(setInv).catch(err => setError(err.message)); }, [id]);

  if (!inv) return error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>;

  const from = inv.from_details ?? {};
  const to = inv.to_details ?? {};
  const gstRate = Number(inv.gst_rate);
  const included = inv.rate_includes_gst && gstRate > 0;

  function printInvoice() {
    const before = document.title;
    document.title = inv.invoice_number;     // becomes the PDF's file name
    window.print();
    document.title = before;
  }

  return (
    <div className="invoice-page">
      <div className="no-print btn-row">
        <button className="ghost" onClick={() => navigate(-1)}>← Back</button>
        <a className="btn quick" href={`/api/invoices/${inv.invoice_id}/pdf`}>Download PDF</a>
        <button className="ghost" onClick={printInvoice}>Print</button>
      </div>

      <article className="invoice card">
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <div>
            <h1 style={{ fontSize: 26 }}>{gstRate > 0 ? 'Tax Invoice' : 'Invoice'}</h1>
            <p className="muted">Issued {longDate(inv.sent_at.slice(0, 10))}</p>
            <p className="muted">Work week {niceDate(inv.week_start)} – {niceDate(addDays(inv.week_start, 6))}</p>
          </div>
          <div style={{ textAlign: 'right' }}>
            <p style={{ fontWeight: 700 }}>{from.name}</p>
            {from.abn && <p className="muted">ABN {abnText(from.abn)}</p>}
            {from.acn && <p className="muted">ACN {acnText(from.acn)}</p>}
            {from.extra && <p className="muted">{from.extra}</p>}
            {from.phone && <p className="muted">{from.phone}</p>}
            {from.email && <p className="muted">{from.email}</p>}
          </div>
        </div>

        <div className="invoice-to">
          <p className="muted" style={{ fontWeight: 700, textTransform: 'uppercase', fontSize: 11 }}>Bill to</p>
          <p style={{ fontWeight: 700 }}>{to.name}</p>
          <p className="muted">ABN {abnText(to.abn)}{to.acn ? ` · ACN ${acnText(to.acn)}` : ''}</p>
          {to.address && <p className="muted">{to.address}</p>}
        </div>

        <table className="invoice-table">
          <thead>
            <tr><th>Date</th><th>Times</th><th className="num">Hours</th><th className="num">Rate{included ? ' (incl. GST)' : ''}</th><th className="num">Amount{included ? ' (incl. GST)' : ''}</th></tr>
          </thead>
          <tbody>
            {(inv.lines ?? []).map(l => (
              <tr key={l.work_date + l.start_time}>
                <td>{niceDate(l.work_date)}</td>
                <td>{l.start_time} – {l.end_time}</td>
                <td className="num">{(l.minutes / 60).toFixed(2)}</td>
                <td className="num">{money(inv.hourly_rate)}</td>
                <td className="num">{money(l.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr><td colSpan={4}>{gstRate > 0 ? 'Amount before GST' : 'Subtotal'} ({hoursText(inv.total_minutes)})</td><td className="num">{money(inv.subtotal)}</td></tr>
            {gstRate > 0 && <tr><td colSpan={4}>GST ({gstRate}%){included ? ', included in the rate' : ''}</td><td className="num">{money(inv.gst_amount)}</td></tr>}
            <tr className="grand"><td colSpan={4}>Total {gstRate > 0 ? '(incl. GST)' : ''}</td><td className="num">{money(inv.total)}</td></tr>
          </tfoot>
        </table>

        <p className="muted" style={{ fontSize: 11 }}>Created with Drivora</p>
      </article>
    </div>
  );
}
