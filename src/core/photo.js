/* Shrinks a photo to a small JPEG (longest side 640 px) so it fits in the browser's storage. */
export function photoToJpeg(file, max = 640, q = 0.6) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { try { const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); let d = c.toDataURL('image/jpeg', q); if (d.length > 110000) d = c.toDataURL('image/jpeg', 0.4); URL.revokeObjectURL(url); res(d); } catch (e) { URL.revokeObjectURL(url); rej(e); } };
    img.onerror = e => { URL.revokeObjectURL(url); rej(e); }; img.src = url;
  });
}
