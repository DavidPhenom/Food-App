export const ALLERGENS = ['Gluten', 'Dairy', 'Shellfish', 'Nuts', 'Soy', 'Eggs', 'Fish', 'Sesame'];
export const EXTRAS = [['Extra sauce', 500], ['Plantain', 800], ['Extra protein', 1500]];
export const GOALS = [['High protein', 'Build and recover', 'bolt'], ['Low carb', 'Fewer sugars and starches', 'flame'], ['Balanced', 'A bit of everything', 'compass'], ['No preference', 'Just show me good food', 'heart']];

export const RESTAURANTS = [
  { id: 'royal', name: 'Royal Taste Restaurant', short: 'Royal Taste', area: 'Victoria Island', addr: '14B Walter Carrington Crescent, Victoria Island, Lagos', dist: '1.2 km', time: '25–35', rating: 4.8, reviews: 412, cuisine: 'African and tropical dishes', art: 'jollof' },
  { id: 'domino', name: 'Domino Pizza', short: 'Domino Pizza', area: 'Lekki Phase 1', addr: 'Admiralty Way, Lekki Phase 1', dist: '2.4 km', time: '25–30', rating: 4.5, reviews: 880, cuisine: 'Pizza', art: 'pizza' },
  { id: 'mamaput', name: 'Mama Put Express', short: 'Mama Put', area: 'Ikoyi', addr: 'Awolowo Road, Ikoyi', dist: '0.6 km', time: '15–25', rating: 4.5, reviews: 301, cuisine: 'Local classics', art: 'beans' },
  { id: 'terra', name: 'Terra Kulture Bistro', short: 'Terra Kulture', area: 'Victoria Island', addr: 'Tiamiyu Savage Street, Victoria Island', dist: '1.4 km', time: '20–30', rating: 4.7, reviews: 540, cuisine: 'Bowls and grills', art: 'salad' },
  { id: 'cass', name: 'Mama Cass Kitchen', short: 'Mama Cass', area: 'Victoria Island', addr: 'Bishop Aboyade Cole Street, VI', dist: '0.8 km', time: '15–25', rating: 4.6, reviews: 260, cuisine: 'Home cooking', art: 'amala' },
];

