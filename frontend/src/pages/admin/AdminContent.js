import React, { useState, useEffect } from 'react';
import { FileText, Trash2, PlusCircle } from 'lucide-react';
import { adminAPI } from '../../services/api';
import './Admin.css';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import AdminNav from './AdminNav';

const AdminContent = () => {
  const { user, isAuthenticated, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('diseases');
  const [diseases, setDiseases] = useState([]);
  const [medicines, setMedicines] = useState([]);
  const [loading, setLoading] = useState(true);

  const [options, setOptions] = useState({});
  const [failed, setFailed] = useState(false);
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState('');
  const fetchContent = async () => {
    setLoading(true);
    setFailed(false);
    try {
      const { data } = activeTab === 'diseases' ? await adminAPI.getDiseases() : await adminAPI.getMedicines();
      if (!Array.isArray(data.categories) || (activeTab === 'medicines' && !Array.isArray(data.types))) {
        setFailed(true);
        return;
      }
      setOptions({ categories: data.categories, types: data.types });
      if (activeTab === 'diseases') setDiseases(data.data);
      else setMedicines(data.data);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    if (user?.role !== 'admin') {
      navigate('/dashboard');
      return;
    }
    fetchContent();
    // eslint-disable-next-line
  }, [activeTab, isAuthenticated, authLoading, user, navigate]);

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this item? This action cannot be undone.')) return;
    try {
      if (activeTab === 'diseases') {
        await adminAPI.deleteDisease(id);
      } else {
        await adminAPI.deleteMedicine(id);
      }
      fetchContent();
    } catch (err) {
      alert('Failed to delete item.');
    }
  };

  const entries = (activeTab === 'diseases' ? diseases : medicines)
    .filter(item => [item.name, item.category, item.genericName].some(value =>
      value?.toLowerCase().includes(search.trim().toLowerCase())));

  return (
    <div className="admin-page">
      <AdminNav />
      <div className="admin-header">
        <h1><FileText className="text-primary mr-2" /> Content Management</h1>
        <p>Manage diseases and medicines catalog.</p>
      </div>

      <div className="admin-card">
        <div className="flex justify-between items-center mb-4">
          <div className="tabs" style={{ display: 'flex', gap: '1rem' }}>
            <button 
              className={`action-btn ${activeTab === 'diseases' ? 'btn-primary' : 'btn-outline'}`}
              disabled={loading} onClick={() => { setActiveTab('diseases'); setSearch(''); }}
            >
              Diseases
            </button>
            <button 
              className={`action-btn ${activeTab === 'medicines' ? 'btn-primary' : 'btn-outline'}`}
              disabled={loading} onClick={() => { setActiveTab('medicines'); setSearch(''); }}
            >
              Medicines
            </button>
          </div>
          <button className="action-btn btn-secondary" disabled={loading || failed} onClick={() => setAdding(true)}>
            <PlusCircle size={16} /> Add New Entry
          </button>
        </div>

        {adding && <CatalogForm medicine={activeTab === 'medicines'} options={options}
          close={() => setAdding(false)} saved={() => { setAdding(false); setSearch(''); fetchContent(); }} />}
        <div className="staff-controls">
          <input type="search" aria-label="Search catalog" placeholder="Name or category" value={search}
            onChange={e => setSearch(e.target.value)} />
        </div>
        {failed ? <p role="alert">Could not load the catalog. <button onClick={fetchContent}>Retry</button></p>
          : loading ? (
          <div className="loading py-4">Loading content...</div>
        ) : (
          <div className="admin-table-container">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Category</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {entries.map(item => (
                  <tr key={item._id}>
                    <td>
                      <strong>{item.name}</strong>
                      <div className="text-sm text-muted">/{item.slug}</div>
                    </td>
                    <td><span className="badge info">{item.category}</span></td>
                    <td className="actions">
                      <button 
                        className="action-btn small btn-danger"
                        onClick={() => handleDelete(item._id)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {entries.length === 0 && (
              <p className="text-center py-4 text-muted">No entries found.</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

function CatalogForm({ medicine, options, close, saved }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    for (const key of Object.keys(fields)) fields[key] = fields[key].trim();
    if (Object.values(fields).some(value => !value)) {
      setError('Complete all fields before publishing.');
      return;
    }
    setBusy(true);
    try {
      if (medicine) {
        fields.prescriptionRequired = fields.prescriptionRequired === 'yes';
        await adminAPI.createMedicine(fields);
      } else {
        fields.symptoms = fields.symptoms.split(',').map(value => value.trim()).filter(Boolean);
        await adminAPI.createDisease(fields);
      }
      saved();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not publish entry.');
      setBusy(false);
    }
  }

  return <dialog className="staff-dialog" aria-label="New catalog entry"
    ref={node => { if (node && !node.open) node.showModal(); }}
    onCancel={event => { event.preventDefault(); if (!busy) close(); }}>
    <h2>Add {medicine ? 'medicine' : 'disease'}</h2>
    <form className="staff-form" onSubmit={submit}>
      <label>Name<input required name="name" /></label>
      <label>Category<select name="category" required defaultValue="">
        <option value="">Select category</option>
        {options.categories.map(value => <option key={value}>{value}</option>)}
      </select></label>
      {medicine ? <>
        <label>Generic name<input required name="genericName" /></label>
        <label>Summary<input required name="summary" /></label>
        <label>Type<select required name="type" defaultValue="">
          <option value="">Choose type</option>
          {options.types.map(value => <option key={value}>{value}</option>)}
        </select></label>
        <label>Prescription required<select required name="prescriptionRequired" defaultValue="">
          <option value="">Select</option><option value="yes">Yes</option><option value="no">No</option>
        </select></label>
      </> : <>
        <label>Specialist<input name="specialistType" required /></label>
        <label>Symptoms (comma separated)<input name="symptoms" required /></label>
      </>}
      <label>Description<textarea name="description" required /></label>
      {error && <p role="alert">{error}</p>}
      <button className="btn-primary" disabled={busy}>{busy ? 'Publishing…' : 'Publish entry'}</button>
      <button type="button" className="btn-outline" disabled={busy} onClick={close}>Cancel</button>
    </form>
  </dialog>;
}

export default AdminContent;
