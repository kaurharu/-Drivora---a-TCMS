import { useEffect, useState } from 'react';

// Shows a photo or PDF inside the app, with a Back button.
// (Opening files in a new window left people stuck in the iPhone app, with no way back.)
export default function FileViewer({ src, title = 'File', isPdf = false, onClose }) {
  const [asPdf, setAsPdf] = useState(isPdf);

  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';            // stop the page behind from scrolling
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [onClose]);

  if (!src) return null;
  return (
    <div className="file-viewer" role="dialog" aria-modal="true" aria-label={title}>
      <div className="file-viewer-bar">
        <button type="button" className="file-viewer-back" onClick={onClose}>‹ Back</button>
        <span className="file-viewer-title">{title}</span>
        <a className="file-viewer-download" href={src} download>Download</a>
      </div>
      <div className="file-viewer-body">
        {asPdf
          ? <iframe src={src} title={title} />
          : <img src={src} alt={title} onError={() => setAsPdf(true)} />}
      </div>
    </div>
  );
}