const D = (id, rest, name, cat, price, art, ready, n, tags, al, desc, rating, on = true) => ({
  id, rest, name, cat, price, art, on, ready, tags, al, desc, rating,
  ...(ready ? { kcal: n[0], protein: n[1], carbs: n[2], fat: n[3], fiber: n[4] } : {}),
});
export const DISHES = [
  D('jollof', 'royal', 'Jollof Rice & Grilled Chicken', 'Mains', 6500, 'jollof', true, [780, 38, 62, 24, 5], ['High protein'], [], 'Party-style smoky jollof with a whole grilled chicken thigh and fried plantain.', 4.6),
  D('egusi', 'royal', 'Egusi Soup with Pounded Yam', 'Mains', 7800, 'egusi', true, [1050, 33, 75, 48, 6], ['High protein'], ['Shellfish', 'Soy'], 'Hand-pounded yam with a well-stocked egusi soup, made the traditional way.', 4.8),
  D('snail', 'royal', 'Peppered Snail', 'Snacks', 7500, 'snail', false, null, [], ['Shellfish'], 'Giant snails slow-cooked in a smoky scotch bonnet and onion pepper sauce.', 4.8),
  D('akara', 'royal', 'Akara Fries & Spicy Dip', 'Snacks', 3200, 'akara', false, null, [], [], 'Crisp-cut bean fritters with a smoky pepper dip.', 4.9),
  D('moimoi', 'royal', 'Moi Moi Supreme', 'Sides', 2800, 'moimoi', true, [290, 14, 20, 12, 6], ['Plant-based'], ['Eggs', 'Fish'], 'Steamed bean pudding with egg and flaked fish.', 4.4, false),
  D('chapman', 'royal', 'Zesty Chapman Pitcher', 'Drinks', 4500, 'chapman', false, null, [], [], 'Chilled Chapman with citrus, cucumber and a hint of bitters.', 4.7),
  D('suya', 'royal', 'Beef Suya Platter', 'Grills', 7000, 'suya', true, [620, 44, 14, 38, 3], ['High protein', 'Low carb'], ['Nuts'], 'Thin-sliced beef grilled over charcoal and rolled in yaji (ground peanut spice).', 4.7),
  D('tilapia', 'royal', 'Grilled Tilapia & Plantain', 'Grills', 8200, 'tilapia', true, [590, 46, 38, 18, 4], ['High protein'], ['Fish'], 'Whole tilapia grilled with pepper sauce and ripe plantain.', 4.7),
  D('ofada', 'royal', 'Ofada Rice & Ayamase', 'Mains', 6800, 'ofada', true, [810, 29, 88, 34, 6], [], [], 'Local ofada rice with green pepper ayamase and assorted meats.', 4.5),
  D('pepper', 'royal', 'Catfish Pepper Soup', 'Mains', 6200, 'pepper', true, [380, 41, 8, 19, 2], ['High protein', 'Low carb'], ['Fish'], 'Light, aromatic pepper soup with fresh catfish and uziza.', 4.8),
  D('efo', 'royal', 'Efo Riro with Fish', 'Mains', 5900, 'efo', true, [520, 31, 22, 30, 7], ['High fibre'], ['Fish', 'Shellfish'], 'Rich spinach stew with locust beans, smoked fish and crayfish.', 4.5),
  D('plantain', 'royal', 'Plantain & Egg Sauce', 'Sides', 3800, 'plantain', true, [540, 16, 70, 22, 7], ['Vegetarian'], ['Eggs'], 'Fried ripe plantain with a spicy tomato and egg sauce.', 4.4),
  D('pizza', 'domino', 'Crispy Mushroom Pizza', 'Mains', 12000, 'pizza', true, [640, 32, 58, 28, 4], ['Vegetarian'], ['Dairy', 'Gluten'], 'Roasted mushrooms, truffle oil and pecorino on a sourdough crust.', 4.7),
  D('chpizza', 'domino', 'Grilled Chicken Pizza', 'Mains', 12500, 'pizza', true, [710, 41, 60, 30, 4], ['High protein'], ['Dairy', 'Gluten'], 'Smoked chicken, peppers and mozzarella on a thin crust.', 4.5),
  D('beans', 'mamaput', 'Mashed Beans with Sauce', 'Mains', 2500, 'beans', true, [520, 22, 58, 18, 14], ['Plant-based', 'High fibre'], [], 'Soft Ewa Agoyin with the classic dark pepper sauce.', 4.5),
  D('yam', 'mamaput', 'Boiled Yam & Egg Sauce', 'Mains', 2800, 'plantain', true, [610, 18, 92, 16, 8], ['Vegetarian'], ['Eggs'], 'Soft boiled yam with a simple tomato and egg sauce.', 4.3),
  D('power', 'terra', 'Protein Power Bowl', 'Bowls', 8900, 'power', true, [560, 48, 26, 20, 8], ['High protein'], ['Dairy'], 'Grilled chicken, quinoa, avocado and a yoghurt dressing.', 4.8),
  D('quinoa', 'terra', 'Quinoa Veggie Bowl', 'Bowls', 6900, 'quinoa', true, [430, 17, 52, 14, 11], ['Vegan', 'Plant-based'], ['Sesame'], 'Quinoa, roasted vegetables and a tahini dressing.', 4.6),
  D('amala', 'cass', 'Amala, Ewedu & Gbegiri', 'Mains', 4800, 'amala', true, [640, 22, 96, 14, 9], [], [], 'Soft amala with ewedu, gbegiri and a spoon of stew.', 4.6),
  D('csalad', 'cass', 'Grilled Chicken Salad', 'Bowls', 5200, 'salad', true, [340, 36, 12, 14, 5], ['High protein', 'Low carb'], [], 'Charred chicken over crisp greens with a lemon dressing.', 4.5),
];

