const searchPattern = require('../utils/searchPattern');
const User = require('../models/User');
const { slotStart, upcomingFilter, clinicNow } = require('../utils/appointmentTime');
const { parsePagination, paginated } = require('../utils/paginate');
const Appointment = require('../models/Appointment');
const Doctor = require('../models/Doctor');
const DoctorPatientLink = require('../models/DoctorPatientLink');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');

/**
 * @desc    Book a new appointment
 * @route   POST /api/appointments
 * @access  Private (Patient)
 */
const bookAppointment = async (req, res) => {
  try {
    const { doctorId, date, time, reason } = req.body;

    if (!doctorId || !date || !time) {
      return res.status(400).json({
        success: false,
        message: 'Doctor, date, and time are required.',
      });
    }

    // Check if the doctor exists
    const doctor = await Doctor.findById(doctorId);
    if (!doctor) {
      return res.status(404).json({ success: false, message: 'Doctor not found.' });
    }

    // GET /api/doctors already hides unverified doctors, but that only removes
    // them from the directory — without this check anyone holding a profile id
    // could still book a doctor whose medical license was never approved,
    // which defeats the whole verification gate.
    if (!doctor.isVerified || !await User.exists({ _id: doctor.user, isActive: true })) {
      return res.status(403).json({
        success: false,
        message: 'This doctor is not yet verified and cannot accept appointments.',
      });
    }

    // Check if past date
    if (slotStart(date, time) <= new Date()) {
      return res.status(400).json({ success: false, message: 'Cannot book an appointment in the past.' });
    }

    // Cap open bookings
    const openBookings = await Appointment.countDocuments({
      patient: req.user._id,
      doctor: doctor.user,
      ...upcomingFilter(),
    });
    if (openBookings >= 2) {
      return res.status(400).json({ success: false, message: 'You already have the maximum allowed open bookings with this doctor.' });
    }

    // Check if date is blocked
    const isBlocked = doctor.blockedDates?.some(blockedDate => 
      new Date(blockedDate).toISOString().split('T')[0] === new Date(date).toISOString().split('T')[0]
    );

    if (isBlocked) {
      return res.status(400).json({
        success: false,
        message: 'Doctor is not available on this date.',
      });
    }

    // Check if slot is within weekly schedule
    const dayOfWeek = new Date(date).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
    const daySchedule = doctor.weeklySchedule?.find(s => s.day === dayOfWeek);

    if (!daySchedule || !daySchedule.enabled || !daySchedule.slots?.includes(time)) {
      return res.status(400).json({
        success: false,
        message: 'This time slot is not available.',
      });
    }


    // Create appointment
    const appointment = await Appointment.create({
      patient: req.user._id,
      doctor: doctor.user,
      date: new Date(date),
      time,
      reason: reason || '',
      consultationFee: doctor.consultationFee,
      status: 'confirmed',
    });

    // Upsert DoctorPatientLink
    await DoctorPatientLink.findOneAndUpdate(
      { doctor: doctor.user, patient: req.user._id },
      { $setOnInsert: { status: 'Active' }, $set: { primaryCondition: reason || 'General Checkup' } },
      { upsert: true, new: true }
    );

    res.status(201).json({
      success: true,
      message: 'Appointment booked successfully!',
      data: appointment,
    });
  } catch (error) {
    // Active doctor and patient slots are protected by partial unique indexes.
    if (error.code === 11000) {
      if (error.keyPattern?.patient) throw ApiError.conflict('You already have an appointment at this time. Choose another slot.');
      throw ApiError.conflict('This time slot is already booked. Please choose another.');
    }
    throw error;
  }
};

/**
 * @desc    Get appointments for logged-in user (patient or doctor)
 * @route   GET /api/appointments
 * @access  Private
 */
