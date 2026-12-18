const { parsePagination, paginated } = require('../utils/paginate');
const Report = require('../models/Report');
const Patient = require('../models/Patient');
const { parseReport } = require('../utils/reportParser');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const { STORAGE_DRIVER } = require('../config/env');
const asyncHandler = require('../utils/asyncHandler');

const { readReportFile, localReportPath, UPLOADS_DIR, MAX_BYTES } = require('../utils/reportFile');

try {
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
} catch (e) {
  // Safe ignore in serverless environments
}

// Multer config for file uploads
const storage = STORAGE_DRIVER === 'cloudinary'
  ? require('../config/cloudinary').storage
  : multer.diskStorage({
      destination: (req, file, cb) => {
        cb(null, UPLOADS_DIR);
      },
      filename: (req, file, cb) => {
        const uniqueName = `${Date.now()}-${Math.round(Math.random() * 1e9)}${path.extname(file.originalname)}`;
        cb(null, uniqueName);
      },
    });

const fileFilter = (req, file, cb) => {
  const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/jpg'];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Only PDF, JPEG, and PNG files are allowed.'), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_BYTES }, // 10 MB
});

/**
 * Reference ranges are sex-specific for several parameters, and trends need the
 * previous report's numbers. Both are looked up here so uploadReport and
 * reanalyzeReport stay in sync.
 */
const priorReports = report => ({
  patient: report.patient,
  type: report.type,
  status: 'analyzed',
  'aiAnalysis.findings.0': { $exists: true },
  $or: [
    { reportDate: { $lt: report.reportDate } },
    { reportDate: report.reportDate, _id: { $lt: report._id } },
  ],
});
const newestFirst = { reportDate: -1, _id: -1 };

async function analyzeReport(report, mime = '') {
  // Only this run may finish the record. A delete or later retry invalidates it.
  const run = { _id: report._id, status: 'processing', updatedAt: report.updatedAt };
  try {
    const [profile, previous] = await Promise.all([
      Patient.findOne({ user: report.patient }).select('gender'),
      Report.findOne(priorReports(report)).sort(newestFirst).select('aiAnalysis.findings'),
    ]);
    const analysis = await parseReport(report.filePath, report.type, mime, {
      sex: profile?.gender, previousFindings: previous?.aiAnalysis?.findings || [],
    });
    await Report.updateOne(run, {
      status: 'analyzed', aiAnalysis: { ...analysis, analyzedAt: new Date() },
    });
  } catch {
    await Report.updateOne(run, { status: 'failed' })
      .catch(() => console.error('Unable to save report analysis status.'));
  }
}

/**
 * @desc    Upload a medical report
 * @route   POST /api/reports/upload
 * @access  Private (Patient)
 */
const uploadReport = async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'Please upload a file.' });
  }

  const { title, type, reportDate, labName, doctorName } = req.body;
  const analyze = req.body.analyze !== 'false';

  if (!title) {
    return res.status(400).json({ success: false, message: 'Report title is required.' });
  }

  // Create report record
  const report = await Report.create({
    patient: req.user._id,
    title,
    type: type || 'other',
    reportDate: reportDate || undefined,
    labName: labName || undefined,
    doctorName: doctorName || undefined,
    filePath: req.file.path,
    originalFileName: req.file.originalname,
    status: analyze ? 'processing' : 'uploaded',
  });

  res.status(201).json({
    success: true,
    message: analyze ? 'Analysis started.' : 'Report saved.',
    data: report,
  });

  if (analyze) void analyzeReport(report, req.file.mimetype);
};

/**
 * @desc    Get all reports for logged-in patient
 * @route   GET /api/reports
 * @access  Private (Patient)
 */
const getMyReports = async (req, res) => {
  const pagination = parsePagination(req.query);
  const filter = { patient: req.user._id };
  if (req.query.type) filter.type = req.query.type;
  const [total, reports] = await Promise.all([
    Report.countDocuments(filter),
    Report.find(filter).sort({ uploadDate: -1, _id: -1 }).skip(pagination.skip).limit(pagination.limit),
  ]);
  res.json(paginated(reports, total, pagination));
};

