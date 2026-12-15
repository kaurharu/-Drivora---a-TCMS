import { useCallback, useEffect, useRef, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { TrashIcon } from '../components/Icons.jsx';
import { uploadFile } from '../utils/upload.js';

const when = (ts) => new Date(ts).toLocaleString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
const ROLE = { contractor: 'contractor', driver: 'driver' };

// Comments under one notice (opened on tap)
function Comments({ notice, isContractor, onChange, setAsk }) {
  const [list, setList] = useState(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api(`/notices/${notice.notice_id}/comments`).then(setList).catch(err => setError(err.message));
  }, [notice.notice_id]);
  useEffect(() => { load(); }, [load]);

  async function add(e) {
    e.preventDefault();
    if (!text.trim()) return;
    try {
      await api(`/notices/${notice.notice_id}/comments`, { method: 'POST', body: { body: text } });
      setText(''); load(); onChange();
    } catch (err) { setError(err.message); }
  }

  async function remove(id) {
    try { await api(`/notices/comments/${id}`, { method: 'DELETE' }); load(); onChange(); }
    catch (err) { setError(err.message); }
  }

  return (
    <div className="notice-comments">
      {list === null ? <p className="muted">Loading…</p> : list.map(c => (
        <div key={c.comment_id} className="kv">
          <span><b style={{ fontSize: 13 }}>{c.mine ? 'You' : c.author_name}</b> <span className="muted" style={{ fontSize: 12 }}>· {when(c.created_at)}</span><br />{c.body}</span>
          {(c.mine || isContractor) && (
            <button className="icon-btn-sm red" title="Delete comment" aria-label="Delete comment"
              onClick={() => setAsk({ title: 'Delete this comment?', message: c.body, confirmLabel: 'Yes, delete', onConfirm: () => remove(c.comment_id) })}>
              <TrashIcon />
            </button>
          )}
        </div>
      ))}
      <form className="chat-input" onSubmit={add}>
        <input aria-label="Write a comment" value={text} onChange={e => setText(e.target.value)} maxLength={500} placeholder="Write a comment" />
        <button className="btn" disabled={!text.trim()}>Reply</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}

export default function NoticeBoard() {
  const { user } = useAuth();
  const { refreshCounts } = useOutletContext() ?? {};
  const isContractor = user?.role === 'contractor';
  const [notices, setNotices] = useState(null);
  const [form, setForm] = useState({ title: '', body: '' });
  const [photo, setPhoto] = useState(null);       // the chosen file
  const [preview, setPreview] = useState(null);   // a link to show it before posting
  const [openId, setOpenId] = useState(null);     // which notice has its comments open
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ask, setAsk] = useState(null);
  const fileRef = useRef(null);

  const load = useCallback(() => {
    api('/notices').then(list => { setNotices(list); refreshCounts?.(); }).catch(err => setError(err.message));
  }, [refreshCounts]);
  useEffect(() => { load(); }, [load]);

  // Free the picture preview when it's replaced or the page closes
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  function choose(e) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setPhoto(f);
    setPreview(URL.createObjectURL(f));
  }

  async function post(e) {
    e.preventDefault();
    if (!form.title.trim() || !form.body.trim()) return;
    setError(''); setBusy(true);
    try {
      const { noticeId } = await api('/notices', { method: 'POST', body: form });
      if (photo) {
        try { await uploadFile(`/notices/${noticeId}/photo`, photo, 'PUT'); }
        catch (err) { setError(`Posted, but the photo didn't upload: ${err.message}`); }
      }
      setForm({ title: '', body: '' }); setPhoto(null); setPreview(null);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function togglePin(n) {
    try { await api(`/notices/${n.notice_id}/pin`, { method: 'PATCH', body: { pinned: !n.pinned } }); load(); }
    catch (err) { setError(err.message); }
  }

  async function remove(id) {
    try { await api(`/notices/${id}`, { method: 'DELETE' }); load(); }
    catch (err) { setError(err.message); }
  }

  return (
    <>
      <h1>Notice board</h1>

      <form className="card" onSubmit={post} style={{ gap: 10, maxWidth: 720 }}>
        <h2>New notice</h2>
        <label>Title<input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} maxLength={100} placeholder="e.g. Gate 3 closed" /></label>
        <label>Message<textarea rows={3} value={form.body} onChange={e => setForm(f => ({ ...f, body: e.target.value }))} maxLength={1000} placeholder="What should everyone know?" /></label>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={choose} />
        {preview && <img src={preview} alt="Chosen" className="notice-photo" />}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="btn-row">
          <button type="button" className="ghost" onClick={() => fileRef.current?.click()}>{photo ? 'Change photo' : 'Add photo'}</button>
          {photo && <button type="button" className="ghost" onClick={() => { setPhoto(null); setPreview(null); }}>Remove photo</button>}
          <button className="btn" disabled={busy || !form.title.trim() || !form.body.trim()}>{busy ? 'Posting…' : 'Post'}</button>
        </div>
      </form>

      {notices === null ? <p className="muted">Loading…</p> : notices.length === 0 ? (
        <p className="muted">No notices yet. Post the first one.</p>
      ) : notices.map(n => (
        <article key={n.notice_id} className={`card notice ${n.pinned ? 'pinned' : ''}`} style={{ gap: 6, maxWidth: 720 }}>
          <div className="row">
            <b>{n.title}</b>
            <span className="btn-row">
              {n.pinned && <span className="chip info">Pinned</span>}
              {isContractor && <button className="ghost" style={{ minHeight: 32, fontSize: 13 }} onClick={() => togglePin(n)}>{n.pinned ? 'Unpin' : 'Pin'}</button>}
              {(n.mine || isContractor) && (
                <button className="icon-btn-sm red" title="Delete notice" aria-label="Delete notice"
                  onClick={() => setAsk({ title: 'Delete this notice?', message: `"${n.title}" and its comments are removed for everyone.`, confirmLabel: 'Yes, delete', onConfirm: () => remove(n.notice_id) })}>
                  <TrashIcon />
                </button>
              )}
            </span>
          </div>
          {n.has_photo && <img src={`/api/notices/${n.notice_id}/photo`} alt="" className="notice-photo" loading="lazy" />}
          <p style={{ fontSize: 14, whiteSpace: 'pre-wrap' }}>{n.body}</p>
          <p className="muted" style={{ fontSize: 12 }}>{n.mine ? 'You' : n.author_name} ({ROLE[n.author_role] ?? n.author_role}) · {when(n.created_at)}</p>
          <button className="ghost" style={{ alignSelf: 'flex-start', minHeight: 32, fontSize: 13 }}
            onClick={() => setOpenId(id => id === n.notice_id ? null : n.notice_id)}>
            {openId === n.notice_id ? 'Hide comments' : n.comment_count ? `${n.comment_count} comment${n.comment_count === 1 ? '' : 's'}` : 'Comment'}
          </button>
          {openId === n.notice_id && <Comments notice={n} isContractor={isContractor} onChange={load} setAsk={setAsk} />}
        </article>
      ))}
      {!isContractor && <p className="muted" style={{ fontSize: 13 }}>Only your contractor can pin a notice to the top.</p>}
      <ConfirmDialog ask={ask} onClose={() => setAsk(null)} />
    </>
  );
}
