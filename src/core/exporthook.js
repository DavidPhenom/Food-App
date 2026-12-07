/* Tiny hook so any file the admin console saves can be noted in the audit log without the store importing the UI. */
let hook = null;
export const onExport = f => { hook = f; };
export const noteExport = (name, text) => { try { hook && hook(String(name), String(text || '')); } catch (e) {} };
