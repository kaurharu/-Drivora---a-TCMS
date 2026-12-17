// Photos straight from a phone camera are 3 to 6 MB. We shrink them in the browser
// (longest side 1600 px, JPG) so they upload fast and stay readable. PDFs go as they are.
const MAX_SIDE = 1600;
export const MAX_UPLOAD_MB = 10;     // same as the Supabase bucket limit

// iPhones save photos as HEIC. Safari can read them (and usually sends a JPG anyway);
// some other browsers send them with no type at all, so we also check the file name.
const isHeic = (file) => /image\/hei[cf]/.test(file.type) || /\.hei[cf]$/i.test(file.name || '');
const looksLikePhoto = (file) => file.type.startsWith('image/') || isHeic(file) || /\.(jpe?g|png|webp)$/i.test(file.name || '');

function shrinkPhoto(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(img.src);
      canvas.toBlob(b => b ? resolve(b) : reject(new Error('Could not read that photo')), 'image/jpeg', 0.8);
    };
    img.onerror = () => reject(new Error(isHeic(file)
      ? "This browser can't open iPhone HEIC photos. Open Drivora in Safari, or on the iPhone go to Settings > Camera > Formats and choose Most Compatible."
      : 'That file is not a photo we can read'));
    img.src = URL.createObjectURL(file);
  });
}

// Sends one file as the request body. Returns the server's JSON answer (or null).
export async function uploadFile(path, file, method = 'POST') {
  let body = file;
  let type = file.type;
  let name = file.name || 'file';
  if (looksLikePhoto(file)) {          // every photo becomes a smaller JPG (HEIC included)
    body = await shrinkPhoto(file);
    type = 'image/jpeg';
    name = name.replace(/\.[^.]+$/, '') + '.jpg';
  } else if (type !== 'application/pdf') {
    throw new Error('Use a photo or a PDF');
  }
  if (body.size > MAX_UPLOAD_MB * 1024 * 1024) throw new Error(`That file is over ${MAX_UPLOAD_MB} MB`);

  const res = await fetch(`/api${path}`, {
    method, credentials: 'include', body,
    headers: { 'Content-Type': type, 'X-File-Name': encodeURIComponent(name) },
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Upload failed');
  return data;
}

export const sizeText = (bytes) => bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
