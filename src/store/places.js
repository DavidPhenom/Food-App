import { S, set } from './core';
import { admLog } from './selectors';
import { DENY, allow } from './gov';
import { A } from './actions';
import { srvOn, tokenOf, req, extraSync } from './server';
import * as Zn from '../data/dispatchzones';

/* Places for dispatch. Set by an admin, kept in the admin settings and, with the live server on, saved there so every admin sees the same places. */
const live = () => srvOn() && !!tokenOf('admin');
const pull = async role => { if (role !== 'admin' || !live()) return; try { const r = await req('GET', '/admin/zones', null, 'admin'); if (r && r.zones) set(s => ({ ...s, admin: { ...s.admin, zones: r.zones } })); } catch (e) { /* keep what we have */ } };
const put = (fn, action, detail) => { const Z = fn(Zn.zonesOf(S)); set(s => admLog({ ...s, admin: { ...s.admin, zones: Z } }, action, 'zones', detail)); if (live()) Promise.resolve(req('POST', '/admin/zones', { zones: Z }, 'admin')).catch(() => {}); return { ok: true }; };
const cfgOk = () => allow('*'), useOk = () => allow('*') || allow('resolve') || allow('orders');
export function install_places() {
  extraSync.push(pull);
  A.places = {
    get: () => Zn.zonesOf(S),
    addLevel: name => { if (!cfgOk()) return DENY; const Z = Zn.zonesOf(S), n = String(name || '').trim(); if (n.length < 2 || n.length > 20) return { error: 'Name the level in 2 to 20 characters.' }; if (Z.levels.length >= Zn.MAX_LEVELS) return { error: 'At most ' + Zn.MAX_LEVELS + ' levels.' }; if (Z.levels.some(l => l.toLowerCase() === n.toLowerCase())) return { error: 'There is already a level with that name.' };
      return put(z => ({ ...z, levels: [...z.levels, n] }), 'zones.level.add', n); },
    renameLevel: (i, name) => { if (!cfgOk()) return DENY; const Z = Zn.zonesOf(S), n = String(name || '').trim(); if (!(i >= 0 && i < Z.levels.length)) return { error: 'No such level.' }; if (n.length < 2 || n.length > 20) return { error: 'Name the level in 2 to 20 characters.' }; if (Z.levels.some((l, j) => j !== i && l.toLowerCase() === n.toLowerCase())) return { error: 'There is already a level with that name.' };
      return put(z => ({ ...z, levels: z.levels.map((l, j) => (j === i ? n : l)) }), 'zones.level.rename', n); },
    removeLevel: () => { if (!cfgOk()) return DENY; const Z = Zn.zonesOf(S), last = Z.levels.length - 1; if (Z.levels.length <= 1) return { error: 'Keep at least one level.' }; if (Z.places.some(p => p.level === last)) return { error: 'Remove the places in "' + Z.levels[last] + '" first.' };
      return put(z => ({ ...z, levels: z.levels.slice(0, -1) }), 'zones.level.remove', Z.levels[last]); },
    addPlace: (name, parent) => { if (!cfgOk()) return DENY; const Z = Zn.zonesOf(S), par = parent ? Z.places.find(p => p.id === parent) : null; if (parent && !par) return { error: 'Parent place not found.' }; const level = par ? par.level + 1 : 0; if (level >= Z.levels.length) return { error: 'Add a smaller level first (for example below "' + Z.levels[Z.levels.length - 1] + '").' };
      const e = Zn.checkName(Z, name, parent); if (e) return { error: e }; if (Z.places.length >= Zn.MAX_PLACES) return { error: 'At most ' + Zn.MAX_PLACES + ' places.' };
      return put(z => ({ ...z, n: (z.n || z.places.length) + 1, places: [...z.places, { id: 'Z' + ((z.n || z.places.length) + 1), name: String(name).trim(), level, parent: parent || null }] }), 'zones.place.add', String(name).trim()); },
    renamePlace: (id, name) => { if (!cfgOk()) return DENY; const Z = Zn.zonesOf(S), p = Z.places.find(x => x.id === id); if (!p) return { error: 'Place not found.' }; const e = Zn.checkName(Z, name, p.parent, id); if (e) return { error: e };
      return put(z => ({ ...z, places: z.places.map(x => (x.id === id ? { ...x, name: String(name).trim() } : x)) }), 'zones.place.rename', String(name).trim()); },
    removePlace: id => { if (!cfgOk()) return DENY; const Z = Zn.zonesOf(S), p = Z.places.find(x => x.id === id); if (!p) return { error: 'Place not found.' }; if (Z.places.some(x => x.parent === id)) return { error: 'Remove the places inside it first.' };
      const used = Object.values(Z.rest).filter(v => v === id).length + Object.values(Z.rider).filter(v => v === id).length; if (used) return { error: used + ' restaurants or riders are placed here. Move them first.' };
      return put(z => ({ ...z, places: z.places.filter(x => x.id !== id) }), 'zones.place.remove', p.name); },
    setRider: (name, id) => { if (!useOk()) return DENY; const Z = Zn.zonesOf(S); if (id && !Z.places.some(p => p.id === id)) return { error: 'Place not found.' }; if (!String(name || '').trim()) return { error: 'Choose a rider.' };
      return put(z => { const r = { ...z.rider }; if (id) r[name] = id; else delete r[name]; return { ...z, rider: r }; }, 'zones.rider', name + ' → ' + (id ? Zn.nameOf(Z, id) : 'none')); },
    setRest: (rid, id) => { if (!useOk()) return DENY; const Z = Zn.zonesOf(S); if (id && !Z.places.some(p => p.id === id)) return { error: 'Place not found.' }; if (!rid) return { error: 'Choose a restaurant.' };
      return put(z => { const r = { ...z.rest }; if (id) r[rid] = id; else delete r[rid]; return { ...z, rest: r }; }, 'zones.rest', rid + ' → ' + (id ? Zn.nameOf(Z, id) : 'automatic')); },
  };
}
