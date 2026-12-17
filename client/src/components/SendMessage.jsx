import { useState } from 'react';

// Shows a ready-made message with buttons to send it from the person's own apps.
// Share = the phone's share menu (Messages, WhatsApp, Mail...). Email and Text open a
// new email or SMS with everything filled in; you just press Send there.
export default function SendMessage({ message, email, phone, subject = 'Your Drivora login' }) {
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator !== 'undefined' && Boolean(navigator.share);
  const smsNumber = (phone || '').replace(/[^\d+]/g, '');
  // iPhones want "sms:number&body=", other phones "sms:number?body="
  const isApple = /iPhone|iPad|Macintosh/.test(navigator.userAgent);
  const smsLink = `sms:${smsNumber}${isApple ? '&' : '?'}body=${encodeURIComponent(message)}`;

  async function share() {
    try { await navigator.share({ title: subject, text: message }); } catch { /* closed without sending */ }
  }

  async function copy() {
    await navigator.clipboard?.writeText(message);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="send-message">
      <pre className="message-box">{message}</pre>
      <div className="send-buttons">
        {canShare && <button type="button" className="btn" onClick={share}>Share</button>}
        {email && (
          <a className="ghost quick" href={`mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`}>Email</a>
        )}
        {smsNumber && <a className="ghost quick" href={smsLink}>Text message</a>}
        <button type="button" className="ghost" onClick={copy}>{copied ? 'Copied ✓' : 'Copy'}</button>
      </div>
      <p className="muted" style={{ fontSize: 13 }}>Your email or messages app opens with the message ready. Press Send there.</p>
    </div>
  );
}
