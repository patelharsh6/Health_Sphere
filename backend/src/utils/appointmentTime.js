// Clinic dates are stored as UTC midnight, with a separate HH:mm India time.
const clinicNow = (now = new Date()) => {
  const stamp = new Date(now.getTime() + 330 * 60000).toISOString();
  return { date: stamp.slice(0, 10), time: stamp.slice(11, 16) };
};

const slotStart = (date, time) =>
  new Date(new Date(date).toISOString().slice(0, 10) + 'T' + time + ':00+05:30');

const upcomingFilter = (now = new Date()) => {
  const { date, time } = clinicNow(now);
  const today = new Date(date);
  return {
    status: { $in: ['pending', 'confirmed'] },
    $or: [{ date: { $gt: today } }, { date: today, time: { $gt: time } }],
  };
};

module.exports = { clinicNow, slotStart, upcomingFilter };
