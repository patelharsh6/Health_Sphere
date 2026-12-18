const { readReportFile } = require('./reportFile');
const path = require('path');
const { PDFParse } = require('pdf-parse');
const Tesseract = require('tesseract.js');
const { evaluateParameter, aliasIndex, labRanges } = require('./labRanges');
const { calculateRisk } = require('./riskCalculator');

/**
 * Pull the measured value out of a lab-report line.
 *
 * Lab reports put the reference range on the same line as the result:
 *
 *   Hemoglobin        11.2      g/dL      13.5 - 17.5
 *
 * A naive "first number after the label" regex is right here, but a naive
 * "any number on the line" regex would grab 13.5. We therefore take the first
 * number after the label and explicitly reject one that is immediately part of
 * a range (`13.5 - 17.5`), which is what a mis-aligned OCR line looks like.
 */
const valueFromLine = (line, matchEnd) => {
  const rest = line.slice(matchEnd);

  // If only a reference interval is present, neither endpoint is a result.
  const match = /-?\d+(?:[.,]\d+)?/.exec(rest);
  if (!match || /[<>≤≥]|\b(?:ref|range|reference)\b/i.test(rest.slice(0, match.index))) return null;
  const after = rest.slice(match.index + match[0].length);
  if (/^\s*(?:[-–—]|to)\s*\d/i.test(after)) return null;
  // A comma followed by three digits can be a thousands separator.
  // Do not silently convert ambiguous grouped counts into fractions.
  if (/,\d{3}$/.test(match[0]) || /^,\d/.test(after)) return null;
  const number = Number(match[0].replace(',', '.'));
  return Number.isFinite(number) && number >= 0 ? number : null;
};

/**
 * Extract lab parameters from the report text.
 *
 * Works line by line so a value can never be pulled from a different test's
 * row, and matches against the alias table so different labs' spellings
 * ("Hb", "Haemoglobin", "HGB") all resolve to one canonical parameter.
 *
 * @param {string} text
 * @param {string} [sex] patient sex, for sex-specific reference ranges
 */
const extractMetrics = (text, sex) => {
  const found = new Map();
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of lines) {
    const lower = line.toLowerCase();

    for (const { canonical, alias } of aliasIndex) {
      // First canonical match on a line wins, and each parameter is only
      // captured once (reports often repeat a name in a summary section).

      // Word-boundary match so "hb" does not fire inside "hba1c".
      const rx = new RegExp(`(?<![a-z0-9])${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9])`, 'i');
      const match = rx.exec(lower);
      if (!match) continue;
      if (found.has(canonical)) break;

      const value = valueFromLine(line, match.index + match[0].length);
      if (value === null) break;
      // Skip unsupported scales instead of labeling them with the catalog unit.
      const tail = line.slice(match.index + match[0].length);
      const unit = tail.match(/\d(?:[.,]\d+)?\s*(%|[a-zµμ]*\/[a-zµμ]+)/i)?.[1];
      const unitKey = text => text.toLowerCase().replace(/[µμ]/g, 'u');
      if (unit && unitKey(unit) !== unitKey(labRanges[canonical].unit)) break;
      if (/\d\s*(?:x|×)\s*10|\d\s*10\^/i.test(tail)) break;

      const result = evaluateParameter(canonical, value, sex);
      found.set(canonical, {
        parameter: canonical,
        value: String(value),
        numericValue: value,
        unit: result.unit,
        normalRange: result.normalRange,
        status: result.status,
        trend: '', // filled in by applyTrends when history exists
      });
      break;
    }
  }

  return [...found.values()];
};

/**
 * Compare each finding against the same parameter in the patient's previous
 * report and set a real trend, replacing the hardcoded 'stable'.
 *
 * `trend` describes movement, not judgement: 'up' means the number rose. The
 * UI pairs it with `status` to decide whether that is good or bad.
 *
 * @param {Array} findings           current findings (mutated)
 * @param {Array} previousFindings   findings from the most recent prior report
 */
