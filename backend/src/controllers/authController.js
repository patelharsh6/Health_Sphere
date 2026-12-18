const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const User = require('../models/User');
const Patient = require('../models/Patient');
const Doctor = require('../models/Doctor');
const Admin = require('../models/Admin');
const { generateToken } = require('../utils/jwt');
const resetEmail = require('../utils/resetEmail');
const logger = require('../config/logger');
const asyncHandler = require('../utils/asyncHandler');

const isServerless = !!process.env.VERCEL || !!process.env.AWS_LAMBDA_FUNCTION_NAME;
const AVATARS_DIR = isServerless
  ? path.join('/tmp', 'uploads', 'avatars')
  : path.resolve(__dirname, '../../uploads/avatars');

try {
  if (!fs.existsSync(AVATARS_DIR)) {
    fs.mkdirSync(AVATARS_DIR, { recursive: true });
  }
} catch (e) {
  // Safe ignore in serverless environments
}

// ──────────────────────────────────────────────
// AVATAR UPLOAD (multer)
// ──────────────────────────────────────────────

const avatarStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, AVATARS_DIR),
  filename: (req, file, cb) => {
    // Namespaced by user id so a stale file can never be served to someone else.
    const ext = ({ 'image/png': '.png', 'image/webp': '.webp' })[file.mimetype] || '.jpg';
    cb(null, `${req.user._id}-${Date.now()}${ext}`);
  },
});

const avatarUpload = multer({
  storage: avatarStorage,
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (allowed.includes(file.mimetype)) return cb(null, true);
    cb(new Error('Avatar must be a JPEG, PNG, or WebP image.'), false);
  },
  limits: { fileSize: 2 * 1024 * 1024 }, // 2 MB
});

/** Public URL path stored on User.avatar; served by the static /uploads/avatars mount. */
const avatarUrlFor = (filename) => `/uploads/avatars/${filename}`;

// ──────────────────────────────────────────────
// HELPERS
// ──────────────────────────────────────────────

/** The user shape every auth response returns — never includes the password. */
const publicUser = (user) => ({
  id: user._id,
  fullName: user.fullName,
  email: user.email,
  phone: user.phone,
  role: user.role,
  avatar: user.avatar,
  preferences: user.preferences,
  createdAt: user.createdAt,
});

/** Loads the role-specific profile document for a user, or null. */
const loadProfile = async (user) => {
  if (user.role === 'patient') return Patient.findOne({ user: user._id });
  if (user.role === 'doctor') return Doctor.findOne({ user: user._id });
  if (user.role === 'admin') return Admin.findOne({ user: user._id });
  return null;
};

/**
 * @desc    Register a new user (Patient / Doctor / Admin)
 * @route   POST /api/auth/register
 * @access  Public
 */
const register = async (req, res) => {
  const {
    fullName, email, phone, password, role,
    // Patient fields
    dob, gender,
    // Doctor fields
    medicalLicense, specialization,
    // Admin fields
    hospitalId,
    // Checkboxes
    termsAccepted, aiDisclaimerAccepted,
  } = req.body;

  const effectiveRole = role || 'patient';
  if (!['patient', 'doctor', 'admin'].includes(effectiveRole)) {
    return res.status(400).json({ success: false, message: 'Invalid account role.' });
  }
  if (effectiveRole === 'admin') {
    const code = process.env.ADMIN_INVITE_CODE;
    if (!code || code !== req.body.inviteCode) {
      return res.status(403).json({ success: false, message: 'A valid administrator invitation is required.' });
    }
  }

  // Check if user already exists
  const existingUser = await User.findOne({ email });
  if (existingUser) {
    return res.status(400).json({
      success: false,
      message: 'An account with this email already exists.',
    });
  }

  // Check if medical license already exists for a doctor
  if (effectiveRole === 'doctor' && medicalLicense) {
    const existingLicense = await Doctor.findOne({ medicalLicense });
    if (existingLicense) {
      return res.status(400).json({
        success: false,
        message: 'A doctor with this medical license is already registered.',
      });
    }
  }

  // Create base user
  const user = await User.create({
    fullName,
    email,
    phone,
    password,
    role: effectiveRole,
    termsAccepted,
    aiDisclaimerAccepted,
  });

  // Create role-specific profile. If profile creation fails the base user
  // would otherwise be left orphaned — with an email that can never be
  // registered again — so roll it back.
  let profile;
  try {
    if (effectiveRole === 'patient') {
      profile = await Patient.create({
        user: user._id,
        dateOfBirth: dob,
        gender,
      });
    } else if (effectiveRole === 'doctor') {
      profile = await Doctor.create({
        user: user._id,
        medicalLicense,
        specialization,
        // A doctor may not self-verify: their medical license has to be
        // checked by an admin (PUT /api/admin/doctors/:id/verify, Phase 7)
        // before they become bookable. Unverified doctors are already
        // excluded from GET /api/doctors.
        isVerified: false,
        weeklySchedule: [], // Doctors publish availability from My Schedule.
      });
    } else if (effectiveRole === 'admin') {
      profile = await Admin.create({
        user: user._id,
        hospitalId,
      });
    }
  } catch (profileError) {
    await User.findByIdAndDelete(user._id);
    throw profileError;
  }

  // Generate token
  const token = generateToken(user);

  res.status(201).json({
    success: true,
    message:
      effectiveRole === 'doctor'
        ? 'Account created. Your medical license is pending verification by an administrator.'
        : 'Account created successfully!',
    data: {
      token,
      user: publicUser(user),
      profile,
    },
  });
};

