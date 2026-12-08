import React from 'react';
/* Dish and venue tiles: a soft two-tone gradient with a system emoji, so the app carries no third-party illustration or photography.
   A restaurant's own uploaded photo (the `photo` prop) always wins. */
const TILE = {
  suya: ['🍢', 22], tilapia: ['🐟', 190], ofada: ['🍛', 38], pepper: ['🥣', 8], efo: ['🥬', 120], plantain: ['🍌', 48], power: ['🥗', 100], quinoa: ['🥙', 70],
  amala: ['🍲', 28], pizza: ['🍕', 14], jollof: ['🍛', 18], egusi: ['🍲', 90], snail: ['🐌', 30], akara: ['🧆', 36], moimoi: ['🫘', 52], chapman: ['🍹', 350], beans: ['🫘', 26], salad: ['🥗', 130], buffet: ['🍽️', 160],
};
export const Art = ({ k, h, r = 0, style, alt = '', photo }) => {
  if (photo) return (<div className="art" style={{ height: h, borderRadius: r, background: '#ddd', overflow: 'hidden', ...style }}><img src={photo} alt={alt} draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /></div>);
  const [em, hue] = TILE[k] || ['🍽️', 160], size = Math.max(18, Math.min(72, (typeof h === 'number' ? h : 80) * 0.52));
  return (<div className="art" role="img" aria-label={alt || k || 'Dish'} style={{ height: h, borderRadius: r, overflow: 'hidden', display: 'grid', placeItems: 'center', background: `linear-gradient(140deg, hsl(${hue} 70% 90%), hsl(${(hue + 28) % 360} 65% 78%))`, ...style }}><span aria-hidden="true" style={{ fontSize: size, lineHeight: 1, filter: 'drop-shadow(0 3px 4px rgba(0,0,0,.18))' }}>{em}</span></div>);
};
export const Avatar=({init,hue=152,s=44,photo,r})=>(
  <div className="d" aria-hidden="true" style={{width:s,height:s,borderRadius:r??s*0.34,flex:'none',display:'grid',placeItems:'center',fontWeight:800,fontSize:s*0.36,color:`hsl(${hue} 70% 88%)`,background:`linear-gradient(135deg,hsl(${hue} 45% 32%),hsl(${hue} 55% 18%))`}}>{init}</div>
);
