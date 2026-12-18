const fs = require('fs');
const path = require('path');
const request = require('supertest');
const app = require('../src/app');
const Report = require('../src/models/Report');
const Appointment = require('../src/models/Appointment');
const { createPatient, createDoctor, createAdmin, auth, nextWeekday } = require('./helpers');

const api = () => request(app);
const UPLOADS = path.resolve(__dirname, '../uploads');

/** A report owned by `patient`, with a real file on disk so the stream path works. */
const seedReport = async (patient, overrides = {}) => {
  if (!fs.existsSync(UPLOADS)) fs.mkdirSync(UPLOADS, { recursive: true });
  const fileName = `test-${Date.now()}-${Math.random().toString(36).slice(2)}.pdf`;
  const filePath = path.join(UPLOADS, fileName);
  fs.writeFileSync(filePath, '%PDF-1.4 test fixture');

  const report = await Report.create({
    patient: patient.user._id,
    title: 'Blood Test',
    type: 'blood_test',
    filePath,
    originalFileName: 'blood.pdf',
    status: 'analyzed',
    aiAnalysis: {
      summary: 'Test summary',
      riskLevel: 'low',
      riskScore: 10,
      findings: [
        { parameter: 'Hemoglobin', value: '14.2', numericValue: 14.2, unit: 'g/dL', normalRange: '13.5-17.5', status: 'normal', trend: '' },
      ],
      recommendations: ['Stay healthy.'],
      parametersFound: 1,
    },
    ...overrides,
  });
  return { report, filePath };
};

afterEach(() => {
  // Remove fixture files so the uploads dir does not accumulate.
  if (!fs.existsSync(UPLOADS)) return;
  fs.readdirSync(UPLOADS)
    .filter((f) => f.startsWith('test-'))
    .forEach((f) => fs.unlinkSync(path.join(UPLOADS, f)));
});

describe('Report access control', () => {
  it('lets the owner read their own report', async () => {
    const owner = await createPatient();
    const { report } = await seedReport(owner);

    const res = await api().get(`/api/reports/${report._id}`).set(...auth(owner.token));
    expect(res.status).toBe(200);
    expect(res.body.data.title).toBe('Blood Test');
  });

  it('returns 403, not 401, when another patient requests it', async () => {
    // 401 would make the intruder's own client log them out, masking the real
    // answer — and the frontend interceptor treats 401 as "session expired".
    const owner = await createPatient();
    const intruder = await createPatient();
    const { report } = await seedReport(owner);

    const res = await api().get(`/api/reports/${report._id}`).set(...auth(intruder.token));
    expect(res.status).toBe(403);
  });

  it('blocks a doctor with no appointment with that patient', async () => {
    const owner = await createPatient();
    const stranger = await createDoctor();
    const { report } = await seedReport(owner);

    const res = await api().get(`/api/reports/${report._id}`).set(...auth(stranger.token));
    expect(res.status).toBe(403);
  });

  it('allows a doctor who shares an appointment with the patient', async () => {
    const owner = await createPatient();
    const treating = await createDoctor();
    const { report } = await seedReport(owner);

    await Appointment.create({
      patient: owner.user._id,
      doctor: treating.user._id,
      date: nextWeekday('Monday'),
      time: '09:00',
      reason: 'Checkup',
      consultationFee: 500,
      status: 'confirmed',
    });

    const res = await api().get(`/api/reports/${report._id}`).set(...auth(treating.token));
    expect(res.status).toBe(200);
  });

  it('lets an admin read any report', async () => {
    const owner = await createPatient();
    const admin = await createAdmin();
    const { report } = await seedReport(owner);

    const res = await api().get(`/api/reports/${report._id}`).set(...auth(admin.token));
    expect(res.status).toBe(200);
  });

  it('never exposes filePath, only a fileUrl', async () => {
    const owner = await createPatient();
    const { report } = await seedReport(owner);

    const res = await api().get(`/api/reports/${report._id}`).set(...auth(owner.token));
    expect(res.body.data.filePath).toBeUndefined();
    expect(res.body.data.fileUrl).toBeTruthy();
  });
});

