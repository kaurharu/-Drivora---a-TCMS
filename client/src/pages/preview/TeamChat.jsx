import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../auth/AuthContext.jsx';
import PreviewBanner from '../../components/PreviewBanner.jsx';
import { SAMPLE_CHAT } from './sample.js';

const now = () => new Date().toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit', hour12: false });

export default function TeamChat() {
  const { user } = useAuth();
  const me = user?.name ?? 'You';
  const [messages, setMessages] = useState(SAMPLE_CHAT);
  const [text, setText] = useState('');
  const endRef = useRef(null);
  const fileRef = useRef(null);

  // Keep the newest message in view
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [messages]);

  function send(e) {
    e.preventDefault();
    if (!text.trim()) return;
    setMessages(list => [...list, { id: Date.now(), who: me, time: now(), text: text.trim() }]);
    setText('');
  }

  function sendPhoto(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    setMessages(list => [...list, { id: Date.now(), who: me, time: now(), photo: URL.createObjectURL(f) }]);
    e.target.value = '';
  }

  const people = new Set([...messages.map(m => m.who), me]).size;

  return (
    <div className="chat-page">
      <div>
        <h1>Team chat</h1>
        <p className="muted">Swift Haulage · {people} members</p>
      </div>
      <PreviewBanner version={4} />

      <div className="chat-list" aria-live="polite">
        {messages.map(m => {
          const mine = m.who === me;
          return (
            <div key={m.id} className={`bubble-wrap ${mine ? 'mine' : ''}`}>
              <span className="muted" style={{ fontSize: 12 }}>{mine ? 'You' : m.who} · {m.time}</span>
              {m.photo ? <img src={m.photo} alt="" className="bubble-photo" /> : <p className="bubble">{m.text}</p>}
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      <form className="chat-input" onSubmit={send}>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={sendPhoto} />
        <button type="button" className="ghost" aria-label="Send a photo" title="Send a photo" onClick={() => fileRef.current?.click()}>+</button>
        <input aria-label="Message" value={text} onChange={e => setText(e.target.value)} placeholder="Message the team" maxLength={1000} />
        <button className="btn" disabled={!text.trim()}>Send</button>
      </form>
    </div>
  );
}
