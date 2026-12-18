const request = require('supertest');
const app = require('../src/app');
const Appointment = require('../src/models/Appointment');
const Link = require('../src/models/DoctorPatientLink');
const { clinicNow } = require('../src/utils/appointmentTime');
const { auth, createDoctor, createPatient, createAdmin, nextWeekday } = require('./helpers');

const call = (actor, method, path) => request(app)[method]('/api/' + path).set(...auth(actor.token));

test('doctor roster includes demographics and visits, and closed visits stay closed', async () => {
  const doctor = await createDoctor();
  const patient = await createPatient();
  const pair = { doctor: doctor.user._id, patient: patient.user._id };
  await Link.create(pair);
  const visit = await Appointment.create({ ...pair, date: '2020-01-01', time: '13:30', consultationFee: 500, status: 'confirmed' });
  const path = 'appointments/' + visit._id;
  await call(doctor, 'put', path + '/complete').send({ notes: 'Reviewed' }).expect(200);
  await call(doctor, 'put', path + '/confirm').expect(409);
  await call(doctor, 'put', path + '/complete').send({ notes: 'Changed' }).expect(409);
  const { body } = await call(doctor, 'get', 'doctors/patients?search=Test').expect(200);
  expect(body.data[0]).toMatchObject({ gender: 'male', age: expect.any(Number), lastVisit: visit.date.toISOString() });
  expect(body.active).toBe(1);
  await call(doctor, 'put', 'doctors/patients/' + pair.patient + '/status').send({ status: 'Follow Up' }).expect(200);
  expect((await call(doctor, 'get', 'doctors/patients')).body.active).toBe(0);
});

test('schedules preserve other days, reject invalid times and deduplicate slots', async () => {
  const doctor = await createDoctor();
  const save = slots => call(doctor, 'put', 'doctors/schedule').send({ Monday: { enabled: true, slots } });
  await save(['25:00']).expect(400);
  await save(['15:00', '09:30', '15:00']).expect(200);
  const { body } = await call(doctor, 'get', 'doctors/schedule').expect(200);
  expect(body.data.Monday.slots).toEqual(['09:30', '15:00']);
  expect(body.data.Tuesday.enabled).toBe(true);
});

test('admin filters, suspension and linked records', async () => {
  const admin = await createAdmin();
  const doctor = await createDoctor();
  const patient = await createPatient();
  await createDoctor({ isVerified: false });
  const { date } = clinicNow();
  await Appointment.create({ doctor: doctor.user._id, patient: patient.user._id, date,
    time: '12:00', consultationFee: 500, status: 'confirmed', notes: 'Private' });
  const get = path => call(admin, 'get', 'admin/' + path).expect(200);
  const stats = (await get('stats')).body.data;
  expect(stats.users.pendingDoctors).toBe(1);
  expect(stats.today.count).toBe(1);
  const appointments = (await get('appointments?date=' + date + '&status=confirmed&search=Patient')).body;
  expect(appointments.count).toBe(1);
  expect(appointments.data[0].notes).toBeUndefined();
  expect((await get('users?role=doctor&limit=1')).body.pages).toBe(2);
  expect((await get('users?search=%28')).body.count).toBe(0);
  const path = 'admin/users/' + doctor.user._id;
  await call(admin, 'delete', path).expect(409);
  await call(admin, 'put', path + '/status').send({ isActive: false }).expect(200);
  expect((await get('users?status=suspended')).body.count).toBe(1);
  expect((await call(patient, 'get', 'doctors')).body.count).toBe(0);
  await call(patient, 'post', 'appointments').send({
    doctorId: doctor.profile._id, date: nextWeekday().toISOString().slice(0, 10), time: '09:00',
  }).expect(403);
});
