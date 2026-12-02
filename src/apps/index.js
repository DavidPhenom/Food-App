import { AUTH, AUTH_NOTES } from './auth';
/* Only the sign-in app is bundled up front. Each role's app is a separate download, fetched the first time that role is opened. */
export const APPS = { admin: { screens: {}, root: 'none', tabs: null, menu: [] }, auth: AUTH };
export const NOTES = { admin: {}, auth: AUTH_NOTES };
const LOAD = {
  customer: () => import('./customer').then(m => [m.CUSTOMER, m.CUSTOMER_NOTES]),
  restaurant: () => import('./restaurant').then(m => [m.RESTAURANT, m.RESTAURANT_NOTES]),
  courier: () => import('./courier').then(m => [m.COURIER, m.COURIER_NOTES]),
  chef: () => import('./chef').then(m => [m.CHEF, m.CHEF_NOTES]),
  caterer: () => import('./caterer').then(m => [m.CATERER, m.CATERER_NOTES]),
  crew: () => import('./crew').then(m => [m.CREW, m.CREW_NOTES]),
  partner: () => import('./partner').then(m => [m.PARTNER, m.PARTNER_NOTES]),
};
const pending = {};
export const loadApp = k => (APPS[k] ? Promise.resolve() : !LOAD[k] ? Promise.reject(new Error('unknown app ' + k)) : (pending[k] = pending[k] || LOAD[k]().then(([a, n]) => { APPS[k] = a; NOTES[k] = n; }).catch(e => { delete pending[k]; throw e; })));
export const DEMO = { admin: 'admin@foodverse.app', customer: 'samuel@foodverse.app', restaurant: 'royal@foodverse.app', courier: 'chuks@foodverse.app', chef: 'amaka@foodverse.app', caterer: 'events@foodverse.app', crew: 'kemi@foodverse.app', partner: 'tola@tolacooks.ng' };