describe('GET /api/reports/:id/file', () => {
  it('streams the file to the owner', async () => {
    const owner = await createPatient();
    const { report } = await seedReport(owner);

    const res = await api().get(`/api/reports/${report._id}/file`).set(...auth(owner.token));
    expect(res.status).toBe(200);
  });

  it('refuses another patient', async () => {
    const owner = await createPatient();
    const intruder = await createPatient();
    const { report } = await seedReport(owner);

    const res = await api().get(`/api/reports/${report._id}/file`).set(...auth(intruder.token));
    expect(res.status).toBe(403);
  });

  it('requires authentication', async () => {
    const owner = await createPatient();
    const { report } = await seedReport(owner);

    const res = await api().get(`/api/reports/${report._id}/file`);
    expect(res.status).toBe(401);
  });
});

describe('Uploads are not served statically', () => {
  it('404s a direct /uploads path for a medical report', async () => {
    const owner = await createPatient();
    const { filePath } = await seedReport(owner);
    const name = path.basename(filePath);

    const res = await api().get(`/uploads/${name}`);
    expect(res.status).toBe(404);
  });
});

describe('DELETE /api/reports/:id', () => {
  it('lets the owner delete, and removes the file from disk', async () => {
    const owner = await createPatient();
    const { report, filePath } = await seedReport(owner);

    const res = await api().delete(`/api/reports/${report._id}`).set(...auth(owner.token));
    expect(res.status).toBe(200);
    expect(await Report.findById(report._id)).toBeNull();
    expect(fs.existsSync(filePath)).toBe(false);
  });

  it('refuses a different patient', async () => {
    const owner = await createPatient();
    const intruder = await createPatient();
    const { report } = await seedReport(owner);

    const res = await api().delete(`/api/reports/${report._id}`).set(...auth(intruder.token));
    expect(res.status).toBe(403);
    expect(await Report.findById(report._id)).not.toBeNull();
  });
});

describe('Report validation', () => {
  it('400s a malformed ObjectId instead of throwing a CastError 500', async () => {
    const owner = await createPatient();
    const res = await api().get('/api/reports/not-an-object-id').set(...auth(owner.token));
    expect(res.status).toBe(400);
  });

  it('404s a well-formed id that does not exist', async () => {
    const owner = await createPatient();
    const res = await api()
      .get('/api/reports/012345678901234567890123')
      .set(...auth(owner.token));
    expect(res.status).toBe(404);
  });
});

test('cloud downloads require ownership and use only the configured report folder', async () => {
  const { CLOUDINARY } = require('../src/config/env');
  const previous = CLOUDINARY.cloud_name;
  const fetchFile = jest.spyOn(global, 'fetch').mockResolvedValue(new Response('%PDF-1.4 fixture'));
  try {
    CLOUDINARY.cloud_name = 'test-account';
    const owner = await createPatient();
    const other = await createPatient();
    const { report } = await seedReport(owner, {
      filePath: 'https://res.cloudinary.com/test-account/image/upload/v123/healthsphere/reports/test.pdf',
    });
    const route = '/api/reports/' + report._id + '/file';
    await api().get(route).set(...auth(other.token)).expect(403);
    expect(fetchFile).not.toHaveBeenCalled();
    const result = await api().get(route).set(...auth(owner.token)).expect(200);
    expect(result.body.toString()).toBe('%PDF-1.4 fixture');
    expect(result.headers['cache-control']).toContain('no-store');
    report.filePath = 'https://example.org/test.pdf';
    await report.save();
    await api().get(route).set(...auth(owner.token)).expect(502);
    expect(fetchFile).toHaveBeenCalledTimes(1);
  } finally {
    CLOUDINARY.cloud_name = previous;
    fetchFile.mockRestore();
  }
});

