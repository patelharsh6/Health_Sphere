const Patient = require('../models/Patient');
const searchPattern = require('../utils/searchPattern');
const { slotStart, upcomingFilter, clinicNow } = require('../utils/appointmentTime');
const Doctor = require('../models/Doctor');
const { parsePagination, paginated } = require('../utils/paginate');
const User = require('../models/User');
const Appointment = require('../models/Appointment');
const DoctorPatientLink = require('../models/DoctorPatientLink');
const asyncHandler = require('../utils/asyncHandler');

/**
 * @desc    Get all doctors (with optional filters)
 * @route   GET /api/doctors
 * @access  Public
 */
const validDate = date => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
  Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;

// Filter before pagination so a fully booked doctor never occupies a result slot.
function openingsOn(date) {
  const day = new Date(date);
  const weekday = day.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
  const now = clinicNow();
  const after = date === now.date ? now.time : '';
  return [
    { $match: {
      weeklySchedule: { $elemMatch: { day: weekday, enabled: true } },
      blockedDates: { $not: { $elemMatch: { $gte: day, $lt: new Date(day.getTime() + 86400000) } } },
    } },
    { $lookup: {
      from: 'appointments', localField: 'user._id', foreignField: 'doctor', as: 'booked',
      pipeline: [
        { $match: { date: day, status: { $in: ['pending', 'confirmed'] } } },
        { $project: { time: 1, _id: 0 } },
      ],
    } },
    { $set: { schedule: { $first: { $filter: {
      input: '$weeklySchedule', as: 'entry', cond: { $eq: ['$$entry.day', weekday] },
    } } } } },
    { $set: { openings: { $filter: {
      input: { $setDifference: [{ $ifNull: ['$schedule.slots', []] }, '$booked.time'] },
      as: 'time', cond: { $gt: ['$$time', after] },
    } } } },
    { $match: { 'openings.0': { $exists: true } } },
    { $unset: ['booked', 'schedule'] },
  ];
}

const getAllDoctors = async (req, res) => {
  const { specialization, search, date, maxFee, sort } = req.query;
  if (date && (!validDate(date) || date < clinicNow().date)) {
    return res.status(400).json({ success: false, message: 'Select today or a future date.' });
  }
  const { page, limit, skip } = parsePagination(req.query);

  const match = { isVerified: true };
  if (specialization && specialization !== 'All') {
    match.specialization = specialization;
  }

  if (maxFee != null && maxFee !== '') {
    if (typeof maxFee !== 'string' || !/^\d{1,8}$/.test(maxFee)) {
      return res.status(400).json({ success: false, message: 'Enter a valid maximum fee.' });
    }
    match.consultationFee = { $lte: Number(maxFee) };
  }
  const order = sort === 'fee' ? { consultationFee: 1, _id: 1 }
    : sort === 'experience' ? { experience: -1, _id: 1 } : { rating: -1, _id: 1 };

  // Search spans the doctor's own fields AND the linked User's name, so it has
  // to run after a $lookup. Doing it in memory (the previous approach) meant
  // loading every verified doctor on every search, and the search branch
  // returned `count` with no `page`/`pages`, which broke the client pager.
  const pipeline = [
    { $match: match },
    {
      $lookup: {
        from: 'users',
        localField: 'user',
        foreignField: '_id',
        as: 'user',
        pipeline: [{ $match: { isActive: true } }, { $project: { fullName: 1, avatar: 1 } }],
      },
    },
    // Doctors whose User was deleted are skipped rather than crashing on
    // `doc.user.fullName`, which is what the in-memory filter used to do.
    { $unwind: { path: '$user', preserveNullAndEmptyArrays: false } },
  ];

  if (search) {
    // Escaped so a stray "(" or "*" in the query cannot throw or alter the regex.
    const rx = searchPattern(String(search).trim());
    pipeline.push({ $match: { $or: [{ 'user.fullName': rx }, { hospital: rx }, { specialization: rx }] } });
  }

  if (date) pipeline.push(...openingsOn(date));
  pipeline.push({ $project: {
    user: 1, specialization: 1, hospital: 1, experience: 1, consultationFee: 1,
    rating: 1, totalRatings: 1, bio: 1, weeklySchedule: 1, openings: 1, isVerified: 1,
  } });

  // $facet gets the page and the total in a single round trip.
  pipeline.push({
    $facet: {
      data: [{ $sort: order }, { $skip: skip }, { $limit: limit }],
      total: [{ $count: 'value' }],
    },
  });

  const [result] = await Doctor.aggregate(pipeline);
  const total = result?.total?.[0]?.value || 0;

  const doctors = result?.data || [];
  for (const doctor of doctors) doctor.openings?.sort();
  res.json(paginated(doctors, total, { page, limit }));
};