const getMyAppointments = async (req, res) => {
  const { status, search, date } = req.query;
  const pagination = parsePagination(req.query);
  const { skip, limit } = pagination;
  const filter = {};

  // Filter by role
  if (req.user.role === 'patient') {
    filter.patient = req.user._id;
  } else if (req.user.role === 'doctor') {
    filter.doctor = req.user._id;
  }

  if (status === 'today') {
    filter.date = new Date(clinicNow().date);
    filter.status = { $in: ['pending', 'confirmed'] };
  } else if (status === 'upcoming') Object.assign(filter, upcomingFilter());
  else if (status === 'past') {
    const active = upcomingFilter();
    filter.status = active.status;
    filter.$nor = active.$or;
  } else if (status) filter.status = status;

  if (req.user.role === 'patient') {
    if (date) {
      if (typeof date !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(date) ||
          !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) {
        return res.status(400).json({ success: false, message: 'Choose a valid appointment date.' });
      }
      filter.$and = [{ date: new Date(date) }];
    }
    if (typeof search === 'string' && search.trim()) {
      const rx = searchPattern(search.trim());
      const ids = await Appointment.distinct('doctor', { patient: req.user._id });
      const [names, profiles] = await Promise.all([
        User.distinct('_id', { _id: { $in: ids }, fullName: rx }),
        Doctor.distinct('user', { user: { $in: ids }, $or: [{ hospital: rx }, { specialization: rx }] }),
      ]);
      filter.doctor = { $in: [...names, ...profiles] };
    }
  }

  const total = await Appointment.countDocuments(filter);

  const appointments = await Appointment.find(filter)
    .populate('patient', 'fullName email phone')
    .populate('doctor', 'fullName email phone')
    .sort(['upcoming', 'today'].includes(status) ? { date: 1, time: 1, _id: 1 } : { date: -1, time: -1, _id: -1 })
    .skip(skip)
    .limit(limit)
    .lean();

  if (req.user.role === 'patient' && appointments.length) {
    const ids = appointments.map(a => a.doctor?._id).filter(Boolean);
    const [doctors, active] = await Promise.all([
      Doctor.find({ user: { $in: ids } }).select('user hospital specialization isVerified slotDuration').lean(),
      User.distinct('_id', { _id: { $in: ids }, isActive: true }),
    ]);
    const activeIds = new Set(active.map(String));
    const profiles = new Map(doctors.map(d => [String(d.user), d]));
    for (const visit of appointments) {
      const id = String(visit.doctor?._id);
      const profile = profiles.get(id);
      if (profile?.isVerified && activeIds.has(id)) visit.doctorProfileId = profile._id;
      visit.hospital = profile?.hospital;
      visit.specialization = profile?.specialization;
      visit.slotDuration = profile?.slotDuration;
    }
  }
  res.json(paginated(appointments, total, pagination));
};

/**
 * @desc    Get single appointment by ID
 * @route   GET /api/appointments/:id
 * @access  Private
 */
const getAppointmentById = async (req, res) => {
  const appointment = await Appointment.findById(req.params.id)
    .populate('patient', 'fullName email phone')
    .populate('doctor', 'fullName email phone');

  if (!appointment) {
    return res.status(404).json({ success: false, message: 'Appointment not found.' });
  }

  // Ensure the user is part of this appointment
  const userId = req.user._id.toString();
  if (
    appointment.patient._id.toString() !== userId &&
    appointment.doctor._id.toString() !== userId &&
    req.user.role !== 'admin'
  ) {
    return res.status(403).json({ success: false, message: 'Not authorized.' });
  }

  res.status(200).json({ success: true, data: appointment });
};

/**
 * @desc    Update appointment status (cancel, complete, add prescription)
 * @route   PUT /api/appointments/:id
 * @access  Private
 */
const updateAppointment = async (req, res) => {
  const { status, prescription, notes } = req.body;

  const appointment = await Appointment.findById(req.params.id);
  if (!appointment) {
    return res.status(404).json({ success: false, message: 'Appointment not found.' });
  }

  // Only the doctor on this appointment (or an admin) may update it
  if (
    req.user.role !== 'admin' &&
    appointment.doctor.toString() !== req.user._id.toString()
  ) {
    return res.status(403).json({
      success: false,
      message: 'Not authorized to update this appointment.',
    });
  }

  if (status && status !== appointment.status && ['completed', 'cancelled'].includes(appointment.status)) {
    return res.status(409).json({ success: false, message: 'This visit is already closed.' });
  }
  if (status === 'completed' && slotStart(appointment.date, appointment.time) > new Date()) {
    return res.status(400).json({ success: false, message: 'This visit has not started yet.' });
  }
  if (status) appointment.status = status;
  if (prescription !== undefined) appointment.prescription = prescription;
  if (notes !== undefined) appointment.notes = notes;

  await appointment.save();

  res.status(200).json({
    success: true,
    message: 'Appointment updated.',
    data: appointment,
  });
};