test('upload without analysis preserves details, then owner can request analysis', async () => {
  const owner = await createPatient();
  const response = await api().post('/api/reports/upload').set(...auth(owner.token))
    .field('title', 'Panel').field('type', 'blood_test').field('reportDate', '2025-01-01')
    .field('analyze', 'false').field('labName', 'Test lab').field('doctorName', 'Dr Test')
    .attach('file', Buffer.from('Not readable'), 'example.pdf').expect(201);
  const item = response.body.data;
  const url = '/api/reports/' + item._id;
  try {
    expect(item).toMatchObject({ labName: 'Test lab', doctorName: 'Dr Test', status: 'uploaded',
      reportDate: '2025-01-01T00:00:00.000Z' });
    await api().post(url + '/reanalyze').set(...auth(owner.token)).expect(200);
    for (let i = 0; i < 50; i++) {
      if ((await Report.findById(item._id)).status === 'failed') break;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    expect((await Report.findById(item._id)).status).toBe('failed');
  } finally {
    await api().delete(url).set(...auth(owner.token));
  }
});

test('trends end at the selected report and include only previous same-type results', async () => {
  const owner = await createPatient();
  const reports = [];
  for (let n = 1; n <= 7; n++) {
    const { report } = await seedReport(owner, { title: String(n), reportDate: new Date(Date.UTC(2025, n, 1)) });
    reports.push(report);
  }
  await seedReport(owner, { type: 'other', reportDate: reports[4].reportDate });
  const path = '/api/reports/' + reports[5]._id + '/trends';
  const { body } = await api().get(path).set(...auth(owner.token)).expect(200);
  expect(body.data.map(r => r.title)).toEqual(['2', '3', '4', '5', '6']);
  await api().get(path).set(...auth((await createPatient()).token)).expect(403);
});

test('review queue and review writes require a treating doctor', async () => {
  const doctor = await createDoctor();
  const owner = await createPatient();
  const { report } = await seedReport(owner);
  const review = () => api().put('/api/reports/' + report._id + '/review')
    .set(...auth(doctor.token)).send({ comments: 'Reviewed' });
  const queue = () => api().get('/api/reports/pending-review').set(...auth(doctor.token));
  await review().expect(403);
  const visit = await Appointment.create({ patient: owner.user._id, doctor: doctor.user._id,
    date: new Date(), time: '09:00', consultationFee: 500, status: 'cancelled' });
  await review().expect(403);
  expect((await queue()).body.data).toHaveLength(0);
  visit.status = 'confirmed';
  await visit.save();
  expect((await queue()).body.data).toHaveLength(1);
  await review().expect(200);
  expect((await queue()).body.data).toHaveLength(0);
});

// One-page text PDF. Build offsets from the document so this exercises the
// installed PDF reader, not a mock of the downstream text extractor.
function panelPdf() {
  const stream = 'BT /F1 12 Tf 40 730 Td (Hemoglobin 13.7 g/dL) Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const offset = String(pdf.length).padStart(10, '0');
    pdf += (i + 1) + ' 0 obj\n' + body + '\nendobj\n';
    return offset + ' 00000 n \n';
  });
  const xref = pdf.length;
  pdf += 'xref\n0 6\n0000000000 65535 f \n' + offsets.join('');
  return Buffer.from(pdf + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
}

test('a real PDF upload produces a readable finding through the background parser', async () => {
  const owner = await createPatient();
  const { body } = await api().post('/api/reports/upload').set(...auth(owner.token))
    .field('title', 'Test panel').field('type', 'blood_test')
    .attach('file', panelPdf(), 'panel.pdf').expect(201);
  const path = '/api/reports/' + body.data._id;
  try {
    let report = body.data;
    for (let n = 0; n < 100 && report.status === 'processing'; n++) {
      await new Promise(resolve => setTimeout(resolve, 50));
      report = (await api().get(path).set(...auth(owner.token))).body.data;
    }
    expect(report.status).toBe('analyzed');
    expect(report.aiAnalysis.findings[0]).toMatchObject({ parameter: 'Hemoglobin', numericValue: 13.7, unit: 'g/dL' });
  } finally {
    await api().delete(path).set(...auth(owner.token));
  }
});
