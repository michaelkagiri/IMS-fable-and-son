import { useState } from 'react';
import { packageApi } from '../../api/client';
import { useApi } from '../../hooks';
import { formatCurrency, formatDuration } from '../../hooks';
import { Card, CardHeader, Badge, Table, Button, Modal, Input, Select, Alert } from '../../components/UI';

const colorOptions = [
  { value: '#3b82f6', label: 'Blue' },
  { value: '#10b981', label: 'Green' },
  { value: '#f59e0b', label: 'Amber' },
  { value: '#8b5cf6', label: 'Violet' },
  { value: '#ec4899', label: 'Pink' },
  { value: '#06b6d4', label: 'Cyan' },
  { value: '#ef4444', label: 'Red' },
];

export function AdminPackages() {
  const [packages, setPackages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPackage, setEditingPackage] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    price: 0,
    currency: 'KES',
    durationMinutes: 60,
    dataLimitMB: 0,
    speedProfile: '',
    isActive: true,
    sortOrder: 0,
    label: '',
    color: '#3b82f6',
  });
  const [formErrors, setFormErrors] = useState({});

  const { data, error: apiError, loading: apiLoading, refetch } = useApi(
    () => packageApi.list({}),
    []
  );

  useEffect(() => {
    if (data?.packages) setPackages(data.packages);
    if (apiError) setError(apiError);
    setLoading(apiLoading);
  }, [data, apiError, apiLoading]);

  const openCreateModal = () => {
    setEditingPackage(null);
    setFormData({
      name: '', description: '', price: 0, currency: 'KES',
      durationMinutes: 60, dataLimitMB: 0, speedProfile: '',
      isActive: true, sortOrder: 0, label: '', color: '#3b82f6',
    });
    setFormErrors({});
    setModalOpen(true);
  };

  const openEditModal = (pkg) => {
    setEditingPackage(pkg);
    setFormData({
      name: pkg.name,
      description: pkg.description || '',
      price: pkg.price,
      currency: pkg.currency || 'KES',
      durationMinutes: pkg.durationMinutes,
      dataLimitMB: pkg.dataLimitMB || 0,
      speedProfile: pkg.speedProfile,
      isActive: pkg.isActive,
      sortOrder: pkg.sortOrder || 0,
      label: pkg.label || '',
      color: pkg.color || '#3b82f6',
    });
    setFormErrors({});
    setModalOpen(true);
  };

  const validateForm = () => {
    const errors = {};
    if (!formData.name.trim()) errors.name = 'Name is required';
    if (formData.price < 0) errors.price = 'Price must be positive';
    if (formData.durationMinutes < 1) errors.durationMinutes = 'Duration must be at least 1 minute';
    if (!formData.speedProfile.trim()) errors.speedProfile = 'Speed profile is required';
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setSubmitting(true);
    try {
      if (editingPackage) {
        await packageApi.update(editingPackage._id, formData);
      } else {
        await packageApi.create(formData);
      }
      refetch();
      setModalOpen(false);
    } catch (err) {
      setFormErrors({ submit: err.message || 'Failed to save' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (pkg) => {
    if (!confirm(`Delete package "${pkg.name}"?`)) return;
    try {
      await packageApi.delete(pkg._id);
      refetch();
    } catch (err) {
      alert(err.message || 'Failed to delete');
    }
  };

  const columns = [
    { key: 'name', header: 'Name', render: (row) => (
      <div>
        <div style={{ fontWeight: 600 }}>{row.name}</div>
        {row.label && <Badge variant="info" style={{ marginTop: 2, fontSize: '0.625rem' }}>{row.label}</Badge>}
      </div>
    )},
    { key: 'color', header: 'Color', width: '60px', render: (row) => (
      <div style={{ width: 24, height: 24, borderRadius: 4, background: row.color, border: '1px solid var(--border)' }} />
    )},
    { key: 'price', header: 'Price', width: '100px', render: (row) => formatCurrency(row.price) },
    { key: 'duration', header: 'Duration', width: '100px', render: (row) => formatDuration(row.durationMinutes) },
    { key: 'speedProfile', header: 'Speed Profile', width: '120px' },
    { key: 'dataLimitMB', header: 'Data Limit', width: '100px', render: (row) => row.dataLimitMB ? `${row.dataLimitMB} MB` : 'Unlimited' },
    { key: 'isActive', header: 'Status', width: '90px', render: (row) => (
      <Badge variant={row.isActive ? 'success' : 'neutral'}>
        {row.isActive ? 'Active' : 'Hidden'}
      </Badge>
    )},
    { key: 'sortOrder', header: 'Order', width: '70px' },
    { key: 'actions', header: 'Actions', width: '140px', render: (row) => (
      <div style={{ display: 'flex', gap: 4 }}>
        <Button variant="secondary" size="sm" onClick={() => openEditModal(row)}>Edit</Button>
        <Button variant="danger" size="sm" onClick={() => handleDelete(row)}>Delete</Button>
      </div>
    )},
  ];

  return (
    <div>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h1 className="page-title">Packages</h1>
          <p className="page-subtitle">Manage internet packages and pricing</p>
        </div>
        <Button onClick={openCreateModal}>+ Add Package</Button>
      </div>

      {error && <Alert variant="error" style={{ marginBottom: 16 }}>{error}</Alert>}

      <Card>
        {loading ? (
          <LoadingState />
        ) : packages.length ? (
          <Table
            columns={columns}
            data={packages}
            keyField="_id"
          />
        ) : (
          <p className="text-center text-muted py-12">No packages yet. Click "Add Package" to create one.</p>
        )}
      </Card>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingPackage ? 'Edit Package' : 'Create Package'}
        size="lg"
      >
        <form onSubmit={handleSubmit}>
          {formErrors.submit && <Alert variant="error" style={{ marginBottom: 16 }}>{formErrors.submit}</Alert>}

          <div className="grid grid-2" style={{ marginBottom: 16 }}>
            <Input
              label="Name"
              value={formData.name}
              onChange={e => setFormData({ ...formData, name: e.target.value })}
              error={formErrors.name}
            />
            <Select
              label="Color"
              value={formData.color}
              onChange={e => setFormData({ ...formData, color: e.target.value })}
              options={colorOptions.map(c => ({ value: c.value, label: c.label }))}
            />
          </div>

          <Input
            label="Description"
            value={formData.description}
            onChange={e => setFormData({ ...formData, description: e.target.value })}
            style={{ marginBottom: 16 }}
          />

          <div className="grid grid-4" style={{ marginBottom: 16 }}>
            <Input
              label="Price"
              type="number"
              min="0"
              step="1"
              value={formData.price}
              onChange={e => setFormData({ ...formData, price: Number(e.target.value) })}
              error={formErrors.price}
            />
            <Select
              label="Currency"
              value={formData.currency}
              onChange={e => setFormData({ ...formData, currency: e.target.value })}
              options={[{ value: 'KES', label: 'KES' }, { value: 'USD', label: 'USD' }]}
            />
            <Input
              label="Duration (min)"
              type="number"
              min="1"
              step="1"
              value={formData.durationMinutes}
              onChange={e => setFormData({ ...formData, durationMinutes: Number(e.target.value) })}
              error={formErrors.durationMinutes}
            />
            <Input
              label="Data Limit (MB)"
              type="number"
              min="0"
              step="1"
              value={formData.dataLimitMB}
              onChange={e => setFormData({ ...formData, dataLimitMB: Number(e.target.value) })}
              help="0 = unlimited"
            />
          </div>

          <div className="grid grid-2" style={{ marginBottom: 16 }}>
            <Input
              label="Speed Profile (router)"
              value={formData.speedProfile}
              onChange={e => setFormData({ ...formData, speedProfile: e.target.value })}
              error={formErrors.speedProfile}
              help="Must match MikroTik user profile name"
            />
            <Select
              label="Sort Order"
              value={formData.sortOrder}
              onChange={e => setFormData({ ...formData, sortOrder: Number(e.target.value) })}
              options={Array.from({ length: 20 }, (_, i) => ({ value: i, label: String(i) }))}
            />
          </div>

          <div className="grid grid-2" style={{ marginBottom: 16 }}>
            <Input
              label="Display Label"
              value={formData.label}
              onChange={e => setFormData({ ...formData, label: e.target.value })}
              help="e.g., '1 Hour', '1 Day' (optional)"
            />
            <div className="form-group" style={{ display: 'flex', alignItems: 'flex-end' }}>
              <label className="form-label" style={{ marginBottom: 6, width: '100%' }}>Active</label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={formData.isActive}
                  onChange={e => setFormData({ ...formData, isActive: e.target.checked })}
                  style={{ width: 18, height: 18, accentColor: 'var(--primary)' }}
                />
                <span>Visible to customers</span>
              </label>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', paddingTop: 8, borderTop: '1px solid var(--border)' }}>
            <Button variant="secondary" type="button" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={submitting}>{editingPackage ? 'Save Changes' : 'Create Package'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}