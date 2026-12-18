// Local warning so the UI does not have to wait for a server response.
const terms = [
  'chest pain', 'chest pressure', 'shortness of breath', 'difficulty breathing',
  'trouble breathing', 'cannot breathe', "can't breathe", 'cant breathe',
  'severe bleeding', 'heavy bleeding', 'stroke', 'heart attack', 'unconscious',
  'seizure', 'suicide', 'kill myself', 'overdose', 'coughing blood',
  'vomiting blood', 'slurred speech', 'paralysis',
];

export function hasEmergencyTerm(value) {
  const text = value.toLowerCase().replace(/[’‘]/g, "'").replace(/[\s-]+/g, ' ');
  return terms.some(term => text.includes(term));
}