/**
 * Decide whether a user may read a report.
 * Owner and admin always may; a doctor only if they treat the patient.
 * @param {Object} report - Report document (patient may be populated)
 * @param {Object} user - req.user
 * @returns {Promise<boolean>}
 */
const canAccessReport = async (report, user) => {
  if (!report.patient) return false;
  const patientId = report.patient._id ? report.patient._id.toString() : report.patient.toString();

  if (patientId === user._id.toString()) return true;
  if (user.role === 'admin') return true;

  if (user.role === 'doctor') {
    const Appointment = require('../models/Appointment');
    return Boolean(await Appointment.exists({ doctor: user._id, patient: patientId, status: { $in: ['confirmed', 'completed'] } }));
  }

  return false;
};

/**
 * @desc    Get single report with analysis
 * @route   GET /api/reports/:id
 * @access  Private (owner / treating doctor / admin)
 */
const getReportById = async (req, res) => {
  const report = await Report.findById(req.params.id)
    .populate('patient', 'fullName email')
    .populate('doctorReview.reviewedBy', 'fullName');

  if (!report) {
    return res.status(404).json({ success: false, message: 'Report not found.' });
  }

  if (!(await canAccessReport(report, req.user))) {
    return res.status(403).json({ success: false, message: 'Not authorized.' });
  }

  res.status(200).json({ success: true, data: report });
};

/**
 * @desc    Stream the stored report file (replaces the old public /uploads mount)
 * @route   GET /api/reports/:id/file
 * @access  Private (owner / treating doctor / admin)
 */
const getReportFile = async (req, res) => {
  const report = await Report.findById(req.params.id);

  if (!report) {
    return res.status(404).json({ success: false, message: 'Report not found.' });
  }

  if (!(await canAccessReport(report, req.user))) {
    return res.status(403).json({ success: false, message: 'Not authorized.' });
  }

  try {
    const file = await readReportFile(report.filePath);
    res.set('Cache-Control', 'private, no-store');
    res.attachment(report.originalFileName || path.basename(report.filePath));
    res.type(path.extname(report.filePath)).send(file);
  } catch (error) {
    if (error.code === 'ENOENT') {
      return res.status(404).json({ success: false, message: 'File is no longer available.' });
    }
    res.status(502).json({ success: false, message: 'Could not retrieve this report.' });
  }
};

/**
 * @desc    Doctor reviews a report
 * @route   PUT /api/reports/:id/review
 * @access  Private (Doctor)
 */
const reviewReport = async (req, res) => {
  const { comments } = req.body;

  const report = await Report.findById(req.params.id);
  if (!report) {
    return res.status(404).json({ success: false, message: 'Report not found.' });
  }

  if (!(await canAccessReport(report, req.user))) {
    return res.status(403).json({ success: false, message: 'Not authorized.' });
  }
  const reviewed = await Report.findOneAndUpdate({
    _id: report._id,
    status: { $ne: 'processing' },
    $or: [{ 'doctorReview.reviewedBy': null }, { 'doctorReview.reviewedBy': req.user._id }],
  }, {
    doctorReview: { reviewedBy: req.user._id, comments, reviewedAt: new Date() },
  }, { new: true });
  if (!reviewed) return res.status(409).json({ success: false, message: 'Report changed. Refresh before reviewing.' });

  res.status(200).json({
    success: true,
    message: 'Report reviewed successfully.',
    data: reviewed,
  });
};

/**
 * @desc    Delete a report
 * @route   DELETE /api/reports/:id
 * @access  Private (Owner)
 */
