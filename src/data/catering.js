/* Catering catalogue: caterers, packages, add-ons. Prices in naira. */
export const EVENT_TYPES = ['Wedding', 'Birthday', 'Corporate', 'Naming ceremony', 'Memorial', 'House party', 'Other'];
export const SIZES = [
  { id: 'small', label: 'Small', range: '10 to 30', min: 10, max: 30, def: 20 },
  { id: 'medium', label: 'Medium', range: '31 to 80', min: 31, max: 80, def: 50 },
  { id: 'large', label: 'Large', range: '81 to 200', min: 81, max: 200, def: 120 },
  { id: 'grand', label: 'Grand', range: '200+', min: 201, max: 2000, def: 300 },
];
export const STYLES = [
  { id: 'buffet', label: 'Buffet', note: 'Guests serve themselves from heated stations.', mult: 1, staffPer: 25 },
  { id: 'plated', label: 'Plated service', note: 'Waiters serve each guest at their table.', mult: 1.25, staffPer: 12 },
  { id: 'cocktail', label: 'Cocktail and small chops', note: 'Finger food and canapes passed around.', mult: .9, staffPer: 20 },
  { id: 'boxed', label: 'Boxed meals', note: 'Individually sealed boxes, ideal for offices and strict allergen control.', mult: .85, staffPer: 60 },
];
export const ADDONS = [
  { id: 'staff', label: 'Serving staff', note: 'Waiters and a supervisor. Quantity is set by guests and service style.', unit: 'staff', price: 12000, auto: true },
  { id: 'equip', label: 'Chafing dishes, cutlery and crockery', note: 'Everything needed to serve and eat.', unit: 'guest', price: 600 },
  { id: 'furniture', label: 'Tables and chairs', note: 'Round tables, linen and chairs.', unit: 'guest', price: 500 },
  { id: 'drinks', label: 'Drinks package', note: 'Soft drinks, water and zobo or chapman.', unit: 'guest', price: 1800 },
  { id: 'grill', label: 'Live grill station', note: 'Suya or grilled fish cooked in front of guests.', unit: 'flat', price: 120000 },
  { id: 'decor', label: 'Food table decor', note: 'Styled buffet table and signage.', unit: 'flat', price: 80000 },
];
export const MIN_BOOK = 'Customers book at least the caterer lead time ahead.';

const R = (n, s, t) => ({ n, s, t });
const P = (id, name, desc, perHead, dishes) => ({ id, name, desc, perHead, dishes: dishes.map(([name, al]) => ({ name, al: al || [] })) });

