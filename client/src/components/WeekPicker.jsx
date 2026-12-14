import { addDays, niceDate } from '../utils/dates.js';

// "‹  14 – 20 Dec  ›" buttons to move a week back or forward
export default function WeekPicker({ monday, onChange }) {
  return (
    <div className="row card" style={{ flexDirection: 'row', padding: 6 }}>
      <button className="ghost" aria-label="Previous week" onClick={() => onChange(addDays(monday, -7))}>‹</button>
      <b>{niceDate(monday)} – {niceDate(addDays(monday, 6))}</b>
      <button className="ghost" aria-label="Next week" onClick={() => onChange(addDays(monday, 7))}>›</button>
    </div>
  );
}
