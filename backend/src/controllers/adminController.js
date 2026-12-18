const User = require('../models/User');
const Doctor = require('../models/Doctor');
const Patient = require('../models/Patient');
const { parsePagination, paginated } = require('../utils/paginate');
const { clinicNow } = require('../utils/appointmentTime');
const DoctorPatientLink = require('../models/DoctorPatientLink');
const searchPattern = require('../utils/searchPattern');

async function sendPage(req, res, query) {
  const pagination = parsePagination(req.query, { defaultLimit: 20 });
  const [count, data] = await Promise.all([
    query.model.countDocuments(query.getFilter()),
    query.skip(pagination.skip).limit(pagination.limit),
  ]);
  res.json(paginated(data, count, pagination));
}
const Appointment = require('../models/Appointment');
const Report = require('../models/Report');
const Disease = require('../models/Disease');
const Medicine = require('../models/Medicine');
const asyncHandler = require('../utils/asyncHandler');

/**
 * @desc    Get dashboard statistics
 * @route   GET /api/admin/stats
 * @access  Private/Admin
 */
const getStats = async (req, res) => {
  const { date } = clinicNow();
  const [totalUsers, totalPatients, totalDoctors, verifiedDoctors, pendingDoctors, suspended,
    appointmentsByStatus, todayCount, totalReports, totalDiseases, totalMedicines] = await Promise.all([
    User.countDocuments(), User.countDocuments({ role: 'patient' }), User.countDocuments({ role: 'doctor' }),
    Doctor.countDocuments({ isVerified: true }), Doctor.countDocuments({ isVerified: false }),
    User.countDocuments({ isActive: false }),
    Appointment.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Appointment.countDocuments({ date: new Date(date) }),
    Report.countDocuments(), Disease.countDocuments(), Medicine.countDocuments(),
  ]);

  res.status(200).json({
    success: true,
    data: {
      users: {
        total: totalUsers,
        patients: totalPatients,
        doctors: totalDoctors,
        verifiedDoctors, pendingDoctors, suspended
      },
      today: { date, count: todayCount },
      appointments: appointmentsByStatus.reduce((acc, curr) => {
        acc[curr._id] = curr.count;
        return acc;
      }, {}),
      content: {
        reports: totalReports,
        diseases: totalDiseases,
        medicines: totalMedicines
      }
    }
  });
};

/**
 * @desc    Get all users (excluding passwords)
 * @route   GET /api/admin/users
 * @access  Private/Admin
 */
const getUsers = async (req, res) => {
  const { role, status, search } = req.query;
  const filter = {};
  if (['patient', 'doctor', 'admin'].includes(role)) filter.role = role;
  if (['active', 'suspended'].includes(status)) filter.isActive = status === 'active';
  if (search) {
    const pattern = searchPattern(search);
    filter.$or = [{ fullName: pattern }, { email: pattern }, { phone: pattern }];
  }
  await sendPage(req, res, User.find(filter).select('fullName email phone avatar createdAt role isActive')
    .sort({ createdAt: -1, _id: -1 }));
};

/**
 * @desc    Activate or deactivate user
 * @route   PUT /api/admin/users/:id/status
 * @access  Private/Admin
 */
const updateUserStatus = async (req, res) => {
  const { isActive } = req.body;
  
  // Don't let admin deactivate themselves
  if (req.params.id === req.user._id.toString()) {
    return res.status(400).json({ success: false, message: 'You cannot deactivate your own account.' });
  }

  const user = await User.findById(req.params.id);
  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found' });
  }

  if (typeof isActive !== 'boolean' || user.role === 'admin') {
    return res.status(400).json({ success: false, message: 'Invalid account status change.' });
  }
  user.isActive = isActive;
  await user.save();

  res.status(200).json({ success: true, message: `User ${isActive ? 'activated' : 'deactivated'} successfully.` });
};

/**
 * @desc    Delete a user completely
 * @route   DELETE /api/admin/users/:id
 * @access  Private/Admin
 */