export const CATERERS = [
  { id: 'royal', rid: 'royal', rest: true, name: 'Royal Taste Catering', init: 'RT', hue: 28, tagline: 'Celebration food from a trusted Victoria Island kitchen', cuisines: ['Nigerian', 'Continental'], rating: 4.8, events: 146, response: '~1 hr', area: 'Victoria Island, Ikoyi, Lekki', minGuests: 15, maxGuests: 400, leadDays: 2, delivery: 20000,
    kitchen: { where: 'Restaurant kitchen · Victoria Island', freeFrom: [], handles: ['Shellfish', 'Nuts', 'Dairy', 'Fish', 'Gluten', 'Eggs', 'Soy', 'Sesame'], note: 'Dedicated allergy-safe prep station for events that list allergens' },
    styles: ['buffet', 'plated', 'cocktail', 'boxed'], addons: ['staff', 'equip', 'furniture', 'drinks', 'grill', 'decor'],
    bio: 'The Royal Taste kitchen, scaled for weddings, birthdays and corporate lunches. Every event gets a written allergen plan and a labelled serving line.',
    badges: [['Business registered', 'CAC verified'], ['Food safety certificate', 'Valid to Jun 2027'], ['Kitchen inspected', 'Passed Sep 2026']],
    packages: [
      P('classic', 'Classic Jollof Feast', 'Party jollof, grilled chicken, fried plantain and coleslaw.', 6500, [['Party jollof rice'], ['Grilled chicken'], ['Fried plantain'], ['Coleslaw', ['Eggs']]]),
      P('royal', 'Royal Spread', 'Four mains with swallow, soups and a dessert.', 9500, [['Party jollof rice'], ['Ofada rice and ayamase'], ['Egusi soup', ['Shellfish']], ['Pounded yam'], ['Grilled fish', ['Fish']], ['Chin chin', ['Gluten', 'Eggs']]]),
      P('grand', 'Grand Banquet', 'Premium proteins, two soups, small chops and dessert table.', 14500, [['Jollof and fried rice'], ['Peppered beef'], ['Grilled turkey'], ['Egusi soup', ['Shellfish']], ['Efo riro', ['Fish']], ['Small chops platter', ['Gluten', 'Eggs']], ['Fruit platter']]),
    ],
    reviews: [R('Tola B.', 5, 'Fed 120 guests on time. The allergy cards on every tray were a lifesaver.'), R('Emeka N.', 5, 'Hot food, polite staff, no stress.'), R('Hadiza U.', 4, 'Great taste. Setup ran a little late.')] },
  { id: 'bellfield', name: 'Bellfield Events Catering', init: 'BE', hue: 205, tagline: 'Weddings and large gatherings, done properly', cuisines: ['Nigerian', 'Continental', 'Small chops'], rating: 4.7, events: 312, response: '~2 hrs', area: 'Lekki, Ajah, Victoria Island', minGuests: 40, maxGuests: 1000, leadDays: 5, delivery: 35000,
    kitchen: { where: 'Commissary kitchen · Lekki', freeFrom: ['Nuts'], handles: ['Shellfish', 'Dairy', 'Fish', 'Gluten', 'Eggs', 'Soy', 'Sesame'], note: 'Peanut-free central kitchen' },
    styles: ['buffet', 'plated', 'cocktail'], addons: ['staff', 'equip', 'furniture', 'drinks', 'grill', 'decor'],
    bio: 'Three hundred events a year, from 40-guest dinners to 800-guest weddings. A dedicated event manager is with you from booking to cleanup.',
    badges: [['Business registered', 'CAC verified'], ['Food safety certificate', 'Valid to Mar 2027'], ['Allergen safety trained', 'Completed Aug 2026']],
    packages: [
      P('silver', 'Silver', 'Two rice dishes, two proteins and a salad.', 7500, [['Jollof rice'], ['Fried rice'], ['Grilled chicken'], ['Beef stew'], ['Garden salad']]),
      P('gold', 'Gold', 'Rice, swallow, two soups, proteins and dessert.', 11000, [['Jollof rice'], ['Fried rice'], ['Pounded yam'], ['Egusi soup', ['Shellfish']], ['Ogbono soup'], ['Peppered goat'], ['Moi moi', ['Eggs', 'Fish']], ['Fruit platter']]),
      P('platinum', 'Platinum', 'Full wedding menu with small chops, continental station and cake table.', 16500, [['Jollof rice'], ['Seafood fried rice', ['Shellfish']], ['Roast turkey'], ['Peppered snail', ['Shellfish']], ['Small chops', ['Gluten', 'Eggs']], ['Pasta station', ['Gluten', 'Dairy']], ['Fruit platter']]),
    ],
    reviews: [R('Ngozi A.', 5, 'Our wedding of 300 ran like clockwork.'), R('Ayo S.', 4, 'Food was great. Pricey but worth it.')] },
  { id: 'zest', name: 'Zest and Co Corporate Catering', init: 'ZC', hue: 150, tagline: 'Office lunches, launches and conferences', cuisines: ['Continental', 'Healthy', 'Nigerian'], rating: 4.6, events: 204, response: '~45 min', area: 'Ikeja, Yaba, Victoria Island', minGuests: 10, maxGuests: 300, leadDays: 2, delivery: 15000,
    kitchen: { where: 'Production kitchen · Ikeja', freeFrom: ['Shellfish', 'Nuts', 'Sesame'], handles: ['Dairy', 'Fish', 'Gluten', 'Eggs', 'Soy'], note: 'Shellfish, nut and sesame-free production kitchen' },
    styles: ['boxed', 'buffet', 'cocktail'], addons: ['staff', 'equip', 'drinks', 'decor'],
    bio: 'Built for workplaces. Individually labelled boxed meals, fast invoicing and allergen-safe production.',
    badges: [['Business registered', 'CAC verified'], ['Food safety certificate', 'Valid to Dec 2026'], ['Kitchen inspected', 'Passed Aug 2026']],
    packages: [
      P('lunchbox', 'Executive Lunch Box', 'Rice or pasta, grilled protein, salad and a drink.', 5200, [['Jollof rice'], ['Grilled chicken'], ['Garden salad'], ['Fruit cup']]),
      P('wellness', 'Wellness Menu', 'Lean protein, grains and vegetables with macros listed.', 6800, [['Quinoa bowl'], ['Grilled fish', ['Fish']], ['Roasted vegetables'], ['Chia pudding']]),
      P('summit', 'Conference Day', 'Breakfast, lunch and tea breaks for a full day.', 9800, [['Continental breakfast', ['Gluten', 'Eggs', 'Dairy']], ['Jollof rice'], ['Grilled chicken'], ['Pasta salad', ['Gluten']], ['Pastries', ['Gluten', 'Dairy']]]),
    ],
    reviews: [R('Funke O.', 5, 'Every box had a name and allergen label. HR loved it.'), R('Segun A.', 4, 'On time for a 9 AM meeting.')] },
  { id: 'oriki', name: 'Oriki Traditional Kitchen', init: 'OT', hue: 330, tagline: 'Owambe and traditional ceremonies', cuisines: ['Yoruba', 'Igbo', 'Traditional'], rating: 4.8, events: 178, response: '~1 hr', area: 'Surulere, Yaba, Ikeja, Lekki', minGuests: 30, maxGuests: 800, leadDays: 4, delivery: 25000,
    kitchen: { where: 'Event kitchen · Surulere', freeFrom: [], handles: ['Shellfish', 'Fish', 'Nuts', 'Dairy', 'Eggs', 'Soy'], note: 'Cooks from fresh ingredients on request' },
    styles: ['buffet', 'plated', 'cocktail'], addons: ['staff', 'equip', 'furniture', 'drinks', 'grill', 'decor'],
    bio: 'Traditional ceremonies done the right way: amala, pounded yam, asun and the full owambe spread.',
    badges: [['Business registered', 'CAC verified'], ['Food safety certificate', 'Valid to Feb 2027']],
    packages: [
      P('owambe', 'Owambe Classic', 'Jollof, amala and soups, asun and small chops.', 8200, [['Party jollof rice'], ['Amala'], ['Ewedu and gbegiri'], ['Asun'], ['Small chops', ['Gluten', 'Eggs']]]),
      P('heritage', 'Heritage Spread', 'Full traditional table with igbo and yoruba soups.', 12500, [['Pounded yam'], ['Egusi soup', ['Shellfish']], ['Ogbono soup'], ['Efo riro', ['Fish']], ['Peppered goat'], ['Moi moi', ['Eggs', 'Fish']], ['Chin chin', ['Gluten', 'Eggs']]]),
    ],
    reviews: [R('Bola K.', 5, 'The amala and gbegiri were perfect.'), R('Chidi O.', 5, 'Our elders were delighted.')] },
  { id: 'greenfork', name: 'Green Fork Plant-Based Catering', init: 'GF', hue: 95, tagline: 'Vegan and vegetarian events', cuisines: ['Plant-based', 'Healthy'], rating: 4.7, events: 69, response: '~1 hr', area: 'Yaba, Surulere, Ikeja', minGuests: 10, maxGuests: 150, leadDays: 3, delivery: 15000,
    kitchen: { where: 'Plant-based kitchen · Yaba', freeFrom: ['Shellfish', 'Fish', 'Dairy', 'Eggs'], handles: ['Nuts', 'Soy', 'Gluten', 'Sesame'], note: 'No animal products in the building' },
    styles: ['buffet', 'boxed', 'cocktail'], addons: ['staff', 'equip', 'drinks', 'decor'],
    bio: 'A fully plant-based kitchen for guests who are vegan, vegetarian, or allergic to dairy, eggs, fish and shellfish.',
    badges: [['Business registered', 'CAC verified'], ['Food safety certificate', 'Valid to Nov 2026'], ['Kitchen inspected', 'Passed Jul 2026']],
    packages: [
      P('garden', 'Garden Feast', 'Bean and plantain bowls, jollof, grilled vegetables and fruit.', 6200, [['Vegan jollof rice'], ['Beans and plantain'], ['Grilled vegetables'], ['Tofu suya', ['Soy', 'Nuts']], ['Fruit platter']]),
      P('celebrate', 'Celebration Table', 'Mains, sides and plant-based desserts for a party.', 9000, [['Vegan jollof rice'], ['Mushroom pepper soup'], ['Yam and veggie sauce'], ['Quinoa salad'], ['Coconut cake', ['Gluten']]]),
    ],
    reviews: [R('Sade B.', 5, 'Everyone ate, vegan or not.'), R('Kunle D.', 4, 'Portions were generous.')] },
];
export const catererOf = id => CATERERS.find(c => c.id === id);
/* A restaurant that opts in to catering is listed as its own caterer, with packages built from its own menu.
   Its allergy handling is left empty on purpose: nothing is promised until the kitchen is checked. */