/**
 * @desc    Cancel an appointment
 * @route   PUT /api/appointments/:id/cancel
 * @access  Private
 */
const cancelAppointment = async (req, res) => {
  const appointment = await Appointment.findById(req.params.id);
  if (!appointment) {
    return res.status(404).json({ success: false, message: 'Appointment not found.' });
  }

  // Only the patient or admin can cancel? 
  // Actually, doctor should also be able to cancel.
  if (
    appointment.patient.toString() !== req.user._id.toString() &&
    appointment.doctor.toString() !== req.user._id.toString() &&
    req.user.role !== 'admin'
  ) {
    return res.status(403).json({ success: false, message: 'Not authorized to cancel.' });
  }

  if (appointment.status === 'cancelled') {
    return res.status(400).json({ success: false, message: 'Appointment already cancelled.' });
  }

  if (appointment.status === 'completed') {
    return res.status(400).json({ success: false, message: 'Completed visits cannot be cancelled.' });
  }

  if (req.user.role === 'patient') {
    const now = new Date();
    const apptDateTime = slotStart(appointment.date, appointment.time);
    const diffHours = (apptDateTime - now) / (1000 * 60 * 60);
    if (diffHours < 24) {
      return res.status(400).json({ success: false, message: 'Appointments cannot be cancelled within 24 hours.' });
    }
  }

  appointment.status = 'cancelled';
  appointment.cancelledBy = req.user._id;
  if (req.body?.cancellationReason) {
    appointment.cancellationReason = req.body.cancellationReason.trim();
  }
  
  await appointment.save();

  res.status(200).json({
    success: true,
    message: 'Appointment cancelled successfully.',
    data: appointment,
  });
};

/**
 * @desc    Get today's appointments
 * @route   GET /api/appointments/today
 * @access  Private
 */
const getTodayAppointments = async (req, res) => {
  const today = new Date(clinicNow().date);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const filter = {
    date: { $gte: today, $lt: tomorrow },
    status: { $in: ['pending', 'confirmed'] },
  };

  if (req.user.role === 'patient') {
    filter.patient = req.user._id;
  } else if (req.user.role === 'doctor') {
    filter.doctor = req.user._id;
  }

  const appointments = await Appointment.find(filter)
    .populate('patient', 'fullName email phone')
    .populate('doctor', 'fullName email phone')
    .sort({ time: 1 });

  res.status(200).json({
    success: true,
    data: appointments,
  });
};

/**
 * @desc    Reschedule appointment
 * @route   PUT /api/appointments/:id/reschedule
 * @access  Private (Patient)
 */
const rescheduleAppointment = async (req, res) => {
  try {
    const { date, time } = req.body;
    
    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Appointment not found.' });
    }

    if (appointment.patient.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized to reschedule.' });
    }
    
    if (appointment.status !== 'pending' && appointment.status !== 'confirmed') {
      return res.status(400).json({ success: false, message: 'Only pending or confirmed appointments can be rescheduled.' });
    }

    if (slotStart(date, time) <= new Date()) {
      return res.status(400).json({ success: false, message: 'Cannot reschedule to a past date.' });
    }

    if (slotStart(appointment.date, appointment.time) <= new Date()) {
      return res.status(400).json({ success: false, message: 'This appointment has already started.' });
    }
    const doctor = await Doctor.findOne({ user: appointment.doctor });
    if (!doctor?.isVerified || !await User.exists({ _id: doctor.user, isActive: true })) {
      return res.status(400).json({ success: false, message: 'Doctor unavailable.' });
    }
    
    const isBlocked = doctor.blockedDates?.some(blockedDate => 
      new Date(blockedDate).toISOString().split('T')[0] === date
    );
    if (isBlocked) {
      return res.status(400).json({ success: false, message: 'Doctor is not available on this date.' });
    }

    const dayOfWeek = new Date(date).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
    const daySchedule = doctor.weeklySchedule?.find(s => s.day === dayOfWeek);
    if (!daySchedule || !daySchedule.enabled || !daySchedule.slots?.includes(time)) {
      return res.status(400).json({ success: false, message: 'This time slot is not available.' });
    }

    if (appointment.date.toISOString().slice(0, 10) === date && appointment.time === time) {
      return res.status(400).json({ success: false, message: 'Choose a different appointment time.' });
    }

    appointment.auditTrail.push({
      action: 'reschedule',
      date: new Date(),
      previousDate: appointment.date,
      previousTime: appointment.time,
      by: req.user._id
    });

    appointment.date = new Date(date);
    appointment.time = time;
    
    await appointment.save();

    res.status(200).json({
      success: true,
      message: 'Appointment rescheduled successfully.',
      data: appointment,
    });
  } catch (error) {
    if (error.code === 11000) {
      if (error.keyPattern?.patient) throw ApiError.conflict('You already have an appointment at this time. Choose another slot.');
      throw ApiError.conflict('This time slot is already booked.');
    }
    throw error;
  }
};

