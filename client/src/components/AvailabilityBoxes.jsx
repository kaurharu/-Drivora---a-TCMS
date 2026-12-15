import { niceDate, weekDays } from '../utils/dates.js';

const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

// Seven little boxes, Monday to Sunday: green = available, grey crossed = off, white = not set yet.
// "byDate" looks like { "2026-12-21": "available", "2026-12-22": "unavailable" }
export default function AvailabilityBoxes({ monday, byDate = {} }) {
  return (
    <div className="avail-boxes">
      {weekDays(monday).map((date, i) => {
        const status = byDate[date];
        const word = status === 'available' ? 'available' : status === 'unavailable' ? 'off' : 'not set';
        return (
          <span key={date} className={`avail-box ${status === 'available' ? 'yes' : status === 'unavailable' ? 'no' : ''}`}
            title={`${niceDate(date)}: ${word}`} aria-label={`${niceDate(date)}: ${word}`}>
            {LETTERS[i]}
          </span>
        );
      })}
    </div>
  );
}
