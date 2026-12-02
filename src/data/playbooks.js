/* Food-safety incident playbooks: a checklist for each kind of incident. These are plain operating steps to start from.
   They are not legal advice and name no legal deadline; your food-safety adviser should review and edit them. */
export const KINDS = ['allergen', 'illness', 'hygiene', 'foreign object', 'other'];
const common = ['Take ownership of the incident and write the first note', 'Contact the customer or affected person and record what they said', 'Ask the restaurant or kitchen for its account and record it', 'Decide whether to pause the dish or the kitchen while this is checked', 'Record the decision, and who made it', 'Tell the customer what happens next'];
export const STARTING = {
  allergen: ['Check the person is safe and tell them to seek medical help if they need it', 'Record the allergen involved and what the order listing said', ...common, 'Check the kitchen’s allergen information is correct and complete'],
  illness: ['Check the person is safe and tell them to seek medical help if they need it', 'Record the food, order and time eaten', ...common, 'Check whether other recent orders from the same kitchen have similar reports'],
  hygiene: ['Record exactly what was seen, with any photos supplied', ...common, 'Ask for the kitchen’s fix and a date it will be done by', 'Plan a follow-up check'],
  'foreign object': ['Record what the object was and keep any photos supplied', ...common, 'Ask the kitchen how it will prevent a repeat'],
  other: common,
};
export const defPlaybooks = () => ({ templates: Object.fromEntries(KINDS.map(k => [k, STARTING[k].map((text, i) => ({ id: k + '-' + (i + 1), text }))])), runs: {} });
export const playbooksOf = s => s.playbooks || defPlaybooks();
export const stepsFor = (P, kind) => P.templates[KINDS.includes(kind) ? kind : 'other'] || [];
export const progress = (P, inc) => { const st = stepsFor(P, inc.kind), run = (P.runs[inc.id] || {}).done || {}; return { done: st.filter(x => run[x.id]).length, total: st.length }; };