/**
 * @desc    Confirm appointment
 * @route   PUT /api/appointments/:id/confirm
 * @access  Private (Doctor/Admin)
 */
const confirmAppointment = async (req, res) => {
  const appointment = await Appointment.findById(req.params.id);
  if (!appointment) return res.status(404).json({ success: false, message: 'Appointment not found.' });

  if (req.user.role !== 'admin' && appointment.doctor.toString() !== req.user._id.toString()) {
    return res.status(403).json({ success: false, message: 'Not authorized.' });
  }

  if (['completed', 'cancelled'].includes(appointment.status)) {
    return res.status(409).json({ success: false, message: 'This visit is already closed.' });
  }
  appointment.status = 'confirmed';
  await appointment.save();

  res.status(200).json({ success: true, message: 'Appointment confirmed.', data: appointment });
};

/**
 * @desc    Complete appointment
 * @route   PUT /api/appointments/:id/complete
 * @access  Private (Doctor/Admin)
 */
const completeAppointment = async (req, res) => {
  const { prescription, notes } = req.body;
  const appointment = await Appointment.findById(req.params.id);
  if (!appointment) return res.status(404).json({ success: false, message: 'Appointment not found.' });

  if (req.user.role !== 'admin' && appointment.doctor.toString() !== req.user._id.toString()) {
    return res.status(403).json({ success: false, message: 'Not authorized.' });
  }

  if (['completed', 'cancelled'].includes(appointment.status)) {
    return res.status(409).json({ success: false, message: 'This visit is already closed.' });
  }
  if (slotStart(appointment.date, appointment.time) > new Date()) {
    return res.status(400).json({ success: false, message: 'This visit has not started yet.' });
  }
  appointment.status = 'completed';
  if (prescription) appointment.prescription = prescription;
  if (notes !== undefined) appointment.notes = notes;
  
  await appointment.save();

  res.status(200).json({ success: true, message: 'Appointment completed.', data: appointment });
};

/**
 * @desc    Get appointment receipt
 * @route   GET /api/appointments/:id/receipt
 * @access  Private
 */
const getAppointmentReceipt = async (req, res) => {
  const appointment = await Appointment.findById(req.params.id)
    .populate('patient', 'fullName email')
    .populate('doctor', 'fullName email');

  if (!appointment) return res.status(404).json({ success: false, message: 'Appointment not found.' });

  const userId = req.user._id.toString();
  if (appointment.patient._id.toString() !== userId && appointment.doctor._id.toString() !== userId && req.user.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Not authorized.' });
  }

  res.status(200).json({
    success: true,
    data: {
      appointmentId: appointment._id,
      date: appointment.date,
      time: appointment.time,
      patientName: appointment.patient.fullName,
      doctorName: appointment.doctor.fullName,
      consultationFee: appointment.consultationFee,
      status: appointment.status,
    }
  });
};

module.exports = {
  bookAppointment: asyncHandler(bookAppointment),
  getMyAppointments: asyncHandler(getMyAppointments),
  getAppointmentById: asyncHandler(getAppointmentById),
  updateAppointment: asyncHandler(updateAppointment),
  cancelAppointment: asyncHandler(cancelAppointment),
  getTodayAppointments: asyncHandler(getTodayAppointments),
  rescheduleAppointment: asyncHandler(rescheduleAppointment),
  confirmAppointment: asyncHandler(confirmAppointment),
  completeAppointment: asyncHandler(completeAppointment),
  getAppointmentReceipt: asyncHandler(getAppointmentReceipt),
};