/**
 * @desc    Get single doctor by ID
 * @route   GET /api/doctors/:id
 * @access  Public
 */
const getDoctorById = async (req, res) => {
  const doctor = await Doctor.findOne({ _id: req.params.id, isVerified: true })
    .select('user specialization hospital experience consultationFee rating totalRatings bio weeklySchedule isVerified')
    .populate({ path: 'user', match: { isActive: true }, select: 'fullName avatar' });

  if (!doctor?.user) {
    return res.status(404).json({ success: false, message: 'Doctor not found.' });
  }

  res.status(200).json({ success: true, data: doctor });
};

/**
 * @desc    Update doctor profile
 * @route   PUT /api/doctors/profile
 * @access  Private (Doctor)
 */
const updateDoctorProfile = async (req, res) => {
  const {
    specialization, experience, hospital,
    consultationFee, bio, weeklySchedule, slotDuration, blockedDates,
  } = req.body;

  const doctor = await Doctor.findOne({ user: req.user._id });
  if (!doctor) {
    return res.status(404).json({ success: false, message: 'Doctor profile not found.' });
  }

  // 0 is a legitimate value for the numeric fields, so test against
  // undefined rather than falsiness. The profile form sends null for a
  // cleared number — leave the stored value alone in that case, since
  // consultationFee feeds Appointment.consultationFee (a required field).
  const hasNumber = (value) => value !== undefined && value !== null && value !== '';

  if (specialization) doctor.specialization = specialization;
  if (hasNumber(experience)) doctor.experience = Number(experience);
  if (hospital) doctor.hospital = hospital;
  if (hasNumber(consultationFee)) doctor.consultationFee = Number(consultationFee);
  if (bio !== undefined) doctor.bio = bio;
  if (weeklySchedule !== undefined) doctor.weeklySchedule = weeklySchedule;
  if (slotDuration !== undefined) doctor.slotDuration = slotDuration;
  if (blockedDates !== undefined) doctor.blockedDates = blockedDates;

  await doctor.save();

  // Update user basic info if provided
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
    message: 'Doctor profile updated.',
    data: doctor,
  });
};

/**
 * @desc    Get available time slots for a doctor on a given date
 * @route   GET /api/doctors/:id/slots?date=YYYY-MM-DD
 * @access  Public
 */
const getAvailableSlots = async (req, res) => {
  const { date } = req.query;
  if (!validDate(date)) {
    return res.status(400).json({ success: false, message: 'Date is required.' });
  }

  const doctor = await Doctor.findById(req.params.id);
  if (!doctor?.isVerified || !await User.exists({ _id: doctor.user, isActive: true })) {
    return res.status(404).json({ success: false, message: 'Doctor not found.' });
  }

  // Get the day of week for the requested date
  const dayOfWeek = new Date(date).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
  const daySchedule = doctor.weeklySchedule?.find((s) => s.day === dayOfWeek);

  // Check if date is blocked
  const isBlocked = doctor.blockedDates?.some(blockedDate => 
    new Date(blockedDate).toISOString().split('T')[0] === new Date(date).toISOString().split('T')[0]
  );

  if (isBlocked || !daySchedule || !daySchedule.enabled || !daySchedule.slots || daySchedule.slots.length === 0) {
    return res.status(200).json({
      success: true,
      message: 'Doctor is not available on this day.',
      data: [],
    });
  }

  const slots = daySchedule.slots.map(timeStr => ({ time: timeStr, available: slotStart(date, timeStr) > new Date() }));

  // Check existing appointments and mark booked slots as unavailable
  const dayStart = new Date(date);
  const dayEnd = new Date(date);
  dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);

  const bookedAppointments = await Appointment.find({
    doctor: doctor.user,
    date: { $gte: dayStart, $lt: dayEnd },
    status: { $in: ['pending', 'confirmed'] },
  });

  const bookedTimes = bookedAppointments.map((a) => a.time);
  slots.forEach((slot) => {
    if (bookedTimes.includes(slot.time)) {
      slot.available = false;
    }
  });

  res.status(200).json({ success: true, data: slots });
};

