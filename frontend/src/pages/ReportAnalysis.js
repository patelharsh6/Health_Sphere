import { useAuth } from '../context/AuthContext';
import React, { useState, useEffect } from 'react';
import { 
  ChevronLeft, Brain, AlertTriangle, FileText, 
  Calendar, Building, CheckCircle,
  Activity, Download, RefreshCw,
  Stethoscope, ShieldAlert, Loader
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { reportAPI } from '../services/api';
import './ReportAnalysis.css';

const ReportAnalysis = () => {
  const { id } = useParams();
  const { user, loading } = useAuth();
  if (loading) return <p>Loading…</p>;
  if (!user) return <p className="chat-signin"><Link to="/login">Sign in to view reports</Link></p>;
  return <ReportView key={(user.id || user._id) + ':' + id} id={id} user={user} />;
};

function ReportView({ id, user }) {
  const patient = user.role === 'patient';
  const dashboard = patient ? '/dashboard' : user.role === 'doctor' ? '/doc-dashboard' : '/admin/dashboard';
  const [revision, setRevision] = useState(0);
  const [filter, setFilter] = useState('');
  const [flagged, setFlagged] = useState(false);
  const [paused, setPaused] = useState(false);
  const [actionError, setActionError] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const refresh = () => setRevision(n => n + 1);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reanalyzing, setReanalyzing] = useState(false);

  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');

  const downloadReport = async () => {
    setDownloadError('');
    setDownloading(true);
    try {
      const { data } = await reportAPI.getFile(report._id);
      const url = URL.createObjectURL(data);
      const link = document.createElement('a');
      link.href = url;
      link.download = report.originalFileName || 'report';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (err) {
      setDownloadError(err.response?.status === 404
        ? 'The original file is no longer available.' : 'Download failed. Please try again.');
    } finally {
      setDownloading(false);
    }
  };

  useEffect(() => {
    let current = true;
    let timer;
    let targetId = id;
    let polls = 0;
    async function fetchReport() {
      try {
        if (!targetId) {
          const latest = await reportAPI.getMyReports({ limit: 1 });
          if (!current) return;
          targetId = latest.data.data[0]?._id;
          if (!targetId) {
            setError('No reports uploaded yet.');
            return;
          }
        }
        const { data } = await reportAPI.getById(targetId);
        if (!current) return;
        setReport(data.data);
        if (data.data.status === 'processing') {
          if (++polls < 60) timer = setTimeout(fetchReport, 5000);
          else setPaused(true);
        }
      } catch (err) {
        if (current) setError(err.response?.data?.message || 'Could not load report. Please try again.');
      } finally {
        if (current) setLoading(false);
      }
    }
    setError(null);
    setLoading(true);
    setPaused(false);
    fetchReport();
    return () => { current = false; clearTimeout(timer); };
  }, [id, revision]);

  async function handleReanalyze() {
    setReanalyzing(true);
    setActionError('');
    try {
      await reportAPI.reanalyze(report._id);
      setFilter('');
      setFlagged(false);
      refresh();
    } catch (err) {
      setActionError(err.response?.data?.message || 'Could not start analysis. Please try again.');
    } finally {
      setReanalyzing(false);
    }
  }

  async function submitReview(event) {
    event.preventDefault();
    const comments = event.currentTarget.elements.comments.value.trim();
    if (!comments) return;
    setReviewing(true);
    setActionError('');
    try {
      await reportAPI.review(report._id, comments);
      refresh();
    } catch (err) {
      setActionError(err.response?.data?.message || 'Could not save your review.');
    } finally {
      setReviewing(false);
    }
  }

  if (loading) {
    return (
      <div className="analysis-page loading">
        <Loader className="spin" size={48} />
        <p>Loading report data...</p>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="analysis-page error">
        <h2>Report Insights</h2>
        <p style={{ maxWidth: '480px', margin: '0.75rem auto 1.5rem', color: '#64748b' }}>{error || 'Report not found'}</p>
        <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center' }}>
          <button onClick={refresh} className="action-btn btn-primary">Retry</button>
          {patient && <Link to="/upload" className="action-btn btn-secondary">My reports</Link>}
          <Link to={dashboard} className="action-btn btn-secondary">Back to Dashboard</Link>
        </div>
      </div>
    );
  }

  const isProcessing = report.status === 'processing';
  const analyzed = report.status === 'analyzed';
  const findings = analyzed ? report.aiAnalysis?.findings || [] : [];
  const visible = findings.filter(f => (!flagged || f.status !== 'normal') &&
    f.parameter.toLowerCase().includes(filter.toLowerCase().trim()));
  const stale = isProcessing && Date.now() - Date.parse(report.updatedAt) >= 300000;
  const riskLevel = analyzed && findings.length > 0 && report.aiAnalysis?.parametersFound > 0
    ? report.aiAnalysis.riskLevel : null;
  const riskScore = report.aiAnalysis?.riskScore;
  const reviewed = report.doctorReview;

  return (
    <div className="analysis-page">
      {/* 1. HEADER SECTION */}
      <header className="analysis-header">
        <div className="header-container">
          <Link to={dashboard} className="back-link">
            <ChevronLeft size={20} /> Back to Dashboard
          </Link>
          <div className="header-titles">
            <h1>Report analysis</h1>
            <p>Check extracted values and units against the original. Automated flags are not a diagnosis.</p>
          </div>
        </div>
      </header>

      {isProcessing && !paused && !stale ? (
        <div className="analysis-layout processing-layout">
          <div className="processing-card">
            <Loader className="spin text-blue" size={64} />
            <h2>Analyzing your report...</h2>
            <button className="action-btn btn-secondary" onClick={downloadReport} disabled={downloading}>
              <Download size={18} /> Download original
            </button>
            {downloadError && <p role="alert">{downloadError}</p>}
            <Link to={patient ? '/upload' : dashboard}>Go back</Link>
            <p>Reading printed lab values. You can leave this page and return later.</p>
          </div>
        </div>
      ) : (
        <div className="analysis-layout">
          {/* LEFT COLUMN: REPORT DATA & INDICATORS */}
          <div className="data-column">
            
            {/* 2. SELECTED REPORT INFO */}
            <div className="report-meta-card">
              <div className="meta-header">
                <FileText size={24} className="text-blue" />
                <h2>{report.title}</h2>
              </div>
              <p>{report.type?.replace(/_/g, ' ')}</p>
              <div className="meta-details">
                <div className="meta-item">
                  <Calendar size={16} /> <span>{formatDate(report.reportDate || report.uploadDate)}</span>
                </div>
                <div className="meta-item">
                  <Building size={16} /> <span>{report.labName || 'Unknown Lab'}</span>
                </div>
              </div>
              {report.doctorName && <p>Referring doctor · {report.doctorName}</p>}
              {report.patient?.fullName && <p>Patient · {report.patient.fullName}</p>}
              <div className={analyzed ? 'meta-status' : 'report-state'}>
                {analyzed ? <><CheckCircle size={16} /> Analysis complete</> : isProcessing ?
                  'Processing is taking longer than expected.' : report.status === 'failed' ?
                    'Analysis failed. Check the original file and retry.' : 'Saved without analysis.'}
              </div>
            </div>

            {/* 3. KEY HEALTH INDICATORS */}
            <div className="indicators-section">
              <div className="section-title">
                <Activity size={20} />
                <h3>Key Health Indicators</h3>
              </div>
              
              {findings.length > 0 && <div className="report-controls">
                <input type="search" placeholder="Filter by test name" aria-label="Filter by test name"
                  value={filter} onChange={e => setFilter(e.target.value)} />
                <button aria-pressed={flagged} onClick={() => setFlagged(!flagged)}>Flagged only</button>
                <span>{visible.length} of {findings.length}</span>
              </div>}
              <div className="indicators-list">
                {visible.length > 0 ? visible.map((ind, idx) => (
                  <div key={idx} className={`indicator-card status-${ind.status.toLowerCase()}`}>
                    <div className="ind-header">
                      <h4>{ind.parameter}</h4>
                      <span className="ind-badge">{ind.status}</span>
                    </div>
                    <div className="ind-body">
                      <div className="ind-value-box">
                        <span className="ind-value">{ind.value}</span>
                        <span className="ind-unit">{ind.unit}</span>
                      </div>
                      <div className="ind-range">App reference range {ind.normalRange}</div>
                    </div>
                  </div>
                )) : (
                  <p>{findings.length ? 'No matching tests.' : analyzed ? 'No readable lab values found.' : 'No current analysis.'}</p>
                )}
              </div>
            </div>
            {patient && findings.length > 0 && <ReportHistory report={report} findings={findings} />}
          </div>

          {/* Summary and actions */}
          <div className="insights-column">
            
            {/* 5. RISK LEVEL INDICATOR */}
            <div className={`risk-level-card ${riskLevel}-risk`}>
              <div className="risk-header">
                <AlertTriangle size={28} />
                <div>
                  <span className="risk-label">Automated report flag</span>
                  <h2 className="risk-value" style={{ textTransform: 'capitalize' }}>
                    {riskLevel && Number.isFinite(riskScore) ? `${riskLevel} (app score ${riskScore})` : 'Unavailable'}
                  </h2>
                </div>
              </div>
            </div>

            {/* Extraction summary */}
            <div className="ai-brain-card">
              <div className="brain-header">
                <Brain size={24} className="brain-icon" />
                <h3>Extraction summary</h3>
              </div>
              <div className="prediction-box">
                <p className="prediction-text">
                  {findings.length ? report.aiAnalysis.summary : analyzed ?
                    'No reliable summary is available. Check the original document.' : 'No analysis available.'}
                </p>
              </div>
            </div>

            {/* 7. HIGHLIGHT ABNORMAL VALUES */}
            <div className="abnormal-alerts">
              {findings.filter(f => f.status === 'high' || f.status === 'critical').map((f, i) => (
                <div key={i} className="alert-item critical">
                  <AlertTriangle size={18} />
                  <span><strong>{f.status === 'critical' ? 'Critical' : 'High'} {f.parameter}:</strong> {f.value} {f.unit} (app range {f.normalRange})</span>
                </div>
              ))}
              {findings.filter(f => f.status === 'low').map((f, i) => (
                <div key={i} className="alert-item warning">
                  <ShieldAlert size={18} />
                  <span><strong>Low {f.parameter}:</strong> {f.value} {f.unit} (app range {f.normalRange})</span>
                </div>
              ))}
            </div>

            <div className="recommendations-card">
              <h3><Stethoscope size={18} /> Doctor review</h3>
              {reviewed?.comments && <>
                <strong>{reviewed.reviewedBy?.fullName || 'Doctor'} · {formatDate(reviewed.reviewedAt)}</strong>
                <p style={{ whiteSpace: 'pre-wrap' }}>{reviewed.comments}</p>
              </>}
              {user.role === 'doctor' && !isProcessing && (!reviewed?.reviewedBy ||
                reviewed.reviewedBy._id === (user.id || user._id)) ?
                <form onSubmit={submitReview} className="staff-form">
                  <label>Comments shared with the patient
                    <textarea name="comments" maxLength={2000} required defaultValue={reviewed?.comments} />
                  </label>
                  <button disabled={reviewing} className="btn-primary">Save review</button>
                </form> : !reviewed?.comments && <p>No doctor review yet.</p>}
            </div>

            {actionError && <p role="alert">{actionError}</p>}
            <div className="action-buttons-grid">
              {patient && <Link to="/appointments" className="action-btn btn-primary">
                <Calendar size={18} /> Book Appointment
              </Link>}
              <button className="action-btn btn-secondary" onClick={downloadReport} disabled={downloading}>
                <Download size={18} /> {downloading ? 'Downloading…' : 'Download Report'}
              </button>
              {downloadError && <p role="alert">{downloadError}</p>}
              {patient && (!isProcessing || stale) && (
                <button className="action-btn btn-outline" onClick={handleReanalyze} disabled={reanalyzing}>
                  <RefreshCw size={18} /> {reanalyzing ? 'Starting…' : analyzed ? 'Re-analyze' : 'Run analysis'}
                </button>
              )}
              {isProcessing && <button onClick={refresh} className="action-btn btn-outline">Check status</button>}
              <Link to={patient ? '/upload' : dashboard} className="action-btn btn-text">
                {patient ? 'My reports' : 'Dashboard'}
              </Link>
            </div>

          </div>

        </div>
      )}
    </div>
  );
};

function formatDate(date) {
  return new Date(date).toLocaleDateString('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
}

function ReportHistory({ report, findings }) {
  const [history, setHistory] = useState(null);
  const [parameter, setParameter] = useState(findings[0].parameter);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let current = true;
    setHistory(null);
    reportAPI.getTrends(report._id).then(({ data }) => {
      if (current) setHistory(data.data);
    }).catch(() => { if (current) setHistory(false); });
    return () => { current = false; };
  }, [report._id, retry]);
  const selected = findings.find(f => f.parameter === parameter);
  const rows = (history || []).flatMap(entry => {
    const value = entry.aiAnalysis.findings.find(f => f.parameter === parameter && f.unit === selected.unit);
    return value ? [{ ...entry, value }] : [];
  });
  return <section className="trend-graph-section">
    <h3>Compare results</h3>
    <div className="report-controls">
      <select aria-label="Compare test" value={parameter} onChange={e => setParameter(e.target.value)}>
        {findings.map(f => <option key={f.parameter}>{f.parameter}</option>)}
      </select>
    </div>
    {history === null ? <p>Loading history…</p> : history === false ?
      <p role="alert">History unavailable. <button onClick={() => setRetry(n => n + 1)}>Retry</button></p> :
      rows.length < 2 ? <p>No comparable value in the previous four reports of this type.</p> :
      <table className="report-history">
        <thead><tr><th>Report date</th><th>Result ({selected.unit})</th><th>Change</th></tr></thead>
        <tbody>{rows.map(({ _id, reportDate, value }, i) => {
          const previous = rows[i - 1]?.value.numericValue;
          const delta = Number.isFinite(previous) && Number.isFinite(value.numericValue)
            ? Number((value.numericValue - previous).toFixed(4)) : null;
          return <tr key={_id}>
            <td>{_id === report._id ? formatDate(reportDate) : <Link to={'/analysis/' + _id}>{formatDate(reportDate)}</Link>}</td>
            <td>{value.value}</td><td>{delta == null ? '—' : (delta > 0 ? '+' : '') + delta}</td>
          </tr>;
        })}</tbody>
      </table>}
  </section>;
}

export default ReportAnalysis;