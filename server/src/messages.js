import { query } from './db.js';

// The link people open. Set APP_URL on Render if the website address ever changes.
export const APP_URL = process.env.APP_URL || 'https://drivora-a-tcms.vercel.app/';

const TIP = 'Tip: on your phone, add Drivora to your Home Screen to use it like an app.';
const firstName = (full) => (full || '').trim().split(/\s+/)[0] || 'there';

// The admin's own name and email, for the signature
async function adminSignature(adminUserId) {
  const { rows } = await query('SELECT full_name, email FROM users WHERE user_id = $1', [adminUserId]);
  return ['Regards,', 'Drivora Admin', rows[0]?.full_name, rows[0]?.email].filter(Boolean).join('\n');
}

// Admin -> contractor (new account, or a password reset)
export async function contractorLoginMessage({ adminUserId, contractorName, companyName, email, tempPassword, reset = false }) {
  return [
    `Hi ${firstName(contractorName)},`,
    '',
    reset ? 'Your Drivora password has been reset.' : `Your Drivora account for ${companyName} is ready.`,
    '',
    `Open Drivora: ${APP_URL}`,
    'Sign in as: Contractor',
    `Email: ${email}`,
    `Temporary password: ${tempPassword}`,
    '',
    "You'll choose your own password the first time you sign in.",
    TIP,
    '',
    await adminSignature(adminUserId),
  ].join('\n');
}

// Contractor -> new driver, signed with the contractor's name, email and company
export async function driverInviteMessage({ contractorId, driverName, email, startingPassword }) {
  const { rows } = await query(
    `SELECT u.full_name, u.email, c.company_name, COALESCE(c.trading_name, c.company_name) AS short_name
       FROM contractors c JOIN users u ON u.user_id = c.user_id WHERE c.contractor_id = $1`,
    [contractorId]);
  const c = rows[0] ?? {};
  return [
    `Hi ${firstName(driverName)},`,
    '',
    `${c.short_name} has added you to Drivora, where you'll see your shifts and record your hours.`,
    '',
    `Open Drivora: ${APP_URL}`,
    'Sign in as: Driver',
    `Email: ${email}`,
    `Starting password: ${startingPassword}`,
    '',
    "You'll choose your own password the first time you sign in.",
    TIP,
    '',
    'Regards,',
    c.full_name,
    c.email,
    c.company_name,
  ].join('\n');
}
