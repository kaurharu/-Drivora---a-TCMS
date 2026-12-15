import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../auth/AuthContext.jsx';
import PreviewBanner from '../../components/PreviewBanner.jsx';
import { niceDate, todayISO } from '../../utils/dates.js';
import { SAMPLE_NOTICES } from './sample.js';

export default function NoticeBoard() {
  const { user } = useAuth();
  const isContractor = user?.role === 'contractor';
  const [notices, setNotices] = useState(SAMPLE_NOTICES);
  const [form, setForm] = useState({ title: '', body: '' });
  const [photo, setPhoto] = useState(null);       // a preview link for the chosen picture
  const fileRef = useRef(null);

  // Free the picture preview when it's replaced or the page closes
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo); }, [photo]);

  function post(e) {
    e.preventDefault();
    if (!form.title.trim() || !form.body.trim()) return;
    setNotices(list => [{ id: Date.now(), ...form, photo, who: user?.name ?? 'You', role: user?.role, at: todayISO(), pinned: false, comments: 0 }, ...list]);
    setForm({ title: '', body: '' });
    setPhoto(null);
    if (fileRef.current) fileRef.current.value = '';
  }

  const togglePin = (id) => setNotices(list => list.map(n => n.id === id ? { ...n, pinned: !n.pinned } : n));
  const sorted = [...notices].sort((a, b) => (b.pinned - a.pinned) || b.at.localeCompare(a.at));

  return (
    <>
      <h1>Notice board</h1>
      <PreviewBanner version={4} />

      <form className="card" onSubmit={post} style={{ gap: 10, maxWidth: 720 }}>
        <h2>New notice</h2>
        <label>Title<input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} maxLength={100} placeholder="e.g. Gate 3 closed" /></label>
        <label>Message<textarea rows={3} value={form.body} onChange={e => setForm(f => ({ ...f, body: e.target.value }))} maxLength={1000} placeholder="What should everyone know?" /></label>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; if (f) setPhoto(URL.createObjectURL(f)); }} />
        {photo && <img src={photo} alt="Chosen" className="notice-photo" />}
        <div className="btn-row">
          <button type="button" className="ghost" onClick={() => fileRef.current?.click()}>{photo ? 'Change photo' : 'Add photo'}</button>
          <button className="btn" disabled={!form.title.trim() || !form.body.trim()}>Post</button>
        </div>
      </form>

      {sorted.map(n => (
        <article key={n.id} className={`card notice ${n.pinned ? 'pinned' : ''}`} style={{ gap: 6, maxWidth: 720 }}>
          <div className="row">
            <b>{n.title}</b>
            <span className="btn-row">
              {n.pinned && <span className="chip info">Pinned</span>}
              {isContractor && <button className="ghost" style={{ minHeight: 32, fontSize: 13 }} onClick={() => togglePin(n.id)}>{n.pinned ? 'Unpin' : 'Pin'}</button>}
            </span>
          </div>
          {n.photo && <img src={n.photo} alt="" className="notice-photo" />}
          <p style={{ fontSize: 14 }}>{n.body}</p>
          <p className="muted" style={{ fontSize: 12 }}>{n.who} ({n.role}) · {niceDate(n.at)}{n.comments ? ` · ${n.comments} comment${n.comments === 1 ? '' : 's'}` : ''}</p>
        </article>
      ))}
      {!isContractor && <p className="muted" style={{ fontSize: 13 }}>Only your contractor can pin a notice to the top.</p>}
    </>
  );
}
