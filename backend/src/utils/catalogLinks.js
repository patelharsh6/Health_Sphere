const { slugify } = require('./slugify');

// Older entries store a display name, newer entries a slug. Only link
// records still present in the public catalog.
module.exports = async function catalogLinks(Model, values, filter = {}) {
  const terms = [...new Set(values.filter(Boolean))];
  if (!terms.length) return [];
  const records = await Model.find({
    ...filter,
    $or: [{ slug: { $in: terms.map(slugify) } }, { name: { $in: terms } }],
  }).select('name slug -_id').lean();
  const links = new Map();
  for (const term of terms) {
    const record = records.find(r => r.name === term) || records.find(r => r.slug === slugify(term));
    if (record?.slug) links.set(record.slug, record);
  }
  return [...links.values()];
};
