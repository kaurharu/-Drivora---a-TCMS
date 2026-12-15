import { useRef, useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import Avatar from './Avatar.jsx';

// Shrink the chosen picture to a 256 x 256 square JPG in the browser,
// so we only send a small file (about 20 KB) to the server.
function shrink(file, size = 256) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.width, img.height);           // crop the middle square
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      canvas.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      URL.revokeObjectURL(img.src);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => reject(new Error('That file is not a picture we can read'));
    img.src = URL.createObjectURL(file);
  });
}

// Your own photo (or company logo) with "Change" and "Remove" buttons.
// kind="logo" changes the words for the contractor's company profile.
export default function PhotoPicker({ name, kind = 'photo' }) {
  const { photo, setPhoto } = useAuth();
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';                                       // lets you pick the same file again later
    if (!file) return;
    setError('');
    setBusy(true);
    try {
      const small = await shrink(file);
      const r = await api('/me/photo', { method: 'PUT', body: { photo: small } });
      setPhoto(r.photo);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove() {
    setError('');
    try {
      await api('/me/photo', { method: 'DELETE' });
      setPhoto(null);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="photo-picker">
      <Avatar photo={photo} name={name} size={72} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="ghost" disabled={busy} onClick={() => fileRef.current?.click()}>
            {busy ? 'Uploading…' : `${photo ? 'Change' : 'Add'} ${kind}`}
          </button>
          {photo && <button type="button" className="ghost" onClick={handleRemove}>Remove</button>}
        </div>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={handleFile} />
        {error && <p className="error" role="alert">{error}</p>}
        {kind === 'logo' && <p className="muted" style={{ fontSize: 12 }}>Your company logo shows at the top of every page.</p>}
      </div>
    </div>
  );
}
