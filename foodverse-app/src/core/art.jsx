import React from 'react';
export const dots=(n,seed,r0,r1,fn)=>{const a=[];let s=seed;const rnd=()=>{s=(s*9301+49297)%233280;return s/233280};
  for(let i=0;i<n;i++){const ang=rnd()*6.283,rad=Math.sqrt(rnd())*r0;a.push(fn(50+Math.cos(ang)*rad,50+Math.sin(ang)*rad,rnd(),i))}return a};
export const ART={
 pizza:()=>(<><rect width="100" height="100" fill="#B88E5E"/><circle cx="50" cy="52" r="44" fill="#F1EDE6"/><circle cx="50" cy="52" r="37" fill="#D4A15A"/><circle cx="50" cy="52" r="32" fill="#F3DFA9"/>
   {dots(11,7,26,0,(x,y,r)=><ellipse key={x} cx={x} cy={y+2} rx={4+r*3} ry={3+r*2} fill="#6B4A35" transform={`rotate(${r*90} ${x} ${y})`}/>)}
   {dots(16,3,28,0,(x,y,r,i)=><circle key={i} cx={x} cy={y+2} r="1.1" fill="#4E8B3A"/>)}</>),
 jollof:()=>(<><rect width="100" height="100" fill="#7A5236"/><circle cx="50" cy="52" r="44" fill="#F6F1E7"/><circle cx="46" cy="50" r="30" fill="#CF4A17"/>
   {dots(60,5,29,0,(x,y,r,i)=><circle key={i} cx={x-4} cy={y} r="1.3" fill={r>.5?"#F28C3A":"#A8330D"}/>)}
   <ellipse cx="66" cy="44" rx="15" ry="11" fill="#8A4B1F" transform="rotate(-25 66 44)"/><ellipse cx="62" cy="40" rx="9" ry="5" fill="#B06A2C" transform="rotate(-25 62 40)"/>
   <rect x="58" y="68" width="22" height="8" rx="4" fill="#F2B84B" transform="rotate(-12 69 72)"/></>),
 egusi:()=>(<><rect width="100" height="100" fill="#A67B4E"/><circle cx="42" cy="55" r="34" fill="#F7F3EA"/><circle cx="42" cy="55" r="28" fill="#5E6B2A"/>
   {dots(22,9,24,0,(x,y,r,i)=><circle key={i} cx={x-8} cy={y+5} r={1.5+r*2} fill={r>.5?"#E6A234":"#3F4A1C"}/>)}
   <circle cx="76" cy="36" r="17" fill="#F9F5EA"/><circle cx="72" cy="32" r="8" fill="#fff" opacity=".6"/></>),
 snail:()=>(<><rect width="100" height="100" fill="#1B1714"/><circle cx="50" cy="52" r="42" fill="#EDE7DD"/><circle cx="50" cy="52" r="34" fill="#A82D18"/>
   {dots(14,2,28,0,(x,y,r,i)=><ellipse key={i} cx={x} cy={y} rx="6" ry="4.4" fill="#6B2415" transform={`rotate(${r*180} ${x} ${y})`}/>)}
   {dots(12,8,28,0,(x,y,r,i)=><rect key={i} x={x} y={y} width="6" height="3" rx="1.5" fill={r>.5?"#E8590C":"#3E8E41"} transform={`rotate(${r*180} ${x} ${y})`}/>)}</>),
 akara:()=>(<><rect width="100" height="100" fill="#D8C09B"/><rect x="8" y="14" width="64" height="72" rx="10" fill="#F6F2EA"/>
   {[0,1,2,3,4].map(i=><rect key={i} x={16+i*8} y={26+i%2*6} width="9" height="48" rx="4" fill={i%2?"#E3A33A":"#D4922B"} transform={`rotate(${-8+i*3} ${20+i*8} 50)`}/>)}
   <circle cx="82" cy="70" r="12" fill="#F6F2EA"/><circle cx="82" cy="70" r="8" fill="#B1301A"/></>),
 moimoi:()=>(<><rect width="100" height="100" fill="#C6D8BC"/><rect x="14" y="22" width="72" height="56" rx="14" fill="#5F8F45" transform="rotate(-6 50 50)"/><path d="M26 52 L50 30 L74 52 L74 66 L26 66Z" fill="#F2E3BF" transform="rotate(-6 50 50)"/><circle cx="42" cy="52" r="3" fill="#C9A44A"/><circle cx="56" cy="56" r="3" fill="#C9A44A"/></>),
 chapman:()=>(<><rect width="100" height="100" fill="#F4CFC8"/><rect x="30" y="16" width="40" height="72" rx="10" fill="#E9445A" opacity=".85"/><rect x="30" y="16" width="40" height="22" rx="10" fill="#fff" opacity=".35"/>
   <circle cx="50" cy="60" r="10" fill="#FFB347"/><circle cx="50" cy="60" r="6" fill="#FFD27A"/><circle cx="40" cy="44" r="5" fill="#7DBB5B"/><circle cx="60" cy="74" r="4" fill="#fff" opacity=".5"/></>),
 beans:()=>(<><rect width="100" height="100" fill="#2A1A12"/><circle cx="50" cy="52" r="42" fill="#EFEAE0"/><circle cx="50" cy="52" r="33" fill="#7F6049"/>
   {dots(40,4,30,0,(x,y,r,i)=><circle key={i} cx={x} cy={y} r="2" fill={r>.5?"#9A7A61":"#5E4535"}/>)}<circle cx="50" cy="50" r="14" fill="#C5410E"/><circle cx="50" cy="50" r="8" fill="#7C2A08"/></>),
 salad:()=>(<><rect width="100" height="100" fill="#DDE8D7"/><circle cx="50" cy="52" r="42" fill="#fff"/>
   {dots(26,6,32,0,(x,y,r,i)=><ellipse key={i} cx={x} cy={y} rx="9" ry="4" fill={["#3C8C48","#5BAA57","#2E7A3E"][i%3]} transform={`rotate(${r*180} ${x} ${y})`}/>)}
   {dots(8,2,26,0,(x,y,r,i)=><circle key={i} cx={x} cy={y} r="4.5" fill={i%2?"#D9382B":"#F2B124"}/>)}</>),
 suya:()=>(<><rect width="100" height="100" fill="#5B3A24"/><circle cx="50" cy="52" r="44" fill="#F2EBDD"/>
   {[0,1,2].map(i=><g key={i} transform={`rotate(${-18+i*5} 50 ${36+i*14})`}><rect x="14" y={31+i*14} width="74" height="5" rx="2.5" fill="#C9A26B"/>{[0,1,2,3,4].map(j=><rect key={j} x={20+j*13} y={27+i*14} width="11" height="13" rx="3.5" fill={j%2?"#8C3B1C":"#A44A22"}/>)}</g>)}
   {dots(26,4,34,0,(x,y,r,i)=><circle key={i} cx={x} cy={y+8} r="1.3" fill="#E8812A" opacity=".85"/>)}<circle cx="82" cy="80" r="7" fill="none" stroke="#B1348A" strokeWidth="2.4"/><circle cx="82" cy="80" r="3.5" fill="none" stroke="#B1348A" strokeWidth="2"/></>),
 tilapia:()=>(<><rect width="100" height="100" fill="#2F4A3C"/><circle cx="50" cy="52" r="44" fill="#F6F1E7"/><ellipse cx="46" cy="48" rx="30" ry="15" fill="#C98F4B" transform="rotate(-14 46 48)"/><ellipse cx="46" cy="48" rx="25" ry="10" fill="#E3B36B" transform="rotate(-14 46 48)"/><path d="M72 40l12-8v22z" fill="#C98F4B"/><circle cx="26" cy="46" r="2.3" fill="#2B1B10"/>
   {[0,1,2,3,4].map(i=><path key={i} d={`M${34+i*7} ${44-i*1.6}q3 5 0 10`} stroke="#B07A38" strokeWidth="1.4" fill="none"/>)}
   {[0,1,2].map(i=><ellipse key={i} cx={30+i*13} cy="76" rx="8" ry="4.5" fill="#F0B833" transform={`rotate(${i*14-8} ${30+i*13} 76)`}/>)}<circle cx="66" cy="70" r="5" fill="#B7321E"/></>),
 ofada:()=>(<><rect width="100" height="100" fill="#7B5A3C"/><circle cx="50" cy="52" r="44" fill="#F5EFE3"/><ellipse cx="38" cy="54" rx="22" ry="20" fill="#B79A6A"/>
   {dots(45,6,19,0,(x,y,r,i)=><ellipse key={i} cx={x-12} cy={y+4} rx="2.6" ry="1.1" fill={r>.5?"#9C8052":"#CDB784"} transform={`rotate(${r*180} ${x-12} ${y+4})`}/>)}
   <path d="M52 30c18-4 30 8 28 24-2 14-16 20-28 14z" fill="#4A6B22"/><circle cx="62" cy="48" r="3.2" fill="#A8330D"/><circle cx="70" cy="58" r="3.2" fill="#A8330D"/><circle cx="60" cy="62" r="2.8" fill="#6E3A1C"/></>),
 pepper:()=>(<><rect width="100" height="100" fill="#3A2A1E"/><circle cx="50" cy="52" r="44" fill="#EFE7DA"/><circle cx="50" cy="52" r="35" fill="#B8381A"/><circle cx="50" cy="52" r="29" fill="#CF5A24"/>
   <ellipse cx="46" cy="50" rx="17" ry="9" fill="#E8C189" transform="rotate(-20 46 50)"/><ellipse cx="62" cy="62" rx="9" ry="5.5" fill="#D9A767"/>
   {dots(10,3,24,0,(x,y,r,i)=><ellipse key={i} cx={x} cy={y} rx="5" ry="2.4" fill="#3F7A2B" transform={`rotate(${r*180} ${x} ${y})`}/>)}</>),
 efo:()=>(<><rect width="100" height="100" fill="#6B5B3A"/><circle cx="50" cy="52" r="44" fill="#F7F3EA"/><circle cx="50" cy="52" r="34" fill="#2F6B2A"/>
   {dots(36,8,30,0,(x,y,r,i)=><circle key={i} cx={x} cy={y} r={2+r*2.4} fill={["#3F8B35","#1F5520","#58A044"][i%3]}/>)}
   {dots(10,5,24,0,(x,y,r,i)=><circle key={i} cx={x} cy={y} r="3" fill="#E8742A" opacity=".9"/>)}<ellipse cx="60" cy="42" rx="11" ry="6" fill="#C9A060" transform="rotate(30 60 42)"/></>),
 plantain:()=>(<><rect width="100" height="100" fill="#E7C77A"/><circle cx="50" cy="52" r="44" fill="#FBF6EA"/>
   {[0,1,2,3,4].map(i=><ellipse key={i} cx={24+i*13} cy={40+(i%2)*8} rx="9" ry="14" fill={i%2?"#E8A91F":"#D89414"} transform={`rotate(${i*14-26} ${24+i*13} ${40+(i%2)*8})`}/>)}
   <ellipse cx="50" cy="72" rx="26" ry="12" fill="#D4442A"/>{dots(14,2,22,0,(x,y,r,i)=><circle key={i} cx={x} cy={y+20} r="2.6" fill="#F6D44B"/>)}</>),
 power:()=>(<><rect width="100" height="100" fill="#C9D9C0"/><circle cx="50" cy="52" r="44" fill="#fff"/>
   <path d="M50 52 L50 12 A40 40 0 0 1 90 52Z" fill="#E4D6A3" transform="translate(0 0)"/>{dots(24,9,18,0,(x,y,r,i)=><circle key={i} cx={x+22} cy={y-16} r="1.7" fill="#C7AE63"/>)}
   <path d="M50 52 L90 52 A40 40 0 0 1 50 92Z" fill="#C4824A"/>{[0,1,2,3].map(i=><rect key={i} x={56+i*5} y={58+i*5} width="22" height="6" rx="3" fill="#E5B27A" transform={`rotate(24 ${56+i*5} ${58+i*5})`}/>)}
   <path d="M50 52 L50 92 A40 40 0 0 1 10 52Z" fill="#6FA13A"/><ellipse cx="30" cy="68" rx="9" ry="12" fill="#A9CF59"/><path d="M50 52 L10 52 A40 40 0 0 1 50 12Z" fill="#3E8E3B"/><circle cx="28" cy="34" r="5" fill="#D9382B"/><circle cx="38" cy="26" r="4" fill="#D9382B"/></>),
 quinoa:()=>(<><rect width="100" height="100" fill="#DDE3C8"/><circle cx="50" cy="52" r="44" fill="#fff"/>
   {dots(130,2,36,0,(x,y,r,i)=><circle key={i} cx={x} cy={y} r="1.5" fill={r>.5?"#DDBE76":"#C9A24E"}/>)}
   {dots(10,4,28,0,(x,y,r,i)=><rect key={i} x={x} y={y} width="9" height="9" rx="2.5" fill={["#E5842B","#C93D2B","#6BA73A","#8B3A9C","#F0BE2E"][i%5]} transform={`rotate(${r*90} ${x} ${y})`}/>)}</>),
 amala:()=>(<><rect width="100" height="100" fill="#6B4A2A"/><circle cx="50" cy="52" r="44" fill="#F5EFE3"/><ellipse cx="38" cy="56" rx="21" ry="19" fill="#5A3A22"/><ellipse cx="34" cy="50" rx="11" ry="7" fill="#7A5232"/>
   <path d="M54 34c20-6 30 10 26 26-4 14-20 18-30 8z" fill="#3F7A2A"/>{dots(14,6,12,0,(x,y,r,i)=><circle key={i} cx={x+20} cy={y-4} r="1.7" fill="#6AA84A"/>)}
   <circle cx="62" cy="76" r="9" fill="#B5361C"/><ellipse cx="62" cy="76" rx="5" ry="3" fill="#E8742A"/></>),
};
export const BG={suya:'#5B3A24',tilapia:'#2F4A3C',ofada:'#7B5A3C',pepper:'#3A2A1E',efo:'#6B5B3A',plantain:'#E7C77A',power:'#C9D9C0',quinoa:'#DDE3C8',amala:'#6B4A2A',pizza:'#B88E5E',jollof:'#7A5236',egusi:'#A67B4E',snail:'#1B1714',akara:'#D8C09B',moimoi:'#C6D8BC',chapman:'#F4CFC8',beans:'#2A1A12',salad:'#DDE8D7'};
export const Art=({k,h,r=0,style})=>(
  <div className="art" style={{height:h,borderRadius:r,background:BG[k]||"#ddd",...style}}><svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice"><g transform="translate(50 52) scale(.86) translate(-50 -50)">{(ART[k]||ART.jollof)()}</g></svg></div>
);

/* ---------- data (one source of truth: prices, tags, allergens agree everywhere) ---------- */
export const Avatar=({init,hue=152,s=44,photo,r})=>(
  <div className="d" aria-hidden="true" style={{width:s,height:s,borderRadius:r??s*0.34,flex:'none',display:'grid',placeItems:'center',fontWeight:800,fontSize:s*0.36,color:`hsl(${hue} 70% 88%)`,background:`linear-gradient(135deg,hsl(${hue} 45% 32%),hsl(${hue} 55% 18%))`}}>{init}</div>
);
