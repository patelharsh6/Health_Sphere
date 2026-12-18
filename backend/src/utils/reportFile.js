const fs = require('fs');
const path = require('path');
const { CLOUDINARY } = require('../config/env');

const UPLOADS_DIR = process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME
  ? path.join('/tmp', 'uploads')
  : path.resolve(__dirname, '../../uploads');
const MAX_BYTES = 10 * 1024 * 1024;

function localReportPath(filePath) {
  const absolute = path.resolve(filePath);
  if (path.dirname(absolute) !== UPLOADS_DIR) throw new Error('Invalid report location.');
  return absolute;
}

function cloudReportId(filePath) {
  // Only retrieve assets from this application's Cloudinary folder.
  const url = new URL(filePath);
  const prefix = '/' + CLOUDINARY.cloud_name + '/image/upload/';
  if (!CLOUDINARY.cloud_name || url.origin !== 'https://res.cloudinary.com' ||
      !url.pathname.startsWith(prefix) ||
      !/^(?:v\d+\/)?healthsphere\/reports\/[\w-]+\.(pdf|png|jpe?g)$/i.test(url.pathname.slice(prefix.length))) {
    throw new Error('Invalid report location.');
  }

  return url.pathname.slice(prefix.length).replace(/^v\d+\//, '').replace(/\.[^.]+$/, '');
}

async function readReportFile(filePath) {
  if (!/^https?:/i.test(filePath)) return fs.promises.readFile(localReportPath(filePath));
  cloudReportId(filePath);
  const response = await fetch(new URL(filePath), { redirect: 'error', signal: AbortSignal.timeout(30000) });
  if (!response.ok) {
    await response.body?.cancel();
    const error = new Error('Report storage unavailable.');
    if (response.status === 404) error.code = 'ENOENT';
    throw error;
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new Error('Report exceeds the upload limit.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

module.exports = { cloudReportId, readReportFile, localReportPath, UPLOADS_DIR, MAX_BYTES };
