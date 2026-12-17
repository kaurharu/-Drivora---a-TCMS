import FileViewer from '../components/FileViewer.jsx';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { api } from '../api.js';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { useAuth } from '../auth/AuthContext.jsx';
import { uploadFile } from '../utils/upload.js';

const CHECK_EVERY_MS = 5000; // ask the server for new messages every 5 seconds

function stamp(ts) {
  const d = new Date(ts);
  const time = d.toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit', hour12: false });
  return d.toDateString() === new Date().toDateString() ? time : `${d.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' })} · ${time}`;
}

export default function TeamChat() {
  const { user } = useAuth();
  const { refreshCounts } = useOutletContext() ?? {};
  const [view, setView] = useState(null); // the photo open in the viewer
  const [messages, setMessages] = useState(null);
  const [team, setTeam] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ask, setAsk] = useState(null);
  const endRef = useRef(null);
  const fileRef = useRef(null);
  const lastId = useRef(0);

  // First load: the latest 100 messages
  useEffect(() => {
    api('/chat/members').then(setTeam).catch(() => {});
    api('/chat').then(list => {
      setMessages(list);
      lastId.current = list.at(-1)?.message_id ?? 0;
      refreshCounts?.();
    }).catch(err => setError(err.message));
  }, [refreshCounts]);

  // Then only ask for newer ones (skipped while the app is in the background)
  const checkNew = useCallback(async () => {
    if (document.hidden) return;
    try {
      const fresh = await api(`/chat?after=${lastId.current}`);
      if (fresh.length) {
        lastId.current = fresh.at(-1).message_id;
        setMessages(list => [...(list ?? []), ...fresh]);
      }
    } catch { /* try again next time */ }
  }, []);

  useEffect(() => {
    const timer = setInterval(checkNew, CHECK_EVERY_MS);
    return () => clearInterval(timer);
  }, [checkNew]);

  // Keep the newest message in view
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [messages?.length]);

  async function send(e) {
    e.preventDefault();
    if (!text.trim()) return;
    setError(''); setBusy(true);
    try {
      await api('/chat', { method: 'POST', body: { body: text } });
      setText('');
      await checkNew();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function sendPhoto(e) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setError(''); setBusy(true);
    try { await uploadFile('/chat/photo', f); await checkNew(); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function remove(id) {
    try {
      await api(`/chat/${id}`, { method: 'DELETE' });
      setMessages(list => list.filter(m => m.message_id !== id));
    } catch (err) { setError(err.message); }
  }

  const canDelete = (m) => m.mine || user?.role === 'contractor';

  return (
    <div className="chat-page">
      {view && <FileViewer {...view} onClose={() => setView(null)} />}
      <div>
        <h1>Team chat</h1>
        {team && <p className="muted">{team.trading_name || team.company_name} · {team.members} member{team.members === 1 ? '' : 's'}</p>}
      </div>

      <div className="chat-list" aria-live="polite">
        {messages === null ? <p className="muted">Loading…</p> : messages.length === 0 ? (
          <p className="muted" style={{ textAlign: 'center' }}>No messages yet. Say hello 👋</p>
        ) : messages.map(m => (
          <div key={m.message_id} className={`bubble-wrap ${m.mine ? 'mine' : ''}`}>
            <span className="muted" style={{ fontSize: 12 }}>
              {m.mine ? 'You' : m.author_name} · {stamp(m.created_at)}
              {canDelete(m) && (
                <button type="button" className="link-btn" title="Delete message" aria-label="Delete message"
                  onClick={() => setAsk({ title: 'Delete this message?', message: m.body ?? 'Photo', confirmLabel: 'Yes, delete', onConfirm: () => remove(m.message_id) })}> · Delete</button>
              )}
            </span>
            {m.has_photo
              ? <button type="button" className="bubble-photo-btn" onClick={() => setView({ src: `/api/chat/${m.message_id}/photo`, title: `Photo from ${m.author_name}` })}><img src={`/api/chat/${m.message_id}/photo`} alt={`Photo from ${m.author_name}`} className="bubble-photo" loading="lazy" /></button>
              : <p className="bubble">{m.body}</p>}
          </div>
        ))}
        <div ref={endRef} />
      </div>

      {error && <p className="error" role="alert">{error}</p>}
      <form className="chat-input" onSubmit={send}>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={sendPhoto} />
        <button type="button" className="ghost" aria-label="Send a photo" title="Send a photo" disabled={busy} onClick={() => fileRef.current?.click()}>+</button>
        <input aria-label="Message" value={text} onChange={e => setText(e.target.value)} placeholder="Message the team" maxLength={1000} />
        <button className="btn" disabled={busy || !text.trim()}>Send</button>
      </form>
      <ConfirmDialog ask={ask} onClose={() => setAsk(null)} />
    </div>
  );
}
