const Disease = require('../models/Disease');
const catalogLinks = require('../utils/catalogLinks');
const searchPattern = require('../utils/searchPattern');
const { parsePagination, paginated } = require('../utils/paginate');
const active = { isActive: { $ne: false } };
const Medicine = require('../models/Medicine');
const asyncHandler = require('../utils/asyncHandler');

/**
 * @desc    Get all medicines with filtering and pagination
 * @route   GET /api/medicines
 * @access  Public
 */
const getMedicines = async (req, res) => {
  const { search, category, type, prescriptionRequired, sort } = req.query;
  const pagination = parsePagination(req.query, { defaultLimit: 12 });
  const filter = { ...active };
  if (category && category !== 'All') filter.category = String(category);
  if (type) filter.type = String(type);
  if (['prescription', 'true'].includes(prescriptionRequired)) filter.prescriptionRequired = true;
  if (['otc', 'false'].includes(prescriptionRequired)) filter.prescriptionRequired = false;
  if (search) {
    const rx = searchPattern(String(search).trim());
    filter.$or = ['name', 'genericName', 'description', 'summary', 'uses'].map(key => ({ [key]: rx }));
  }

  const [medicines, total] = await Promise.all([
    Medicine.find(filter).select('name slug genericName summary category type description uses prescriptionRequired')
      .sort({ name: sort === 'desc' ? -1 : 1, _id: 1 })
      .skip(pagination.skip).limit(pagination.limit),
    Medicine.countDocuments(filter),
  ]);
  res.json(paginated(medicines, total, pagination));
};

/**
 * @desc    Get distinct medicine categories
 * @route   GET /api/medicines/categories
 * @access  Public
 */
const getMedicineCategories = async (req, res) => {
  const [categories, types] = await Promise.all([
    Medicine.distinct('category', active), Medicine.distinct('type', active),
  ]);
  res.json({ success: true, data: categories.sort(), types: types.sort() });
};

/**
 * @desc    Get single medicine by slug
 * @route   GET /api/medicines/:slug
 * @access  Public
 */
const getMedicineBySlug = async (req, res) => {
  const medicine = await Medicine.findOne({ slug: req.params.slug, ...active }).lean();

  if (!medicine) {
    return res.status(404).json({ success: false, message: 'Medicine not found.' });
  }

  const [conditions, alternatives] = await Promise.all([
    catalogLinks(Disease, medicine.relatedDiseases || []),
    catalogLinks(Medicine, medicine.alternatives || [], { ...active, _id: { $ne: medicine._id } }),
  ]);
  res.json({ success: true, data: { ...medicine, conditions, alternativeLinks: alternatives } });
};

module.exports = {
  getMedicines: asyncHandler(getMedicines),
  getMedicineCategories: asyncHandler(getMedicineCategories),
  getMedicineBySlug: asyncHandler(getMedicineBySlug),
};
