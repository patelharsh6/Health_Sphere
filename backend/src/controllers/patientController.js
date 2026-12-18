const Patient = require('../models/Patient');
const User = require('../models/User');
const Report = require('../models/Report');
const Appointment = require('../models/Appointment');
const { upcomingFilter } = require('../utils/appointmentTime');
const asyncHandler = require('../utils/asyncHandler');

/**
 * @desc    Get the logged-in patient's own profile
 * @route   GET /api/patients/profile
 * @access  Private (Patient)
 */
const getPatientProfile = async (req, res) => {
  const patient = await Patient.findOne({ user: req.user._id }).populate(
    'user',
    'fullName email phone avatar'
  );

  if (!patient) {
    return res.status(404).json({ success: false, message: 'Patient profile not found.' });
  }

  res.status(200).json({ success: true, data: patient });
};

/**
 * @desc    Get another patient's profile — doctors may only read patients
 *          they actually treat; admins may read anyone.
 * @route   GET /api/patients/:id      (:id is the patient's User id)
 * @access  Private (Doctor / Admin)
 */
const getPatientById = async (req, res) => {
  const patient = await Patient.findOne({ user: req.params.id }).populate(
    'user',
    'fullName email phone avatar'
  );

  if (!patient) {
    return res.status(404).json({ success: false, message: 'Patient profile not found.' });
  }

  // A doctor is only entitled to a patient they share an appointment with
  if (req.user.role === 'doctor') {
    const Appointment = require('../models/Appointment');
    const treats = await Appointment.exists({
      doctor: req.user._id,
      patient: patient.user._id,
    });

    if (!treats) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view this patient.',
      });
    }
  }

  res.status(200).json({ success: true, data: patient });
};

/**
 * @desc    Update patient profile
 * @route   PUT /api/patients/profile
 * @access  Private (Patient)
 */
const updatePatientProfile = async (req, res) => {
  const {
    dateOfBirth, gender, bloodGroup, height, weight,
    allergies, chronicConditions, emergencyContact,
  } = req.body;

  const patient = await Patient.findOne({ user: req.user._id });
  if (!patient) {
    return res.status(404).json({ success: false, message: 'Patient profile not found.' });
  }

  // Only skip a field when the client omitted it — an empty string or 0 is
  // a deliberate value, not "unchanged".
  const provided = (value) => value !== undefined;

  if (dateOfBirth) patient.dateOfBirth = dateOfBirth; // required field, never clear it
  if (gender) patient.gender = gender;                // enum with no empty member
  if (provided(bloodGroup)) patient.bloodGroup = bloodGroup;
  // The profile form sends null for a cleared numeric input
  if (provided(height)) patient.height = height === null || height === '' ? null : Number(height);
  if (provided(weight)) patient.weight = weight === null || weight === '' ? null : Number(weight);
  if (provided(allergies)) patient.allergies = allergies;
  if (provided(chronicConditions)) patient.chronicConditions = chronicConditions;
  if (provided(emergencyContact)) patient.emergencyContact = emergencyContact;

  await patient.save();

  // Also update user basic info if provided
  const { fullName, phone } = req.body;
  if (fullName || phone) {
    await User.findByIdAndUpdate(
      req.user._id,
      {
        ...(fullName && { fullName }),
        ...(phone && { phone }),
      },
      { runValidators: true }
    );
  }

  res.status(200).json({
    success: true,
    message: 'Profile updated successfully.',
    data: patient,
  });
};

/**
 * @desc    Get patient dashboard summary
 * @route   GET /api/patients/dashboard
 * @access  Private (Patient)
 */
const getDashboard = async (req, res) => {
  const patient = await Patient.findOne({ user: req.user._id });
  if (!patient) {
    return res.status(404).json({ success: false, message: 'Patient profile not found.' });
  }

  const owner = { patient: req.user._id };
  const upcoming = { ...owner, ...upcomingFilter() };
  const [recentReports, totalReports, totalAppointments, upcomingAppointments, visits, completedVisits] =
    await Promise.all([
      Report.find(owner).sort({ uploadDate: -1, _id: -1 }).limit(5)
        .select('title uploadDate status aiAnalysis.riskLevel aiAnalysis.parametersFound'),
      Report.countDocuments(owner),
      Appointment.countDocuments(owner),
      Appointment.countDocuments(upcoming),
      Appointment.find(upcoming).sort({ date: 1, time: 1 }).limit(3)
        .select('doctor reason date time status').populate('doctor', 'fullName'),
      Appointment.find({ ...owner, status: 'completed' }).sort({ date: -1, time: -1 }).limit(3)
        .select('doctor reason date time').populate('doctor', 'fullName'),
    ]);

  res.json({
    success: true,
    data: {
      patient,
      stats: { totalReports, upcomingAppointments, totalAppointments },
      recentReports,
      visits,
      completedVisits,
    },
  });
};

module.exports = {
  getPatientProfile: asyncHandler(getPatientProfile),
  getPatientById: asyncHandler(getPatientById),
  updatePatientProfile: asyncHandler(updatePatientProfile),
  getDashboard: asyncHandler(getDashboard),
};
