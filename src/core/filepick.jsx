import React from 'react';
import { fileToDataUrl } from './img';

export const DOC_MAX = 5 * 1024 * 1024, DOC_KEEP = 1200000;
const OKEXT = /\.(pdf|jpe?g|png|webp|heic|heif)$/i;

/* Reads a picked document. Photos are shrunk; small PDFs are kept; a larger PDF is accepted but only its details are kept in this demo.
   Never fails silently: it resolves { error } with a sentence the person can act on. */
export async function readDoc(file, opts = {}) {
  if (!file) return { error: 'No file was chosen.' };
  if (file.size === 0) return { error: 'That file is empty. Choose it again.' };
  if (file.size > DOC_MAX) return { error: 'That file is larger than 5 MB. Choose a smaller one or take a fresh photo.' };
  const isImg = /^image\//.test(file.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name), isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (!isImg && !isPdf && !OKEXT.test(file.name)) return { error: 'Use a PDF, JPG or PNG.' };
  const meta = { name: file.name, kb: Math.max(1, (file.size / 1024) | 0), type: file.type || (isPdf ? 'application/pdf' : 'image/jpeg') };
  if (isImg) {
    try { return { ...meta, type: 'image/jpeg', data: await fileToDataUrl(new File([file], file.name, { type: /^image\//.test(file.type) ? file.type : 'image/jpeg' }), 1100, 0.7) }; }
    catch (e) { return { error: /heic|heif/i.test(file.name) ? 'This phone photo format cannot be read here. Take the photo again, or choose a JPG or PNG.' : (e && e.message) || 'That image could not be read.' }; }
  }
  if (file.size < DOC_KEEP || opts.full) { const data = await new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => res(null); r.readAsDataURL(file); }); if (!data) return { error: 'That file could not be read. Choose it again.' }; return { ...meta, data }; }
  return { ...meta, data: null, note: 'Large PDF: its details are kept; the file itself is not stored in this demo.' };
}

/* A button that opens the device's file chooser. The real input sits invisibly over the button instead of being display:none, because several phone browsers
   and embedded pages ignore a click on a hidden input. The value is cleared after each pick so the same file can be chosen again. */
export function FileButton({ children, accept = 'image/*,application/pdf,.pdf,.jpg,.jpeg,.png', capture, onFile, className = 'btn ghost', style, disabled, label, testid }) {
  return (
    <label className={className} style={{ width: 'auto', padding: '8px 14px', cursor: disabled ? 'default' : 'pointer', position: 'relative', overflow: 'hidden', ...style }} data-testid={testid} aria-disabled={disabled || undefined}>
      {children}
      <input type="file" accept={accept} capture={capture} disabled={disabled} aria-label={label || 'Choose a file'} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer', fontSize: 0 }}
        onChange={e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) onFile(f); }} />
    </label>
  );
}
