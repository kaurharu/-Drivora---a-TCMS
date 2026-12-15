// Sample data for the preview pages. Dates are worked out from today, so they always look recent.
import { addDays, mondayOf, todayISO } from '../../utils/dates.js';

const today = todayISO();
const monday = mondayOf(today);
const lastMonday = addDays(monday, -7);
const twoWeeksAgo = addDays(monday, -14);

export const SAMPLE_TRUCKS = [
  { id: 1, rego: '123ABC', name: 'Isuzu FRR' },
  { id: 2, rego: '456XYZ', name: 'Volvo FH' },
];

export const SAMPLE_DRIVERS = ['Sam Lee', 'Alex Brown', 'Mia Nguyen'];

export const SAMPLE_LEAVE = [
  { id: 1, type: 'Annual', from: addDays(monday, 15), to: addDays(monday, 17), reason: 'Family visit', status: 'Approved', sent: addDays(today, -6) },
  { id: 2, type: 'Personal', from: addDays(monday, 21), to: addDays(monday, 21), reason: 'Appointment', status: 'Pending', sent: addDays(today, -1) },
];

export const SAMPLE_RUN_SHEETS = [
  { id: 1, date: lastMonday, file: 'runsheet-mon.jpg' },
  { id: 2, date: addDays(lastMonday, 2), file: 'runsheet-wed.pdf' },
  { id: 3, date: addDays(lastMonday, 3), file: 'runsheet-thu.jpg' },
];
export const SAMPLE_OLD_WEEK = { monday: twoWeeksAgo, files: 5 };

export const SAMPLE_FUEL = [
  { id: 1, date: addDays(today, -4), truck: '123ABC', who: 'Sam Lee', amount: 182.4, litres: 96, receipt: true },
  { id: 2, date: addDays(today, -7), truck: '123ABC', who: 'Raj Patel', amount: 205.1, litres: 108, receipt: true },
  { id: 3, date: addDays(today, -9), truck: '456XYZ', who: 'Alex Brown', amount: 412.75, litres: 214, receipt: false },
];

// Payments: invoices, plus updates from the contractor. There is no typing in this thread.
export const SAMPLE_PAYMENTS = [
  { id: 1, kind: 'invoice', number: 'INV-0006', week: twoWeeksAgo, hours: '41h 20m', amount: 1785.6, status: 'Paid' },
  { id: 2, kind: 'event', who: 'contractor', text: 'Payment done', at: addDays(twoWeeksAgo, 10), tone: 'ok' },
  { id: 3, kind: 'invoice', number: 'INV-0007', week: lastMonday, hours: '38h 05m', amount: 1645.2, status: 'Sent' },
  { id: 4, kind: 'event', who: 'system', text: 'Invoice INV-0007 sent', at: addDays(lastMonday, 7), tone: 'info' },
];

export const SAMPLE_NOTICES = [
  { id: 1, title: 'Induction needed: Port of Brisbane', body: 'All drivers on Port shifts need the new site induction before the end of the month.', who: 'Raj Patel', role: 'contractor', at: addDays(today, -2), pinned: true, comments: 0 },
  { id: 2, title: 'Gate 3 closed at Brisbane DC', body: 'Use gate 1 this week. Roadworks on the side street.', who: 'Sam Lee', role: 'driver', at: addDays(today, -1), pinned: false, comments: 2 },
  { id: 3, title: 'Christmas hours', body: 'No shifts on 25 and 26 December. Shifts restart on the 27th.', who: 'Raj Patel', role: 'contractor', at: addDays(today, -5), pinned: false, comments: 1 },
];

export const SAMPLE_CHAT = [
  { id: 1, who: 'Raj Patel', time: '07:10', text: 'Morning all. Port is busy today, allow extra time at the gate.' },
  { id: 2, who: 'Alex Brown', time: '07:14', text: 'Thanks. Anyone know if the wash bay is open?' },
  { id: 3, who: 'Sam Lee', time: '07:20', text: 'Open until 4 pm, I used it yesterday.' },
];

export const money = (n) => n.toLocaleString('en-AU', { style: 'currency', currency: 'AUD' });
