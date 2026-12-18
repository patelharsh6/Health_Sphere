import { clinicToday } from './useAppointmentSlots';
import React, { useState, useRef, useEffect } from 'react';
import { 
  UploadCloud, FileText, Trash2, RefreshCw, 
  Bot, ShieldCheck, CheckCircle, ChevronLeft,
  Calendar, User, Building, File, Loader
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { reportAPI } from '../services/api';
import './ReportUpload.css';

const ReportUpload = () => {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [file, setFile] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [uploadedReportId, setUploadedReportId] = useState(null);
  const [recentUploads, setRecentUploads] = useState([]);
  const [loadingReports, setLoadingReports] = useState(true);
  
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [listError, setListError] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const latest = useRef(0);
  const fileInputRef = useRef(null);

  const initialForm = {
    type: 'other',
    reportName: '',
    doctorName: '',
    reportDate: clinicToday(),
    hospitalName: ''
  };
  const [formData, setFormData] = useState(initialForm);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      navigate('/login', { state: { reports: true }, replace: true });
      return;
    }
    fetchRecentReports();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, authLoading, page]);

  const fetchRecentReports = async () => {
    const request = ++latest.current;
    setLoadingReports(true);
    setListError(false);
    try {
      const { data } = await reportAPI.getMyReports({ limit: 5, page });
      if (request !== latest.current) return;
      if (page > data.pages) setPage(data.pages);
      setPages(data.pages);
      setRecentUploads(data.data);
    } catch {
      if (request === latest.current) setListError(true);
    } finally {
      if (request === latest.current) setLoadingReports(false);
    }
  };

  const deleteReport = async report => {
    if (!window.confirm('Permanently delete ' + report.title + ' and its analysis?')) return;
    setDeleting(report._id);
    try {
      await reportAPI.delete(report._id);
      if (uploadedReportId === report._id) setUploadSuccess(false);
      await fetchRecentReports();
    } catch {
      alert('Could not delete this report. Please try again.');
    } finally {
      setDeleting(null);
    }
  };

  // Drag & Drop Handlers
  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileSelection(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      handleFileSelection(e.target.files[0]);
    }
  };

  const handleFileSelection = (selectedFile) => {
    if (!selectedFile.size || selectedFile.size > 10 * 1024 * 1024) {
      alert('Choose a non-empty file up to 10 MB.');
      return;
    }
    const validTypes = ['application/pdf', 'image/jpeg', 'image/png'];
    if (!validTypes.includes(selectedFile.type)) {
      alert('Please upload a PDF, JPG, or PNG file.');
      return;
    }
    
    const nameWithoutExt = selectedFile.name.replace(/\.[^/.]+$/, "");
    setFormData(prev => ({ ...prev, reportName: nameWithoutExt }));
    
    setFile(selectedFile);
    setUploadSuccess(false);
    setUploadProgress(0);
  };

  const removeFile = () => {
    setFile(null);
    setUploadSuccess(false);
    setFormData({ ...formData, reportName: '' });
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleUpload = async (withAI = false) => {
    if (!file) return;
    if (!formData.reportName.trim()) {
      alert("Please enter a report name.");
      return;
    }

    setIsUploading(true);
    setUploadProgress(0);

    try {
      const uploadData = new FormData();
      uploadData.append('file', file);
      uploadData.append('title', formData.reportName.trim());
      uploadData.append('type', formData.type);
      uploadData.append('analyze', String(withAI));
      if (formData.reportDate) uploadData.append('reportDate', formData.reportDate);
      if (formData.hospitalName.trim()) uploadData.append('labName', formData.hospitalName.trim());
      if (formData.doctorName.trim()) uploadData.append('doctorName', formData.doctorName.trim());

      const res = await reportAPI.upload(uploadData, ({ loaded, total }) => {
        if (total) setUploadProgress(Math.min(99, Math.round(loaded * 100 / total)));
      });
      const newId = res.data.data._id;
      setUploadedReportId(newId);
      setUploadSuccess(true);
      setFile(null);
      setFormData(initialForm);
      if (withAI) navigate('/analysis/' + newId);
      else if (page === 1) fetchRecentReports();
      else setPage(1);
    } catch (error) {
      alert(error.response?.data?.message || 'Upload failed. Please try again.');
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
    }
  };

  const formatDate = (dateStr) => {
    return new Date(dateStr).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  };

  return (
    <div className="upload-page">
      
      {/* 1. HEADER SECTION */}
      <header className="upload-header">
        <div className="header-container">
          <Link to="/dashboard" className="back-link">
            <ChevronLeft size={20} /> Back to Dashboard
          </Link>
          <div className="header-titles">
            <h1>Upload Medical Report</h1>
            <p>Upload your reports for secure storage and AI-based analysis.</p>
          </div>
        </div>
      </header>

      <div className="upload-layout">
        
        {/* LEFT COLUMN: UPLOAD & FORM */}
        <main className="upload-main-area">
          
          <input type="file" aria-label="Report file" ref={fileInputRef} disabled={isUploading} accept=".pdf,.jpg,.jpeg,.png"
            onChange={e => { handleFileChange(e); e.target.value = ''; }} hidden />
          {/* UPLOAD AREA */}
          {!file && !uploadSuccess && (
            <div 
              className={`drag-drop-zone ${isDragging ? 'dragging' : ''}`}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current.click()}
            >
              <div className="upload-icon-circle">
                <UploadCloud size={40} />
              </div>
              <h3>Drag & Drop your report here</h3>
              <p>OR <span className="browse-text">Click to browse files</span></p>
              <span className="supported-formats">Supported: PDF, JPG, PNG (Max: 10MB)</span>
            </div>
          )}

          {/* FILE PREVIEW & FORM */}
          {file && !uploadSuccess && (
            <div className="file-prep-section">
              
              <div className="file-preview-card">
                <div className="file-info">
                  <div className="file-type-icon">
                    {file.type.includes('pdf') ? <FileText size={24} /> : <File size={24} />}
                  </div>
                  <div className="file-details">
                    <p className="file-name">{file.name}</p>
                    <p className="file-size">{(file.size / (1024 * 1024)).toFixed(2)} MB</p>
                  </div>
                </div>
                <div className="file-actions">
                  <button disabled={isUploading} className="icon-btn-text" onClick={() => fileInputRef.current.click()}>
                    <RefreshCw size={16} /> Replace
                  </button>
                  <button disabled={isUploading} className="icon-btn-text danger" onClick={removeFile}>
                    <Trash2 size={16} /> Remove
                  </button>
                </div>
              </div>

              {/* Upload Progress Bar */}
              {isUploading && (
                <div className="upload-progress-container">
                  <div className="progress-header">
                    <span>Uploading...</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <div className="progress-bar-bg">
                    <div className="progress-bar-fill" style={{ width: `${uploadProgress}%` }}></div>
                  </div>
                </div>
              )}

              {/* Metadata Form */}
              {!isUploading && (
                <div className="report-details-form">
                  <h3>Report Details</h3>
                  <div className="input-group">
                    <label htmlFor="report-type">Report type</label>
                    <select id="report-type" value={formData.type}
                      onChange={e => setFormData({ ...formData, type: e.target.value })}>
                      {Object.entries({ other: 'Other', blood_test: 'Blood test', urine_test: 'Urine test',
                        xray: 'X-ray', mri: 'MRI', ct_scan: 'CT scan', ecg: 'ECG', ultrasound: 'Ultrasound' })
                        .map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                    </select>
                    <small>Analysis extracts printed lab values. It cannot interpret medical images.</small>
                  </div>
                  
                  <div className="input-group">
                    <label>Report Name *</label>
                    <input 
                      type="text" 
                      value={formData.reportName} 
                      onChange={(e) => setFormData({...formData, reportName: e.target.value})}
                      placeholder="e.g. Blood Test, Chest X-Ray"
                    />
                  </div>

                  <div className="form-row">
                    <div className="input-group">
                      <label>Date of Report</label>
                      <div className="input-with-icon">
                        <Calendar size={16} />
                        <input 
                          type="date" 
                          value={formData.reportDate}
                          onChange={(e) => setFormData({...formData, reportDate: e.target.value})}
                        />
                      </div>
                    </div>
                    <div className="input-group">
                      <label>Doctor Name (Optional)</label>
                      <div className="input-with-icon">
                        <User size={16} />
                        <input 
                          type="text" 
                          placeholder="e.g. Dr. Sharma"
                          value={formData.doctorName}
                          onChange={(e) => setFormData({...formData, doctorName: e.target.value})}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="input-group">
                    <label>Hospital / Lab Name (Optional)</label>
                    <div className="input-with-icon">
                      <Building size={16} />
                      <input 
                        type="text" 
                        placeholder="e.g. City Path Labs"
                        value={formData.hospitalName}
                        onChange={(e) => setFormData({...formData, hospitalName: e.target.value})}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* UPLOAD ACTION BUTTONS */}
              {!isUploading && (
                <div className="upload-actions">
                  <button className="btn-secondary" onClick={() => handleUpload(false)}>
                    <UploadCloud size={18} /> Save only
                  </button>
                  <button className="btn-primary-ai" onClick={() => handleUpload(true)}>
                    <Bot size={18} /> Upload and analyze
                  </button>
                </div>
              )}
            </div>
          )}

          {/* SUCCESS STATE */}
          {uploadSuccess && (
            <div className="success-state">
              <CheckCircle size={60} className="success-icon" />
              <h2>Report Uploaded Successfully!</h2>
              <p>Your medical record has been securely stored.</p>
              <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', marginTop: '1.25rem', flexWrap: 'wrap' }}>
                {uploadedReportId && (
                  <Link to={`/analysis/${uploadedReportId}`} className="btn-primary" style={{ textDecoration: 'none', padding: '0.65rem 1.25rem', borderRadius: '8px', background: '#0d9488', color: 'white', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <Bot size={18} /> Open report →
                  </Link>
                )}
                <button className="btn-outline" onClick={() => setUploadSuccess(false)}>
                  Upload Another Report
                </button>
              </div>
            </div>
          )}

          {/* SECURITY NOTE */}
          <div className="security-note">
            <ShieldCheck size={18} className="shield-icon" />
            <p>You can save a report now and run analysis later. Administrators and doctors with a confirmed or completed visit can access your reports.</p>
          </div>

        </main>

        {/* RIGHT COLUMN: RECENT UPLOADS */}
        <aside className="recent-uploads-sidebar">
          <div className="sidebar-header">
            <h3>My reports</h3>
            <button className="icon-btn-text" onClick={fetchRecentReports} aria-label="Refresh reports"><RefreshCw size={16} /></button>
          </div>
          
          <div className="recent-list">
            {listError ? <p role="alert">Reports unavailable. <button onClick={fetchRecentReports}>Retry</button></p>
              : loadingReports ? (
              <div style={{ textAlign: 'center', padding: '24px' }}>
                <Loader size={24} style={{ animation: 'spin 1s linear infinite' }} />
              </div>
            ) : recentUploads.length > 0 ? (
              recentUploads.map(report => (
                <div key={report._id} className="recent-report-card">
                  <div className="recent-icon">
                    <FileText size={20} />
                  </div>
                  <div className="recent-details">
                    <h4><Link to={'/analysis/' + report._id}>{report.title}</Link></h4>
                    <div className="recent-meta">
                      <span>{formatDate(report.uploadDate)}</span>
                      <span className={`status-dot ${report.status === 'analyzed' ? 'analyzed' : 'pending'}`}>
                        {report.status}
                      </span>
                    </div>
                  </div>
                  <div className="recent-actions">
                    <button className="action-btn delete-btn" disabled={!!deleting} onClick={() => deleteReport(report)}
                      aria-label={'Delete ' + report.title}><Trash2 size={16} /></button>
                  </div>
                </div>
              ))
            ) : (
              <div style={{ textAlign: 'center', padding: '24px', color: '#94a3b8' }}>
                <p>No reports uploaded yet</p>
              </div>
            )}
          </div>
          
          {pages > 1 && <nav className="report-controls" aria-label="Report pages">
            <button disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
            {page} of {pages}
            <button disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
          </nav>}
        </aside>

      </div>
    </div>
  );
};

export default ReportUpload;