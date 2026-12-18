const request = require('supertest');
const app = require('../src/app');
const Appointment = require('../src/models/Appointment');
const Report = require('../src/models/Report');
const { slotStart, clinicNow } = require('../src/utils/appointmentTime');
const { createPatient, createDoctor, auth, nextWeekday } = require('./helpers');

test('clinic midnight and afternoon slots use India time', () => {
  expect(clinicNow(new Date('2026-12-18T18:30:00Z'))).toEqual({ date: '2026-12-19', time: '00:00' });
  expect(slotStart('2026-12-19', '14:30').toISOString()).toBe('2026-12-19T09:00:00.000Z');
});

test('dashboard counts all reports and matches the upcoming list, including pending visits', async () => {
  const patient = await createPatient();
  const doctor = await createDoctor();
  const owner = patient.user._id;
  await Report.insertMany(Array.from({ length: 7 }, (_, i) => ({
    patient: owner, title: 'Report ' + i, filePath: 'private',
  })));
  const base = { patient: owner, doctor: doctor.user._id, consultationFee: 500 };
  const date = nextWeekday().toISOString().slice(0, 10);
  await Appointment.create([
    { ...base, date, time: '10:00', status: 'confirmed' },
    { ...base, date, time: '09:00', status: 'pending' },
    { ...base, date: '2020-01-01', time: '10:00', status: 'confirmed' },
    { ...base, date: '2020-01-01', time: '11:00', status: 'completed' },
  ]);
  const get = path => request(app).get('/api/' + path).set(...auth(patient.token)).expect(200);
  const { body: { data } } = await get('patients/dashboard');
  expect(data.stats).toEqual({ totalReports: 7, upcomingAppointments: 2, totalAppointments: 4 });
  expect(data.recentReports).toHaveLength(5);
  expect(data.visits.map(a => a.time)).toEqual(['09:00', '10:00']);
  expect(data.completedVisits).toHaveLength(1);
  const { body } = await get('appointments?status=upcoming&limit=1');
  expect(body.pages).toBe(2);
  expect(body.data[0].doctorProfileId).toBe(String(doctor.profile._id));
  expect((await get('appointments?status=past')).body.count).toBe(1);
  await request(app).put('/api/appointments/' + body.data[0]._id + '/reschedule')
    .set(...auth(patient.token)).send({ date, time: '09:30' }).expect(200);
  await request(app).put('/api/appointments/' + body.data[0]._id + '/reschedule')
    .set(...auth(patient.token)).send({ date, time: '10:00' }).expect(409);
  expect((await get('patients/dashboard')).body.data.visits[0].time).toBe('09:30');
});