/**
 * @desc    Get doctor dashboard stats
 * @route   GET /api/doctors/dashboard
 * @access  Private (Doctor)
 */
const getDoctorDashboard = async (req, res) => {
  const today = new Date(clinicNow().date);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const nextWeek = new Date(today);
  nextWeek.setDate(nextWeek.getDate() + 7);

  // Today's appointments
  const todayAppointments = await Appointment.countDocuments({
    doctor: req.user._id,
    date: { $gte: today, $lt: tomorrow },
    status: { $in: ['pending', 'confirmed'] },
  });

  // Week's appointments
  const weekAppointments = await Appointment.countDocuments({
    doctor: req.user._id,
    date: { $gte: today, $lt: nextWeek },
    status: { $in: ['pending', 'confirmed'] },
  });

  // Unique patients
  const uniquePatients = await DoctorPatientLink.countDocuments({ doctor: req.user._id });

  res.status(200).json({
    success: true,
    data: {
      todayAppointments,
      weekAppointments,
      uniquePatients,
    },
  });
};

/**
 * @desc    Get doctor schedule
 * @route   GET /api/doctors/schedule
 * @access  Private (Doctor)
 */
const getDoctorSchedule = async (req, res) => {
  const doctor = await Doctor.findOne({ user: req.user._id });
  if (!doctor) {
    return res.status(404).json({ success: false, message: 'Doctor not found.' });
  }

  // Convert array to the object format frontend expects
  const scheduleObj = {};
  const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  
  DAYS.forEach(day => {
    const daySchedule = doctor.weeklySchedule?.find(s => s.day === day);
    if (daySchedule) {
      scheduleObj[day] = { enabled: daySchedule.enabled, slots: daySchedule.slots };
    } else {
      scheduleObj[day] = { enabled: false, slots: [] };
    }
  });

  res.status(200).json({ success: true, data: scheduleObj });
};

/**
 * @desc    Save doctor schedule
 * @route   PUT /api/doctors/schedule
 * @access  Private (Doctor)
 */
const saveDoctorSchedule = async (req, res) => {
  const scheduleObj = req.body; // expected: { Monday: { enabled: true, slots: [] }, ... }
  
  const doctor = await Doctor.findOne({ user: req.user._id });
  if (!doctor) {
    return res.status(404).json({ success: false, message: 'Doctor not found.' });
  }

  const days = Doctor.schema.path('weeklySchedule.day').enumValues;
  if (!scheduleObj || Array.isArray(scheduleObj) || !Object.keys(scheduleObj).length ||
      Object.entries(scheduleObj).some(([day, value]) => !days.includes(day) ||
        typeof value?.enabled !== 'boolean' || !Array.isArray(value.slots) ||
        value.slots.some(time => typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)))) {
    return res.status(400).json({ success: false, message: 'Invalid weekday or slot. Use HH:mm.' });
  }
  for (const [day, value] of Object.entries(scheduleObj)) {
    const slots = [...new Set(value.slots)].sort();
    const current = doctor.weeklySchedule.find(entry => entry.day === day);
    if (current) Object.assign(current, { enabled: value.enabled, slots });
    else doctor.weeklySchedule.push({ day, enabled: value.enabled, slots });
  }
  await doctor.save();

  res.status(200).json({ success: true, message: 'Schedule saved successfully.' });
};

/**
 * @desc    Get upcoming appointments for right rail
 * @route   GET /api/doctors/appointments/upcoming
 * @access  Private (Doctor)
 */
const getUpcomingAppointments = async (req, res) => {
  const today = new Date(clinicNow().date);
  const appointments = await Appointment.find({
    doctor: req.user._id,
    ...upcomingFilter(),
  })
    .populate('patient', 'fullName')
    .sort({ date: 1, time: 1 })
    .limit(10);

  const formatted = appointments.map(apt => {
    const aptDate = new Date(apt.date);
    let dateStr = aptDate.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
    if (aptDate.getTime() === today.getTime()) dateStr = 'Today';
    else if (aptDate.getTime() === today.getTime() + 86400000) dateStr = 'Tomorrow';

    return {
      id: apt._id,
      patient: apt.patient?.fullName || 'Unavailable patient',
      time: apt.time,
      date: dateStr,
      reason: apt.reason,
      status: apt.status,
    };
  });

  res.status(200).json({ success: true, data: formatted });
};