const deleteUser = async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ success: false, message: 'User not found' });

  if (user.role === 'admin') {
    return res.status(400).json({ success: false, message: 'Cannot delete admin accounts directly.' });
  }

  const linked = { $or: [{ patient: user._id }, { doctor: user._id }] };
  const records = await Promise.all([
    Appointment.exists(linked), DoctorPatientLink.exists(linked),
    Report.exists({ $or: [{ patient: user._id }, { 'doctorReview.reviewedBy': user._id }] }),
  ]);
  if (records.some(Boolean)) {
    return res.status(409).json({ success: false, message: 'This account has linked records. Deactivate it instead.' });
  }

  // Delete associated profile
  if (user.role === 'patient') {
    await Patient.findOneAndDelete({ user: user._id });
  } else if (user.role === 'doctor') {
    await Doctor.findOneAndDelete({ user: user._id });
  }

  await User.findByIdAndDelete(user._id);

  res.status(200).json({ success: true, message: 'User deleted completely.' });
};

/**
 * @desc    Get doctors pending verification
 * @route   GET /api/admin/doctors/pending
 * @access  Private/Admin
 */
const getPendingDoctors = async (req, res) => {
  const pendingDoctors = await Doctor.find({ isVerified: false })
    .populate('user', 'fullName email phone isActive')
    .sort({ createdAt: -1 });
  res.status(200).json({ success: true, data: pendingDoctors });
};

/**
 * @desc    Verify a doctor's medical license
 * @route   PUT /api/admin/doctors/:id/verify
 * @access  Private/Admin
 */
const verifyDoctor = async (req, res) => {
  const doctor = await Doctor.findById(req.params.id);
  if (!doctor) return res.status(404).json({ success: false, message: 'Doctor not found' });

  if (!await User.exists({ _id: doctor.user, isActive: true, role: 'doctor' })) {
    return res.status(409).json({ success: false, message: 'An active doctor account is required.' });
  }
  doctor.isVerified = true;
  await doctor.save();

  res.status(200).json({ success: true, message: 'Doctor verified successfully.' });
};

/**
 * @desc    Get all appointments across platform
 * @route   GET /api/admin/appointments
 * @access  Private/Admin
 */
const getAppointments = async (req, res) => {
  const { status, date, search } = req.query;
  const filter = {};
  if (Appointment.schema.path('status').enumValues.includes(status)) filter.status = status;
  if (date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date) {
      return res.status(400).json({ success: false, message: 'Invalid appointment date.' });
    }
    filter.date = new Date(date);
  }
  if (search) {
    const ids = await User.find({ fullName: searchPattern(search) }).distinct('_id');
    filter.$or = [{ patient: { $in: ids } }, { doctor: { $in: ids } }];
  }
  await sendPage(req, res, Appointment.find(filter).select('patient doctor date time status')
    .populate('patient', 'fullName').populate('doctor', 'fullName')
    .sort({ date: -1, time: 1, _id: 1 }));
};

// ------------------------------------------------------------------
// CONTENT MANAGEMENT (Basic CRUD for Diseases & Medicines)
// ------------------------------------------------------------------

const getDiseases = async (req, res) => {
  const diseases = await Disease.find().sort({ name: 1 });
  res.status(200).json({ success: true, data: diseases, categories: Disease.schema.path('category').enumValues });
};

const deleteDisease = async (req, res) => {
  await Disease.findByIdAndDelete(req.params.id);
  res.status(200).json({ success: true, message: 'Disease deleted' });
};

const createDisease = async (req, res) => {
  const disease = await Disease.create(req.body);
  res.status(201).json({ success: true, data: disease });
};

const getMedicines = async (req, res) => {
  const medicines = await Medicine.find().sort({ name: 1 });
  res.status(200).json({ success: true, data: medicines, categories: Medicine.schema.path('category').enumValues, types: Medicine.schema.path('type').enumValues });
};

const deleteMedicine = async (req, res) => {
  await Medicine.findByIdAndDelete(req.params.id);
  res.status(200).json({ success: true, message: 'Medicine deleted' });
};

const createMedicine = async (req, res) => {
  const medicine = await Medicine.create(req.body);
  res.status(201).json({ success: true, data: medicine });
};

module.exports = {
  getStats: asyncHandler(getStats),
  getUsers: asyncHandler(getUsers),
  updateUserStatus: asyncHandler(updateUserStatus),
  deleteUser: asyncHandler(deleteUser),
  getPendingDoctors: asyncHandler(getPendingDoctors),
  verifyDoctor: asyncHandler(verifyDoctor),
  getAppointments: asyncHandler(getAppointments),
  getDiseases: asyncHandler(getDiseases),
  deleteDisease: asyncHandler(deleteDisease),
  createDisease: asyncHandler(createDisease),
  getMedicines: asyncHandler(getMedicines),
  deleteMedicine: asyncHandler(deleteMedicine),
  createMedicine: asyncHandler(createMedicine),
};
