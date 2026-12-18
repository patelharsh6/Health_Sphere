const request = require('supertest');
const app = require('../src/app');
const Appointment = require('../src/models/Appointment');
const { createDisease, createMedicine, createDoctor, createPatient, nextWeekday } = require('./helpers');

const get = (route, params = {}) => request(app).get('/api/' + route).query(params).expect(200);

test('conditions support symptom search, severity and deterministic paging', async () => {
  for (const name of ['Beta', 'Alpha']) {
    await createDisease({ name, symptoms: ['Sore throat'], severity: 'severe' });
  }
  const { body } = await get('ai/diseases', { search: 'throat', severity: 'severe', limit: 1, page: 2 });
  expect(body).toMatchObject({ count: 2, pages: 2 });
  expect(body.data[0].name).toBe('Beta');
  expect((await get('ai/diseases', { search: '.*' })).body.count).toBe(0);
  expect((await get('ai/diseases', { severity: 'mild' })).body.count).toBe(0);
});

test('medicine search covers generic names and uses, with active, valid related links only', async () => {
  await createDisease({ name: 'Example', relatedMedicines: ['Alpha', 'hidden', 'Missing'] });
  await createMedicine({ name: 'Alpha', genericName: 'Testing', uses: ['Example use'],
    relatedDiseases: ['example', 'missing'], alternatives: ['beta', 'hidden', 'alpha'] });
  await createMedicine({ name: 'Beta', genericName: 'Testing', prescriptionRequired: false });
  await createMedicine({ name: 'Hidden', isActive: false, category: 'Other' });
  const { body } = await get('medicines', { search: 'esti', limit: 1, sort: 'desc' });
  expect(body).toMatchObject({ count: 2, pages: 2 });
  expect(body.data[0]).toMatchObject({ genericName: 'Testing', name: 'Beta' });
  expect((await get('medicines', { search: 'example use' })).body.count).toBe(1);
  expect((await get('medicines', { prescriptionRequired: 'otc', type: 'Tablet' })).body.count).toBe(1);
  expect((await get('medicines/categories')).body.data).not.toContain('Other');
  await request(app).get('/api/medicines/hidden').expect(404);
  const item = (await get('medicines/alpha')).body.data;
  expect(item.conditions).toEqual([{ slug: 'example', name: 'Example' }]);
  expect(item.alternativeLinks).toEqual([{ slug: 'beta', name: 'Beta' }]);
  expect((await get('ai/diseases/example')).body.data.medicineLinks).toEqual([{ slug: 'alpha', name: 'Alpha' }]);
});

test('availability excludes disabled days, blocked dates and booked slots before pagination', async () => {
  const date = nextWeekday('Monday').toISOString().slice(0, 10);
  const doctor = await createDoctor({ consultationFee: 150 });
  const blocked = await createDoctor();
  blocked.profile.blockedDates = [new Date(date)];
  await blocked.profile.save();
  await createDoctor({ weeklySchedule: [] });
  const patient = await createPatient();
  const base = { doctor: doctor.user._id, patient: patient.user._id, consultationFee: 150, date };
  await Appointment.create([
    { ...base, time: '09:00', status: 'pending' },
    { ...base, time: '09:30', status: 'confirmed' },
    { ...base, time: '10:00', status: 'cancelled' },
  ]);
  const { body } = await get('doctors', { date, limit: 1, search: 'cardio' });
  expect(body.count).toBe(1);
  expect(body.data[0].openings).toEqual(['10:00']);
  expect(body.data[0].user.email).toBeUndefined();
  expect(body.data[0].medicalLicense).toBeUndefined();
  expect((await get('doctors', { date, maxFee: 100 })).body.count).toBe(0);
  expect((await get('doctors', { sort: 'fee', limit: 1 })).body.data[0].consultationFee).toBe(150);
  await Appointment.create({ ...base, time: '10:00', status: 'confirmed' });
  expect((await get('doctors', { date })).body.count).toBe(0);
  await request(app).get('/api/doctors?date=2028-02-31').expect(400);
});