/**
 * @desc    Login user
 * @route   POST /api/auth/login
 * @access  Public
 */
const login = async (req, res) => {
  const { email, password, role } = req.body;

  if (!email || !password) {
    return res.status(400).json({
      success: false,
      message: 'Please provide email and password.',
    });
  }

  // Find user and include password for comparison
  const user = await User.findOne({ email }).select('+password +sessionKey');
  if (!user) {
    return res.status(401).json({
      success: false,
      message: 'Invalid email or password.',
    });
  }

  // Verify password
  const isMatch = await user.comparePassword(password);
  if (!isMatch || (role && user.role !== role)) {
    return res.status(401).json({
      success: false,
      message: 'Invalid email or password.',
    });
  }

  if (!user.isActive) {
    return res.status(403).json({
      success: false,
      message: 'Account has been deactivated. Contact support.',
    });
  }

  // An unverified doctor may still log in — the UI shows a pending state —
  // so `isVerified` travels with the login response too.
  const profile = await loadProfile(user);

  // Generate token
  const token = generateToken(user);

  res.status(200).json({
    success: true,
    message: 'Login successful!',
    data: {
      token,
      user: publicUser(user),
      isVerified: user.role === 'doctor' ? !!profile?.isVerified : true,
    },
  });
};

/**
 * @desc    Get current logged-in user profile
 * @route   GET /api/auth/me
 * @access  Private
 */
const getMe = async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found.' });
  }

  const profile = await loadProfile(user);

  res.status(200).json({
    success: true,
    data: {
      user: publicUser(user),
      profile,
      // Non-doctors are trivially "verified" so the UI can gate on one flag.
      isVerified: user.role === 'doctor' ? !!profile?.isVerified : true,
    },
  });
};

/**
 * @desc    Change the logged-in user's password
 * @route   PUT /api/auth/password
 * @access  Private
 */
const changePassword = async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  const user = await User.findById(req.user._id).select('+password');
  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found.' });
  }

  const isMatch = await user.comparePassword(currentPassword);
  if (!isMatch) {
    // 403, not 401 — a 401 would make the axios interceptor drop the token
    // and bounce a legitimately logged-in user to /login.
    return res.status(403).json({
      success: false,
      message: 'Your current password is incorrect.',
    });
  }

  user.password = newPassword;
  await user.save();

  // The old token is now invalid (passwordChangedAt), so hand back a fresh one
  // to keep the user signed in on this device.
  const token = generateToken(user);

  res.status(200).json({
    success: true,
    message: 'Password changed successfully.',
    data: { token },
  });
};

/**
 * @desc    Request a password reset token
 * @route   POST /api/auth/forgot-password
 * @access  Public
 */
const forgotPassword = async (req, res) => {
  const { email } = req.body;

  if (!resetEmail.configured()) {
    return res.status(503).json({ success: false, message: 'Email recovery is unavailable. Please contact support.' });
  }
  const user = await User.findOne({ email });

  // Always answer identically — a different response for a missing account
  // would turn this endpoint into an email-enumeration oracle.
  const genericResponse = {
    success: true,
    message: 'If an account exists for that email, a password reset link has been sent.',
  };

  if (!user || !user.isActive) {
    return res.status(200).json(genericResponse);
  }

  const rawToken = user.createPasswordResetToken();
  await user.save({ validateBeforeSave: false });

  try {
    await resetEmail.sendResetEmail(user.email, rawToken);
  } catch {
    logger.error('Password recovery email failed', { requestId: req.id });
    await User.updateOne({ _id: user._id, resetPasswordToken: User.hashResetToken(rawToken) },
      { $unset: { resetPasswordToken: 1, resetPasswordExpire: 1 } });
  }
  return res.json(genericResponse);
};

