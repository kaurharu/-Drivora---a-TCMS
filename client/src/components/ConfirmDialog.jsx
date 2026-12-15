import { useEffect, useRef } from 'react';

// A small "Are you sure?" popup. Show it by giving it a question; hide it by setting that to null.
//   <ConfirmDialog ask={{ title, message, confirmLabel, onConfirm }} onClose={() => setAsk(null)} />
export default function ConfirmDialog({ ask, onClose }) {
  const cancelRef = useRef(null);

  useEffect(() => {
    if (!ask) return;
    cancelRef.current?.focus();                               // the safe choice is selected first
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ask, onClose]);

  if (!ask) return null;

  async function confirm() {
    await ask.onConfirm();
    onClose();
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal card" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title"
        onClick={e => e.stopPropagation()}>
        <h2 id="confirm-title">{ask.title}</h2>
        {ask.message && <p className="muted">{ask.message}</p>}
        <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
          <button ref={cancelRef} className="ghost" onClick={onClose}>{ask.cancelLabel ?? 'No, keep it'}</button>
          <button className="btn danger" onClick={confirm}>{ask.confirmLabel ?? 'Yes'}</button>
        </div>
      </div>
    </div>
  );
}