const applyTrends = (findings, previousFindings = []) => {
  if (!previousFindings.length) {
    // No history — leave trend empty rather than claiming stability we cannot
    // demonstrate. The schema allows '' precisely for this case.
    findings.forEach((f) => {
      f.trend = '';
    });
    return findings;
  }

  const prior = new Map(
    previousFindings
      .filter((p) => typeof p.numericValue === 'number' && !Number.isNaN(p.numericValue))
      .map((p) => [p.parameter, p])
  );

  findings.forEach((f) => {
    const previous = prior.get(f.parameter);
    const before = previous?.unit === f.unit ? previous?.numericValue : undefined;
    if (before === undefined || typeof f.numericValue !== 'number') {
      f.trend = '';
      return;
    }

    // Only call it a move if it is more than 5% — lab-to-lab noise otherwise
    // shows up as a trend arrow on every single parameter.
    const delta = f.numericValue - before;
    const threshold = Math.abs(before) * 0.05;

    if (Math.abs(delta) <= threshold) f.trend = 'stable';
    else f.trend = delta > 0 ? 'up' : 'down';
  });

  return findings;
};

/** Human-readable summary derived from what was actually found. */
const buildSummary = (findings, riskLevel) => {
  if (!findings.length) {
    return 'We could not read any recognisable lab values from this file. It may be a scan of poor quality, or a document type we do not parse yet.';
  }

  const abnormal = findings.filter((f) => f.status !== 'normal');
  const critical = findings.filter((f) => f.status === 'critical');

  if (!abnormal.length) {
    return `Extracted ${findings.length} lab parameter${findings.length === 1 ? '' : 's'}; all of them fall within their reference ranges.`;
  }

  const names = abnormal.slice(0, 4).map((f) => `${f.parameter} (${f.status})`).join(', ');
  const more = abnormal.length > 4 ? `, and ${abnormal.length - 4} more` : '';

  return (
    `Extracted ${findings.length} lab parameters. ${abnormal.length} fall outside the ` +
    `reference range: ${names}${more}. ` +
    (critical.length
      ? 'Some values are markedly out of range and warrant prompt medical review.'
      : `Overall assessed risk is ${riskLevel}.`)
  );
};

function buildRecommendations(findings) {
  if (!findings.length) return ['Check that the original document contains readable lab values. Try a clearer copy or review the original with your clinician.'];
  const flagged = findings.filter(item => item.status !== 'normal');
  const recommendations = ['Verify the extracted numbers and units against your original report.'];
  if (flagged.length) recommendations.push('Ask your clinician about the flagged results and the reference intervals used by your lab.');
  return recommendations;
}

/**
 * Read a report file and produce a structured analysis.
 *
 * @param {string} filePath
 * @param {string} reportType
 * @param {string} [mimetype]
 * @param {object} [context]                   optional extras
 * @param {string} [context.sex]               patient sex, for reference ranges
 * @param {Array}  [context.previousFindings]  findings from the prior report, for trends
 */
const parseReport = async (filePath, reportType, mimetype, context = {}) => {
  const { sex, previousFindings = [] } = context;

  let text = '';
  const ext = path.extname(filePath).toLowerCase();

  try {
    if (ext === '.pdf' || mimetype === 'application/pdf') {
      const dataBuffer = await readReportFile(filePath);
      const parser = new PDFParse({ data: new Uint8Array(dataBuffer) });
      try {
        const data = await parser.getText({ pageJoiner: '' });
        text = data.text || '';
      } finally {
        await parser.destroy();
      }
    } else if (['.jpg', '.jpeg', '.png', '.webp'].includes(ext) || (mimetype || '').startsWith('image/')) {
      // Worker failures already reject the promise. Suppress the extra asynchronous throw.
      const { data } = await Tesseract.recognize(await readReportFile(filePath), 'eng', {
        errorHandler: () => {},
      });
      text = data.text || '';
    } else {
      // Unsupported type: report it honestly instead of inventing fixture text.
      throw new Error(`Unsupported file type for analysis: ${ext || mimetype || 'unknown'}`);
    }
  } catch (error) {
    throw new Error(`Failed to read report: ${error.message}`);
  }

  const findings = applyTrends(extractMetrics(text, sex), previousFindings);
  const { riskScore, riskLevel } = findings.length ? calculateRisk(findings) : { riskScore: null, riskLevel: '' };

  return {
    summary: buildSummary(findings, riskLevel),
    riskLevel,
    riskScore,
    findings,
    recommendations: buildRecommendations(findings),
    // Lets the UI distinguish "nothing was wrong" from "nothing was readable".
    parametersFound: findings.length,
  };
};

module.exports = {
  parseReport,
  // exported for testing
  buildRecommendations,
  extractMetrics,
  applyTrends,
  valueFromLine,
  labRanges,
};