/**
 * @desc    Reset a password using the emailed token
 * @route   POST /api/auth/reset-password/:token
 * @access  Public
 */
const resetPassword = async (req, res) => {
  const { password } = req.body;

  const user = await User.findOne({
    isActive: true,
    resetPasswordToken: User.hashResetToken(req.params.token || req.body.token),
    resetPasswordExpire: { $gt: new Date() },
  }).select('+password +resetPasswordToken +resetPasswordExpire');

  if (!user) {
    return res.status(400).json({
      success: false,
      message: 'This password reset link is invalid or has expired.',
    });
  }

  // Require the same unused token at write time, even if two requests read it together.
  user.$where = { isActive: true, resetPasswordToken: user.resetPasswordToken, resetPasswordExpire: { $gt: new Date() } };
  user.password = password;
  // Single use: burn the token whether or not the user logs in next.
  user.resetPasswordToken = undefined;
  user.resetPasswordExpire = undefined;
  try {
    await user.save();
  } catch (error) {
    if (error.name !== 'DocumentNotFoundError') throw error;
    return res.status(400).json({ success: false, message: 'This reset link is invalid or has expired.' });
  }
  res.json({ success: true, message: 'Password reset successfully. Sign in with your new password.' });
};

/**
 * @desc    Log out
 * @route   POST /api/auth/logout
 * @access  Private
 *
 * JWTs are stateless, so there is nothing to revoke server-side yet — the
 * client discards the token. The endpoint exists so the frontend has one
 * place to call, and so a blacklist or refresh-token rotation can be added
 * here later without another frontend change.
 */
const logout = async (req, res) => {
  res.status(200).json({ success: true, message: 'Logged out successfully.' });
};

/**
 * @desc    Upload / replace the logged-in user's avatar
 * @route   POST /api/auth/avatar
 * @access  Private
 */
const uploadAvatar = async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'Please select an image to upload.' });
  }

  const user = await User.findById(req.user._id);
  if (!user) {
    fs.promises.unlink(req.file.path).catch(() => {});
    return res.status(404).json({ success: false, message: 'User not found.' });
  }

  const previousAvatar = user.avatar;
  user.avatar = avatarUrlFor(req.file.filename);
  await user.save({ validateBeforeSave: false });

  // Drop the replaced file so uploads/avatars does not grow without bound.
  if (previousAvatar && previousAvatar.startsWith('/uploads/avatars/')) {
    const oldPath = path.join(AVATARS_DIR, path.basename(previousAvatar));
    if (oldPath.startsWith(AVATARS_DIR)) {
      fs.promises.unlink(oldPath).catch(() => {});
    }
  }

  res.status(200).json({
    success: true,
    message: 'Avatar updated successfully.',
    data: { avatar: user.avatar },
  });
};

const logoutAll = async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $set: { sessionKey: crypto.randomUUID() } });
  res.json({ success: true, message: 'Signed out on all devices.' });
};

const updateAccount = async (req, res) => {
  const changes = {};
  for (const key of ['fullName', 'phone']) {
    if (req.body?.[key] !== undefined) changes[key] = req.body[key];
  }
  for (const key of ['visitReminders', 'reduceMotion']) {
    if (req.body?.[key] === undefined) continue;
    if (typeof req.body[key] !== 'boolean') {
      return res.status(400).json({ success: false, message: 'Invalid preference.' });
    }
    changes['preferences.' + key] = req.body[key];
  }
  if (!Object.keys(changes).length) {
    return res.status(400).json({ success: false, message: 'No supported account changes.' });
  }
  const user = await User.findByIdAndUpdate(req.user._id, { $set: changes }, { new: true, runValidators: true });
  res.json({ success: true, data: publicUser(user) });
};

module.exports = {
  updateAccount: asyncHandler(updateAccount),
  logoutAll: asyncHandler(logoutAll),
  register: asyncHandler(register),
  login: asyncHandler(login),
  getMe: asyncHandler(getMe),
  changePassword: asyncHandler(changePassword),
  forgotPassword: asyncHandler(forgotPassword),
  resetPassword: asyncHandler(resetPassword),
  logout: asyncHandler(logout),
  // multer instance, not a handler — must not be wrapped.
  avatarUpload,
  uploadAvatar: asyncHandler(uploadAvatar),
  // plain path string, not a handler.
  AVATARS_DIR,
};
