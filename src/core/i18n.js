/* Language choice for the phone screens. Exact on-screen labels are swapped for the chosen language, in place, so every screen
   gets them without being edited one by one. Anything not in the list stays in English. Admin console stays in English. */
export const LANGS = [
  { id: 'en', name: 'English', native: 'English' },
  { id: 'pcm', name: 'Nigerian Pidgin', native: 'Naija Pidgin' },
  { id: 'ha', name: 'Hausa', native: 'Hausa', draft: true },
  { id: 'yo', name: 'Yoruba', native: 'Yorùbá', draft: true },
  { id: 'ig', name: 'Igbo', native: 'Igbo', draft: true },
];
// English: [Pidgin, Hausa, Yoruba, Igbo]
const T = {
  'Discover': ['Find food', 'Bincika', 'Ṣàwárí', 'Chọpụta'],
  'Chefs': ['Cooks', 'Masu girki', 'Àwọn alásè', 'Ndị isi nri'],
  'Cart': ['Basket', 'Kwandon sayayya', 'Agbọ̀n', 'Ukpa ahịa'],
  'Orders': ['Your orders', 'Oda', 'Àwọn ìbéèrè', 'Ndị i nyere'],
  'Profile': ['Your page', 'Bayanina', 'Àkọọ́lẹ̀ mi', 'Profaịlụ m'],
  'Settings': ['Settings', 'Saituna', 'Ètò', 'Ntọala'],
  'Home': ['Home', 'Gida', 'Ilé', 'Ụlọ'],
  'Search': ['Find', 'Bincika', 'Wá', 'Chọọ'],
  'Notifications': ['Alerts', 'Sanarwa', 'Àwọn ìkìlọ̀', 'Ọkwa'],
  'Appearance': ['How e dey look', 'Kamanni', 'Ìrísí', 'Ọdịdị'],
  'Language': ['Language', 'Harshe', 'Èdè', 'Asụsụ'],
  'Help': ['Abeg help', 'Taimako', 'Ìrànlọ́wọ́', 'Enyemaka'],
  'Checkout': ['Pay now', 'Biya', 'San owó', 'Kwụọ ụgwọ'],
  'Track order': ['Follow your order', 'Bi diddigin oda', 'Tọpinpin ìbéèrè', 'Soro oda gị'],
  'Order again': ['Order again', 'Sake yin oda', 'Tún pàṣẹ', 'Nye oda ọzọ'],
  'Sign out': ['Comot', 'Fita', 'Jáde', 'Pụọ'],
  'Log in': ['Enter', 'Shiga', 'Wọlé', 'Banye'],
  'Sign in': ['Enter', 'Shiga', 'Wọlé', 'Banye'],
  'Subtotal': ['Small total', 'Jimlar kaɗan', 'Àpapọ̀ kékeré', 'Obere ngụkọta'],
  'Total': ['Total', 'Jimla', 'Àpapọ̀', 'Ngụkọta'],
  'Delivery': ['Delivery', 'Isarwa', 'Ìfiránṣẹ́', 'Nnyefe'],
  'Tip': ['Tip', 'Kyauta', 'Ẹ̀bùn', 'Ụgwọ ekele'],
  'Cancel': ['Leave am', 'Soke', 'Fagilé', 'Kagbuo'],
  'Save': ['Save am', 'Ajiye', 'Fipamọ́', 'Chekwaa'],
  'Continue': ['Go ahead', 'Ci gaba', 'Tẹ̀síwájú', 'Gaa n’ihu'],
  'Done': ['E don do', 'An gama', 'Ti parí', 'Emechala'],
  'Edit': ['Change am', 'Gyara', 'Ṣàtúnṣe', 'Gbanwee'],
  'Remove': ['Comot am', 'Cire', 'Yọ kúrò', 'Wepụ'],
  'Apply': ['Use am', 'Yi amfani', 'Lò ó', 'Jiri ya'],
  'Accept': ['Take am', 'Karɓa', 'Gbà', 'Nabata'],
  'Decline': ['Refuse', 'Ƙi', 'Kọ̀', 'Jụ'],
  'Menu': ['Menu', 'Jerin abinci', 'Àtòjọ oúnjẹ', 'Nri ndị a'],
  'Open': ['Open', 'Buɗe', 'Ṣí', 'Mepere'],
  'Closed': ['Close', 'A rufe', 'Tì', 'Emechiri'],
  'New': ['New', 'Sabo', 'Tuntun', 'Ọhụrụ'],
  'Ready': ['E don ready', 'A shirya', 'Ó ti ṣetán', 'Ọ dị njikere'],
  'Delivered': ['E don reach', 'An kawo', 'A ti fi jíṣẹ́', 'E rutela'],
  'Change password': ['Change password', 'Canja kalmar sirri', 'Yí ọ̀rọ̀ aṣínà padà', 'Gbanwee okwuntughe'],
  'Delete account': ['Delete account', 'Share asusun', 'Pa àkọọ́lẹ̀ rẹ́', 'Hichapụ akaụntụ'],
  'Back': ['Go back', 'Koma baya', 'Padà', 'Laghachi'],
  'Hello': ['How far', 'Sannu', 'Báwo', 'Ndewo'],
  'Welcome': ['Welcome', 'Barka da zuwa', 'Káàbọ̀', 'Nnọọ'],
  'Pay now': ['Pay now', 'Biya yanzu', 'San owó nísinsin yìí', 'Kwụọ ugbu a'],
  'Place order': ['Order am', 'Yi oda', 'Pàṣẹ', 'Nye oda'],
  'Add to cart': ['Put for basket', 'Saka a kwando', 'Fi sínú agbọ̀n', 'Tinye n’ukpa'],
  'Rate this order': ['Rate this order', 'Ba wa ra’ayi', 'Ṣe ìdíwọ̀n ìbéèrè yìí', 'Tụọ oda a'],
  'Your cart is empty': ['Your basket empty', 'Kwandonka babu komai', 'Agbọ̀n rẹ ṣófo', 'Ukpa ahịa gị tọrọ n’efu'],
  'Order': ['Order', 'Oda', 'Pàṣẹ', 'Oda'],
};
const IDX = { pcm: 0, ha: 1, yo: 2, ig: 3 };
export const tr = (lang, text) => { const e = T[text]; return lang && IDX[lang] != null && e ? e[IDX[lang]] : text; };
const swap = (lang, v) => {
  const lead = v.match(/^\s*/)[0], trail = v.match(/\s*$/)[0], core = v.trim(); if (!core) return v;
  if (T[core]) return lead + tr(lang, core) + trail;
  const m = core.match(/^([A-Za-z ]+?)( [·(–-].*)$/); // "Checkout · ₦4,500"
  return m && T[m[1]] ? lead + tr(lang, m[1]) + m[2] + trail : v;
};
/* Watches one element and keeps its visible text in the chosen language. Returns a stop function. */
export function startTranslator(root, getLang) {
  const done = new WeakMap(), seen = new Set();
  const one = n => {
    const lang = getLang(), rec = done.get(n);
    if (rec && n.nodeValue === rec.out) { if (lang === rec.lang) return; n.nodeValue = rec.orig; }
    const orig = n.nodeValue;
    if (lang === 'en' || !lang) { done.delete(n); return; }
    const out = swap(lang, orig); if (out === orig) { done.delete(n); return; }
    done.set(n, { orig, out, lang }); seen.add(n); n.nodeValue = out;
  };
  const walk = el => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const p = n.parentNode; if (p && /^(SCRIPT|STYLE|TEXTAREA|INPUT)$/.test(p.nodeName)) continue; one(n); } };
  const mo = new MutationObserver(ms => { ms.forEach(m => { if (m.type === 'characterData') one(m.target); else m.addedNodes.forEach(a => { if (a.nodeType === 3) one(a); else if (a.nodeType === 1) walk(a); }); }); });
  mo.observe(root, { childList: true, characterData: true, subtree: true }); walk(root);
  return { stop: () => { mo.disconnect(); seen.forEach(n => { const r = done.get(n); if (r && n.nodeValue === r.out) n.nodeValue = r.orig; }); }, refresh: () => { seen.forEach(n => { if (!n.isConnected) seen.delete(n); }); walk(root); } };
}
