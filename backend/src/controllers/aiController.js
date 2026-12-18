const Medicine = require('../models/Medicine');
const catalogLinks = require('../utils/catalogLinks');
const { parsePagination, paginated } = require('../utils/paginate');
const Disease = require('../models/Disease');
const Doctor = require('../models/Doctor');
const ChatSession = require('../models/ChatSession');
const { matchSymptoms, normalize } = require('../utils/symptomMatcher');
const searchPattern = require('../utils/searchPattern');
const { processMessage, isEmergency } = require('../utils/aiEngine');
const asyncHandler = require('../utils/asyncHandler');

// ──────────────────────────────────────────────
// DISEASE CATALOG & SYMPTOM CHECKER (public)
// ──────────────────────────────────────────────

/**
 * @desc    AI Symptom Checker — match symptoms to possible diseases
 * @route   POST /api/ai/symptom-check
 * @access  Public (or Private)
 */
const symptomCheck = async (req, res) => {
  const { symptoms } = req.body;

  if (!Array.isArray(symptoms) || !symptoms.length || symptoms.length > 20 ||
      symptoms.some(s => typeof s !== 'string' || s.length > 100 || !normalize(s))) {
    return res.status(400).json({ success: false, message: 'Enter 1 to 20 symptoms, up to 100 characters each.' });
  }
  const urgent = symptoms.some(isEmergency);
  const results = urgent ? [] : await matchSymptoms(symptoms);
  res.json({
    success: true,
    isEmergency: urgent,
    disclaimer: 'This is a catalog comparison, not a medical diagnosis. A match does not estimate your likelihood of having a condition.',
    data: results.slice(0, 5),
  });
};

/**
 * @desc    Get disease details by slug
 * @route   GET /api/ai/diseases/:slug
 * @access  Public
 */
const getDiseaseBySlug = async (req, res) => {
  const disease = await Disease.findOne({ slug: req.params.slug });

  if (!disease) {
    return res.status(404).json({ success: false, message: 'Disease not found.' });
  }

  const medicineLinks = await catalogLinks(Medicine, disease.relatedMedicines, { isActive: { $ne: false } });
  res.json({ success: true, data: { ...disease.toObject(), medicineLinks } });
};

/**
 * @desc    Get all diseases (for search/reference)
 * @route   GET /api/ai/diseases
 * @access  Public
 */
const getAllDiseases = async (req, res) => {
  const { category, search, severity, sort } = req.query;
  const filter = {};
  if (category && category !== 'All') filter.category = String(category);
  if (severity) filter.severity = String(severity);
  if (search) {
    const rx = searchPattern(String(search).trim());
    filter.$or = ['name', 'description', 'symptoms', 'specialistType'].map(key => ({ [key]: rx }));
  }

  const pagination = parsePagination(req.query, { defaultLimit: 12 });
  const [data, total] = await Promise.all([
    Disease.find(filter).select('name slug description category severity specialistType symptoms')
      .sort({ name: sort === 'desc' ? -1 : 1, _id: 1 })
      .skip(pagination.skip).limit(pagination.limit),
    Disease.countDocuments(filter),
  ]);
  res.json(paginated(data, total, pagination));
};

/**
 * @desc    Get distinct disease categories
 * @route   GET /api/ai/diseases/categories
 * @access  Public
 */
const getDiseaseCategories = async (req, res) => {
  const categories = await Disease.distinct('category');
  res.status(200).json({
    success: true,
    data: categories,
  });
};

/**
 * @desc    Get doctors matching a disease's specialistType
 * @route   GET /api/ai/diseases/:slug/doctors
 * @access  Public
 */
const getDiseaseDoctors = async (req, res) => {
  const disease = await Disease.findOne({ slug: req.params.slug });

  if (!disease) {
    return res.status(404).json({ success: false, message: 'Disease not found.' });
  }


  const doctors = await Doctor.find({ specialization: disease.specialistType, isVerified: true })
    .select('user specialization experience hospital consultationFee rating totalRatings bio isVerified')
    .populate({ path: 'user', match: { isActive: true }, select: 'fullName avatar' });

  res.status(200).json({ success: true, data: doctors.filter(doc => doc.user) });
};


// ──────────────────────────────────────────────
// AI ASSISTANT CHAT (private)
// ──────────────────────────────────────────────

/**
 * @desc    Send a message to the AI assistant
 * @route   POST /api/ai/chat
 * @access  Private
 */
const chat = async (req, res) => {
  const { sessionId } = req.body;
  const message = typeof req.body.message === 'string' ? req.body.message.trim() : '';
  if (!message || message.length > 2000 || (sessionId != null &&
      (typeof sessionId !== 'string' || !/^[a-f0-9]{24}$/i.test(sessionId)))) {
    return res.status(400).json({ success: false, message: 'Enter a valid message of up to 2,000 characters and a valid conversation.' });
  }
  const session = sessionId
    ? await ChatSession.findOne({ _id: sessionId, user: req.user._id })
    : new ChatSession({ user: req.user._id, title: message.slice(0, 60) });
  if (!session) return res.status(404).json({ success: false, message: 'Session not found.' });

  const createdAt = new Date();
  const { reply, suggestions, isEmergency, source } =
    await processMessage(req.user, message, session.messages.slice(-10));
  session.messages.push(
    { sender: 'user', text: message, createdAt },
    { sender: 'ai', text: reply, suggestions, isEmergency, source }
  );
  await session.save();

  res.status(200).json({
    success: true,
    sessionId: session._id,
    source,
    reply,
    suggestions,
    isEmergency,
  });
};

/**
 * @desc    Get all chat sessions for the logged in user
 * @route   GET /api/ai/chat/sessions
 * @access  Private
 */
const getSessions = async (req, res) => {
  const sessions = await ChatSession.find({ user: req.user._id })
    .select('-messages')
    .sort({ updatedAt: -1 });
    
  res.status(200).json({ success: true, data: sessions });
};

/**
 * @desc    Get a specific chat session with full message history
 * @route   GET /api/ai/chat/:sessionId
 * @access  Private
 */
const getSession = async (req, res) => {
  const session = await ChatSession.findOne({ _id: req.params.sessionId, user: req.user._id });
  
  if (!session) {
    return res.status(404).json({ success: false, message: 'Session not found.' });
  }

  res.status(200).json({ success: true, data: session });
};

/**
 * @desc    Delete a specific chat session
 * @route   DELETE /api/ai/chat/:sessionId
 * @access  Private
 */
const deleteSession = async (req, res) => {
  const session = await ChatSession.findOneAndDelete({ _id: req.params.sessionId, user: req.user._id });
  
  if (!session) {
    return res.status(404).json({ success: false, message: 'Session not found.' });
  }

  res.status(200).json({ success: true, message: 'Session deleted successfully.' });
};


module.exports = {
  // catalog + symptom checker
  symptomCheck: asyncHandler(symptomCheck),
  getAllDiseases: asyncHandler(getAllDiseases),
  getDiseaseCategories: asyncHandler(getDiseaseCategories),
  getDiseaseBySlug: asyncHandler(getDiseaseBySlug),
  getDiseaseDoctors: asyncHandler(getDiseaseDoctors),
  // assistant chat
  chat: asyncHandler(chat),
  getSessions: asyncHandler(getSessions),
  getSession: asyncHandler(getSession),
  deleteSession: asyncHandler(deleteSession),
};