const initials = n => n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || 'RK';
export function restCaterer(rid, name, area, cuisine, dishes, setup) {
  const ST = setup || {};
  const top = [...dishes].sort((a, b) => b.price - a.price), pick = n => top.slice(0, Math.min(n, top.length));
  const pkg = (id, label, desc, list) => { const sum = list.reduce((t, d) => t + d.price, 0); return P(id, label, desc, Math.max(3000, Math.round(sum * 0.4 / 100) * 100), list.map(d => [d.name, d.al || []])); };
  const perG = ST.perGuest > 0 ? ST.perGuest : 0, pkg0 = pkg;
  const pkgX = (id, label, desc, list, k) => { const p = pkg0(id, label, desc, list); return perG ? { ...p, perHead: Math.round(perG * k / 50) * 50 } : p; };
  const packages = [pkgX('p1', 'Tasting spread', 'Your most popular dishes, in event portions.', pick(3), 1), top.length > 3 && pkgX('p2', 'Full spread', 'A wider selection for a bigger table.', pick(5), 1.3), top.length > 5 && pkgX('p3', 'Grand spread', 'Everything we cook for events.', pick(8), 1.6)].filter(Boolean);
  const T = CATERERS.find(c => c.id === 'royal');
  return { id: 'rc:' + rid, rid, rest: true, name: name + ' Catering', init: initials(name), hue: [...rid].reduce((t, c) => t + c.charCodeAt(0), 0) % 360, tagline: 'Event food from ' + name, cuisines: [cuisine || 'Nigerian'], rating: 0, events: 0, response: '~2 hrs', area: area || 'Lagos', minGuests: ST.minGuests || 15, maxGuests: ST.maxGuests || 150, leadDays: ST.leadDays || 3, delivery: ST.delivery != null ? ST.delivery : 15000,
    kitchen: { where: 'Restaurant kitchen · ' + (area || 'Lagos'), freeFrom: [], handles: ['Shellfish', 'Nuts', 'Dairy', 'Fish', 'Gluten', 'Eggs', 'Soy', 'Sesame'], note: 'A general restaurant kitchen: any allergen may be in use. Allergy controls are set in your contract.' },
    styles: ['buffet', 'boxed'], addons: ['staff', 'equip', 'drinks'], bio: name + ' cooks for events from its own restaurant kitchen. Every event gets a written contract with your allergy rules.', badges: [], packages, reviews: [], _T: !!T };
}
/* Keep the caterer list in step with the restaurants that have catering switched on. list: [{ rid, name, area, cuisine, dishes }] */
/* An independent caterer (not a restaurant, not a chef) gets a starter listing when FoodVerse approves them: three simple packages they can
   later change with support. Allergen handling starts empty: nothing is promised until the kitchen is checked. */