/**
 * @desc    Get doctor's patients
 * @route   GET /api/doctors/patients
 * @access  Private (Doctor)
 */
const getDoctorPatients = async (req, res) => {
  const { search, status } = req.query;
  const pagination = parsePagination(req.query, { defaultLimit: 20 });
  const base = { doctor: req.user._id };
  const filter = { ...base };
  if (status && status !== 'All') filter.status = status;
  if (search) {
    const pattern = searchPattern(search);
    const ids = await User.find({ role: 'patient', fullName: pattern }).distinct('_id');
    filter.$or = [{ patient: { $in: ids } }, { primaryCondition: pattern }];
  }
  const [count, total, active, links] = await Promise.all([
    DoctorPatientLink.countDocuments(filter), DoctorPatientLink.countDocuments(base),
    DoctorPatientLink.countDocuments({ ...base, status: 'Active' }),
    DoctorPatientLink.find(filter).sort({ updatedAt: -1, _id: -1 })
      .skip(pagination.skip).limit(pagination.limit).populate('patient', 'fullName email phone'),
  ]);
  const ids = links.map(link => link.patient?._id).filter(Boolean);
  const [profiles, visits] = await Promise.all([
    Patient.find({ user: { $in: ids } }).select('user gender dateOfBirth'),
    Appointment.aggregate([
      { $match: { ...base, patient: { $in: ids }, status: 'completed' } },
      { $group: { _id: '$patient', lastVisit: { $max: '$date' } } },
    ]),
  ]);
  const demographics = new Map(profiles.map(p => [String(p.user), p]));
  const dates = new Map(visits.map(v => [String(v._id), v.lastVisit]));
  const data = links.filter(link => link.patient).map(link => {
    const id = String(link.patient._id);
    const profile = demographics.get(id);
    return {
      ...link.patient.toObject(), age: profile?.age, gender: profile?.gender,
      lastVisit: dates.get(id) || null, condition: link.primaryCondition,
      status: link.status, linkId: link._id,
    };
  });
  res.json({ ...paginated(data, count, pagination), total, active });
};

/**
 * @desc    Get doctor's patient by ID
 * @route   GET /api/doctors/patients/:patientId
 * @access  Private (Doctor)
 */
const getDoctorPatientById = async (req, res) => {
  const link = await DoctorPatientLink.findOne({ doctor: req.user._id, patient: req.params.patientId })
    .populate('patient', 'fullName email phone age gender');
    
  if (!link) {
    return res.status(404).json({ success: false, message: 'Patient not found in your roster.' });
  }

  const appointments = await Appointment.find({ doctor: req.user._id, patient: req.params.patientId })
    .sort({ date: -1 });

  res.status(200).json({
    success: true,
    data: {
      profile: link.patient,
      status: link.status,
      condition: link.primaryCondition,
      notes: link.notes,
      appointments
    }
  });
};

/**
 * @desc    Update doctor's patient status
 * @route   PUT /api/doctors/patients/:patientId/status
 * @access  Private (Doctor)
 */
const updateDoctorPatientStatus = async (req, res) => {
  const { status, primaryCondition, notes } = req.body;
  const link = await DoctorPatientLink.findOne({ doctor: req.user._id, patient: req.params.patientId });

  if (!link) {
    return res.status(404).json({ success: false, message: 'Patient link not found.' });
  }

  if (status) link.status = status;
  if (primaryCondition !== undefined) link.primaryCondition = primaryCondition;
  if (notes !== undefined) link.notes = notes;

  await link.save();
  res.status(200).json({ success: true, message: 'Patient status updated.', data: link });
};

module.exports = {
  getAllDoctors: asyncHandler(getAllDoctors),
  getDoctorById: asyncHandler(getDoctorById),
  updateDoctorProfile: asyncHandler(updateDoctorProfile),
  getAvailableSlots: asyncHandler(getAvailableSlots),
  getDoctorDashboard: asyncHandler(getDoctorDashboard),
  getDoctorSchedule: asyncHandler(getDoctorSchedule),
  saveDoctorSchedule: asyncHandler(saveDoctorSchedule),
  getUpcomingAppointments: asyncHandler(getUpcomingAppointments),
  getDoctorPatients: asyncHandler(getDoctorPatients),
  getDoctorPatientById: asyncHandler(getDoctorPatientById),
  updateDoctorPatientStatus: asyncHandler(updateDoctorPatientStatus),
};