const R = (n, s, t) => ({ n, s, t });
export const CHEFS = [
  { id: 'amaka', name: 'Chef Amaka Obi', init: 'AO', hue: 152, tagline: 'Allergy-safe Nigerian home cooking', cuisine: ['Nigerian', 'Allergy-safe'], rating: 4.9, jobs: 212, years: 9, response: '~15 min', area: 'Lekki, Victoria Island, Ikoyi',
    modes: ['online', 'onsite'], rate: { portion: 3500, hour: 9000 }, travel: 3000,
    bio: 'Nine years cooking for families with food allergies. Every pot is cooked from a written ingredient list, and I keep separate shellfish-free and nut-free pantries.',
    badges: [['ID verified', 'Checked Aug 2026'], ['Food handler certificate', 'Valid to Mar 2027'], ['Allergen safety trained', 'Completed Jun 2026'], ['Kitchen inspected', 'Passed Sep 2026']],
    kitchen: { where: 'Home kitchen · Lekki Phase 1', freeFrom: ['Shellfish', 'Nuts'], handles: ['Dairy', 'Gluten', 'Fish', 'Eggs', 'Soy', 'Sesame'] },
    specialties: ['Egusi without crayfish', 'Jollof rice', 'Grilled fish', 'Pepper soup', 'Allergy-safe baking'], days: [1, 2, 3, 4, 5, 6],
    reviews: [R('Tolu A.', 5, 'My son has a nut allergy and she sent photos of every label. Calm, careful, and the food was lovely.'), R('Bisi K.', 5, 'Delivered right on time and sealed properly. Exactly what we agreed.'), R('Femi O.', 4, 'Great flavour. Asked a lot of questions before cooking, which I appreciated.')] },
  { id: 'tunde', name: 'Chef Tunde Bakare', init: 'TB', hue: 28, tagline: 'Grills, suya and smoky classics', cuisine: ['Grills', 'Suya', 'Yoruba'], rating: 4.7, jobs: 164, years: 7, response: '~25 min', area: 'Ikeja, Maryland, Yaba',
    modes: ['online', 'onsite'], rate: { portion: 3000, hour: 8000 }, travel: 2500,
    bio: 'Charcoal grills and party classics. I cook from a restaurant kitchen where nuts, shellfish and dairy are all in use, so allergy jobs are best done on-site.',
    badges: [['ID verified', 'Checked Jul 2026'], ['Food handler certificate', 'Valid to Jan 2027']],
    kitchen: { where: 'Restaurant kitchen · Ikeja', freeFrom: [], handles: ['Nuts', 'Shellfish', 'Dairy', 'Fish', 'Gluten', 'Soy', 'Eggs', 'Sesame'] },
    specialties: ['Beef suya', 'Asun', 'Jollof party trays', 'Grilled fish'], days: [2, 3, 4, 5, 6, 0],
    reviews: [R('Chidi E.', 5, 'The suya was unreal. Smoke on everything.'), R('Hauwa M.', 4, 'Good value for a house party.')] },
  { id: 'zainab', name: 'Chef Zainab Musa', init: 'ZM', hue: 200, tagline: 'Northern Nigerian, halal and gluten-free', cuisine: ['Northern', 'Halal', 'Gluten-free'], rating: 4.8, jobs: 131, years: 6, response: '~20 min', area: 'Lekki, Ajah',
    modes: ['online', 'onsite'], rate: { portion: 3200, hour: 8500 }, travel: 3500,
    bio: 'Halal kitchen, no wheat flour in the house. Tuwo, miyan taushe, grilled meats and soft kunun.',
    badges: [['ID verified', 'Checked Aug 2026'], ['Food handler certificate', 'Valid to Jun 2027'], ['Allergen safety trained', 'Completed Aug 2026']],
    kitchen: { where: 'Home kitchen · Ajah', freeFrom: ['Gluten', 'Shellfish', 'Fish'], handles: ['Dairy', 'Nuts', 'Eggs', 'Sesame', 'Soy'] },
    specialties: ['Miyan taushe', 'Tuwo shinkafa', 'Suya without yaji', 'Fura da nono'], days: [1, 2, 3, 4, 5],
    reviews: [R('Amina S.', 5, 'Totally gluten-free and nothing was a compromise.'), R('Dayo L.', 5, 'Beautiful, honest cooking.')] },
  { id: 'ifeanyi', name: 'Chef Ifeanyi Eze', init: 'IE', hue: 95, tagline: 'Plant-based and high-protein meal prep', cuisine: ['Plant-based', 'Meal prep', 'High protein'], rating: 4.8, jobs: 98, years: 5, response: '~30 min', area: 'Yaba, Surulere, Ikeja',
    modes: ['online'], rate: { portion: 3800, hour: 9500 }, travel: 3000,
    bio: 'A fully plant-based kitchen. I plan macros with you, then cook and deliver ready-to-heat meals.',
    badges: [['ID verified', 'Checked Jul 2026'], ['Food handler certificate', 'Valid to Dec 2026'], ['Kitchen inspected', 'Passed Aug 2026']],
    kitchen: { where: 'Plant-based kitchen · Yaba', freeFrom: ['Shellfish', 'Fish', 'Dairy', 'Eggs'], handles: ['Nuts', 'Soy', 'Gluten', 'Sesame'] },
    specialties: ['Bean and plantain bowls', 'Tofu suya', 'Protein pancakes', 'Weekly macro-planned meals'], days: [1, 2, 3, 4, 5, 6],
    reviews: [R('Sade B.', 5, 'Hit my protein every day with zero meat.'), R('Kunle D.', 4, 'Portions are generous.')] },
  { id: 'kemi', name: 'Chef Kemi Adeyemi', init: 'KA', hue: 330, tagline: 'Private dinners and family meals at home', cuisine: ['Continental', 'Family meals', 'Private dinners'], rating: 4.6, jobs: 87, years: 8, response: '~40 min', area: 'Victoria Island, Ikoyi, Lekki',
    modes: ['onsite'], rate: { portion: 4500, hour: 12000 }, travel: 3500,
    bio: 'Quiet, discreet and tidy. I arrive alone, sign an NDA on request, and leave your kitchen cleaner than I found it.',
    badges: [['ID verified', 'Checked Jun 2026'], ['Food handler certificate', 'Valid to Feb 2027'], ['Background check', 'Cleared Jun 2026']],
    kitchen: { where: 'Cooks in your kitchen', freeFrom: [], handles: ['Dairy', 'Gluten', 'Eggs', 'Fish', 'Shellfish', 'Nuts', 'Soy', 'Sesame'] },
    specialties: ['Tasting menus', 'Roast chicken dinners', 'Seafood pasta', 'Kids party menus'], days: [4, 5, 6, 0],
    reviews: [R('Rita N.', 5, 'Invisible and perfect. She signed our NDA without fuss.'), R('Emeka U.', 4, 'Lovely evening.')] },
  { id: 'daniel', name: 'Chef Daniel Okon', init: 'DO', hue: 215, tagline: 'Seafood and coastal Efik dishes', cuisine: ['Seafood', 'Efik', 'Coastal'], rating: 4.7, jobs: 143, years: 10, response: '~20 min', area: 'Lekki, Ajah',
    modes: ['online', 'onsite'], rate: { portion: 4000, hour: 10000 }, travel: 3200,
    bio: 'Afang, edikang ikong, fresh fish and shellfish pepper soups. Shellfish is in my kitchen daily.',
    badges: [['ID verified', 'Checked Aug 2026'], ['Food handler certificate', 'Valid to Nov 2026']],
    kitchen: { where: 'Home kitchen · Ajah', freeFrom: ['Nuts', 'Dairy'], handles: ['Shellfish', 'Fish', 'Gluten', 'Eggs', 'Soy'] },
    specialties: ['Edikang ikong', 'Afang soup', 'Seafood okra', 'Grilled prawns'], days: [1, 2, 3, 4, 5, 6],
    reviews: [R('Ima E.', 5, 'The best afang I have had in Lagos.')] },
];

