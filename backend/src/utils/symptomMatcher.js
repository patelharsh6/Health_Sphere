const Disease = require('../models/Disease');

function normalize(text) {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

// Compare complete phrases so a partial word cannot match an unrelated symptom.
async function matchSymptoms(symptoms, { narrative = false } = {}) {
  const terms = [...new Set(symptoms.map(normalize).filter(Boolean))];
  if (!terms.length) return [];
  const diseases = await Disease.find({ 'symptoms.0': { $exists: true } })
    .select('name slug category severity specialistType symptoms').lean();
  const results = [];
  for (const entry of diseases) {
    const labels = new Map();
    for (const label of entry.symptoms) {
      if (label && normalize(label)) labels.set(normalize(label), label);
    }
    const matchedSymptoms = [];
    for (const [key, label] of labels) {
      const phrase = ' ' + key + ' ';
      if (terms.some(term => {
        const input = ' ' + term + ' ';
        return input.includes(phrase) || (!narrative && phrase.includes(input));
      })) matchedSymptoms.push(label);
    }
    if (!matchedSymptoms.length) continue;
    const { _id, name, slug, category, severity, specialistType } = entry;
    results.push({
      disease: { id: _id, name, slug, category, severity, specialistType },
      matchedSymptoms, totalSymptoms: labels.size,
      matchScore: Math.round(100 * matchedSymptoms.length / labels.size),
    });
  }
  return results.sort((a, b) => b.matchScore - a.matchScore ||
    b.matchedSymptoms.length - a.matchedSymptoms.length || a.disease.name.localeCompare(b.disease.name));
}

module.exports = { matchSymptoms, normalize };