const deleteReport = async (req, res) => {
  const report = await Report.findById(req.params.id);
  if (!report) return res.status(404).json({ success: false, message: 'Report not found.' });

  if (report.patient.toString() !== req.user._id.toString()) {
    return res.status(403).json({ success: false, message: 'Not authorized.' });
  }

  if (report.filePath.startsWith('http')) {
    const { cloudReportId } = require('../utils/reportFile');
    const publicId = cloudReportId(report.filePath);
    const { cloudinary } = require('../config/cloudinary');
    const { result } = await cloudinary.uploader.destroy(publicId, { invalidate: true });
    if (!['ok', 'not found'].includes(result)) {
      return res.status(502).json({ success: false, message: 'Could not remove the stored report.' });
    }
  } else {
    const absolutePath = localReportPath(report.filePath);
    if (fs.existsSync(absolutePath)) {
      fs.unlinkSync(absolutePath);
    }
  }

  await report.deleteOne();

  res.status(200).json({ success: true, message: 'Report deleted successfully.' });
};

/**
 * @desc    Reanalyze a report
 * @route   POST /api/reports/:id/reanalyze
 * @access  Private (Owner)
 */
const reanalyzeReport = async (req, res) => {
  const report = await Report.findById(req.params.id);
  if (!report) return res.status(404).json({ success: false, message: 'Report not found.' });

  if (report.patient.toString() !== req.user._id.toString()) {
    return res.status(403).json({ success: false, message: 'Not authorized.' });
  }

  const started = await Report.findOneAndUpdate({
    _id: report._id, patient: req.user._id,
    $or: [{ status: { $ne: 'processing' } }, { updatedAt: { $lt: new Date(Date.now() - 300000) } }],
  }, { status: 'processing' }, { new: true });
  if (!started) return res.status(409).json({ success: false, message: 'Analysis already in progress.' });
  res.json({ success: true, message: 'Analysis started.', data: started });
  void analyzeReport(started);
};

/**
 * @desc    Get report trends
 * @route   GET /api/reports/:id/trends
 * @access  Private (Owner)
 */
const getReportTrends = async (req, res) => {
  const report = await Report.findById(req.params.id);
  if (!report) return res.status(404).json({ success: false, message: 'Report not found.' });

  if (report.patient.toString() !== req.user._id.toString()) {
    return res.status(403).json({ success: false, message: 'Not authorized.' });
  }

  const history = await Report.find(priorReports(report)).sort(newestFirst).limit(4)
    .select('reportDate title aiAnalysis.findings');
  const data = history.reverse();
  if (report.status === 'analyzed') data.push({
    _id: report._id, reportDate: report.reportDate, title: report.title,
    aiAnalysis: { findings: report.aiAnalysis.findings },
  });
  res.json({ success: true, data });
};

/**
 * @desc    Get reports pending review
 * @route   GET /api/reports/pending-review
 * @access  Private (Doctor)
 */
const getPendingReviews = async (req, res) => {
  // Basic implementation: find reports without doctor review for doctor's patients
  const Appointment = require('../models/Appointment');
  const appointments = await Appointment.find({ doctor: req.user._id, status: { $in: ['confirmed', 'completed'] } }).select('patient');
  const patientIds = [...new Set(appointments.map(a => a.patient.toString()))];

  const reports = await Report.find({
    patient: { $in: patientIds },
    'doctorReview.reviewedBy': null,
    status: { $ne: 'processing' },
  }).select('patient title reportDate status').sort(newestFirst).populate('patient', 'fullName');

  res.status(200).json({ success: true, data: reports });
};

module.exports = {
  // multer instance, not a handler — must not be wrapped.
  upload,
  uploadReport: asyncHandler(uploadReport),
  getMyReports: asyncHandler(getMyReports),
  getReportById: asyncHandler(getReportById),
  getReportFile: asyncHandler(getReportFile),
  reviewReport: asyncHandler(reviewReport),
  deleteReport: asyncHandler(deleteReport),
  reanalyzeReport: asyncHandler(reanalyzeReport),
  getReportTrends: asyncHandler(getReportTrends),
  getPendingReviews: asyncHandler(getPendingReviews),
};