export const FAQS = {
  customer: [
    ['How does the match score work?', 'We compare each dish\'s nutrition and allergens with your goals and allergy list. Tap any match badge to see the breakdown.'],
    ['What if a dish contains my allergen?', 'It is flagged in red everywhere it appears. You can still order, but we warn you first. For serious allergies, hire a chef under a contract instead.'],
    ['How does Hire a chef protect me?', 'Your rules become hard clauses the chef must acknowledge one by one. Your payment sits in escrow, the chef must submit an ingredient list you approve before cooking, and any breach freezes the funds.'],
    ['How do I get a refund?', 'Cancel a food order before the restaurant accepts it for a full refund. After that, report a problem from the order page and we review it within 24 hours.'],
    ['What is the delivery code?', 'A 4-digit code shown on your tracking screen. Give it to the courier only when you have your food.'],
  ],
  restaurant: [
    ['Why is a dish missing from AI search?', 'Dishes without nutrition info are hidden from health searches. Open the dish and tap "Estimate" or enter the numbers.'],
    ['How long do I have to accept an order?', '15 minutes. After that the order is released and the customer is refunded.'],
    ['When do I get paid?', 'Every Monday for the previous week, to your payout account. Withdraw early from Payouts for a small fee.'],
    ['What does the allergy flag mean?', 'The customer told us they react to that ingredient. Please read it before you cook and pack.'],
  ],
  courier: [
    ['How is my pay calculated?', 'A base fee for distance plus any busy-zone multiplier and tips. You always see the payout before you accept.'],
    ['What if the customer is not answering?', 'Use "Report a problem" in the delivery screen. Wait 5 minutes, and support will advise.'],
    ['What is the delivery code?', 'Ask the customer for their 4-digit code and enter it to complete the delivery.'],
    ['When are my documents reviewed?', 'Within 2 business days of upload. Expired documents pause new requests.'],
  ],
  chef: [
    ['What am I agreeing to?', 'Each customer rule marked "Must follow" needs your tick before you can accept. Those rules are part of the signed contract.'],
    ['What if I cannot avoid an ingredient?', 'Decline the request or propose a change. Never accept a rule you cannot meet.'],
    ['When do I get paid?', 'Groceries are released when the customer approves your ingredient list. The rest is released when they confirm, or automatically 24 hours after delivery.'],
    ['What happens if there is an allergen breach?', 'The job stops, the funds are frozen and our team reviews within 24 hours. Your profile is paused while we do.'],
  ],
};