const STARTER = [['Jollof rice', 2600], ['Fried rice', 2600], ['Grilled chicken', 3800], ['Beef stew', 3200], ['Garden salad', 1500], ['Moi moi', 1200], ['Peppered goat', 4200], ['Small chops', 2800]].map(([name, price]) => ({ name, price, al: [] }));
export const indCaterer = (id, name, area, cuisine, setup) => ({ ...restCaterer(id.replace(/\W/g, ''), name.replace(/ Catering$/i, ''), area, cuisine, STARTER, setup), id, rid: undefined, rest: false, name, tagline: 'Event catering by ' + name, kitchen: { where: 'Own kitchen · ' + (area || 'Lagos'), freeFrom: [], handles: ['Shellfish', 'Nuts', 'Dairy', 'Fish', 'Gluten', 'Eggs', 'Soy', 'Sesame'], note: 'Allergy controls are set in each event contract until the kitchen is inspected.' }, bio: name + ' is a verified FoodVerse caterer. Every event gets a written contract with your allergy rules.' });
export function syncIndependent(list) {
  list.forEach(x => { const e = indCaterer(x.id, x.name, x.area, x.cuisine, x.setup), i = CATERERS.findIndex(c => c.id === e.id); if (i < 0) CATERERS.push(e); else if (x.setup) CATERERS[i] = { ...e, rating: CATERERS[i].rating, reviews: CATERERS[i].reviews }; });
}
export function syncCaterers(list) {
  const want = new Set(list.map(x => 'rc:' + x.rid));
  for (let i = CATERERS.length - 1; i >= 0; i--) if (String(CATERERS[i].id).startsWith('rc:') && !want.has(CATERERS[i].id)) CATERERS.splice(i, 1);
  list.forEach(x => { const e = restCaterer(x.rid, x.name, x.area, x.cuisine, x.dishes, x.setup), i = CATERERS.findIndex(c => c.id === e.id); if (i < 0) CATERERS.push(e); else CATERERS[i] = e; });
}
