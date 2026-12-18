const request = require('supertest');
const app = require('../src/app');
const { createAdmin, createPatient, createDoctor, auth } = require('./helpers');
const issue = { topic: 'Account', subject: ' Settings ', message: 'Cannot save my preferences.' };
const url = '/api/support';

test('support requests belong to the caller and only admins can answer once', async () => {
  const patient = await createPatient();
  const doctor = await createDoctor();
  const admin = await createAdmin();
  const create = await request(app).post(url).set(...auth(patient.token))
    .send({ ...issue, owner: doctor.user._id, status: 'resolved', reply: 'fake' }).expect(201);
  const id = create.body.data._id;
  const list = token => request(app).get(url).set(...auth(token));
  expect((await list(doctor.token)).body.count).toBe(0);
  const inbox = await list(admin.token);
  expect(inbox.body.data[0]).toMatchObject({ subject: 'Settings', status: 'open', owner: { role: 'patient' } });
  expect(inbox.body.data[0].owner.email).toBeUndefined();
  const reply = token => request(app).patch(url + '/' + id).set(...auth(token)).send({ reply: 'Please try again.' });
  await reply(patient.token).expect(403);
  await reply(admin.token).expect(200);
  await reply(admin.token).expect(409);
  expect((await list(patient.token).query({ status: 'open' })).body.count).toBe(0);
  expect((await list(patient.token)).body.data[0]).toMatchObject({ reply: 'Please try again.', status: 'resolved' });
});

test('support requires authentication, validates content and pages doctor requests', async () => {
  const doctor = await createDoctor();
  await request(app).get(url).expect(401);
  const submit = body => request(app).post(url).set(...auth(doctor.token)).send(body);
  await submit({ ...issue, message: '  ' }).expect(400);
  await submit({ ...issue, topic: 'Unknown' }).expect(400);
  await submit(issue).expect(201);
  await submit(issue).expect(201);
  const page = await request(app).get(url).query({ page: 2, limit: 1 }).set(...auth(doctor.token));
  expect(page.body).toMatchObject({ page: 2, pages: 2, count: 2 });
  expect(page.body.data).toHaveLength(1);
});
