/* Attachments for evidence: pictures, PDFs, recordings, videos and ordinary documents. Kept on this device as data, never fetched from anywhere. */
export const ACCEPT = 'image/*,audio/*,video/*,application/pdf,text/plain,text/csv,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.zip,.heic,.m4a,.mp3,.wav,.ogg,.webm,.mp4,.mov';
export const MAX_EACH = 8 * 1024 * 1024, MAX_COUNT = 5;
const OK_TYPE = /^(image|audio|video)\/|^application\/(pdf|zip|x-zip-compressed|msword|vnd\.openxmlformats-officedocument\..+|vnd\.ms-(excel|powerpoint)|vnd\.oasis\.opendocument\..+)$|^text\/(plain|csv)$/i;
const OK_EXT = /\.(pdf|docx?|xlsx?|pptx?|odt|ods|csv|txt|zip|heic|jpe?g|png|gif|webp|mp3|m4a|wav|ogg|webm|mp4|mov)$/i;
export const kindOf = t => { t = String(t || ''); return t.startsWith('image/') ? 'image' : t.startsWith('audio/') ? 'audio' : t.startsWith('video/') ? 'video' : t === 'application/pdf' ? 'pdf' : 'file'; };
export const humanSize = n => (n < 1024 ? n + ' B' : n < 1048576 ? Math.round(n / 1024) + ' KB' : (Math.round(n / 104857.6) / 10) + ' MB');
export const allowed = f => !!f && (OK_TYPE.test(f.type || '') || (!f.type && OK_EXT.test(f.name || '')) || OK_EXT.test(f.name || ''));
/* read the chosen files; returns { files, error }. Keeps the files already chosen. */
export function readFiles(list, have = []) {
  const picked = Array.from(list || []), keep = [...have]; let error = '';
  const jobs = picked.map(f => {
    if (keep.length + 0 >= MAX_COUNT) { error = 'At most ' + MAX_COUNT + ' files at a time.'; return null; }
    if (!allowed(f)) { error = '"' + f.name + '" is not a kind of file we can keep. Use a picture, PDF, recording, video or document.'; return null; }
    if (f.size > MAX_EACH) { error = '"' + f.name + '" is ' + humanSize(f.size) + '. Each file can be up to ' + humanSize(MAX_EACH) + '.'; return null; }
    if (!f.size) { error = '"' + f.name + '" is empty.'; return null; }
    keep.push(null); const at = keep.length - 1;
    return new Promise(res => { const r = new FileReader(); r.onload = () => { keep[at] = { name: String(f.name).slice(0, 120), type: f.type || 'application/octet-stream', size: f.size, url: String(r.result) }; res(); }; r.onerror = () => { keep[at] = null; error = 'Could not read "' + f.name + '".'; res(); }; r.readAsDataURL(f); });
  }).filter(Boolean);
  return Promise.all(jobs).then(() => ({ files: keep.filter(Boolean), error }));
}
/* open or download a stored file; works for data URLs that a browser will not open in a new tab directly */
export function openFile(f) {
  try { const [head, b64] = String(f.url).split(','), mime = (/data:([^;]+)/.exec(head) || [])[1] || f.type, bin = atob(b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([u8], { type: mime })), a = document.createElement('a'); a.href = url; a.download = f.name; a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); return true; } catch (e) { return false; }
}
