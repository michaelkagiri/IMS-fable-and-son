import { forwardRef } from 'react';

export const Button = forwardRef(({
  children,
  variant = 'primary',
  size = 'md',
  block = false,
  disabled = false,
  loading = false,
  className = '',
  type = 'button',
  onClick,
  ...props
}, ref) => {
  const baseClass = 'btn';
  const variantClass = `btn-${variant}`;
  const sizeClass = size !== 'md' ? `btn-${size}` : '';
  const blockClass = block ? 'btn-block' : '';

  return (
    <button
      ref={ref}
      type={type}
      className={`${baseClass} ${variantClass} ${sizeClass} ${blockClass} ${className}`.trim()}
      disabled={disabled || loading}
      onClick={onClick}
      {...props}
    >
      {loading && <span className="spinner" style={{ width: 16, height: 16, marginRight: 8 }} />}
      {children}
    </button>
  );
});

Button.displayName = 'Button';

export const Input = forwardRef(({
  label,
  error,
  help,
  className = '',
  id,
  ...props
}, ref) => {
  const inputId = id || label?.toLowerCase().replace(/\s+/g, '-');

  return (
    <div className="form-group">
      {label && <label htmlFor={inputId} className="form-label">{label}</label>}
      <input
        ref={ref}
        id={inputId}
        className={`form-input ${className}`}
        aria-invalid={!!error}
        aria-describedby={error ? `${inputId}-error` : help ? `${inputId}-help` : undefined}
        {...props}
      />
      {error && <div id={`${inputId}-error`} className="form-error" role="alert">{error}</div>}
      {help && !error && <div id={`${inputId}-help`} className="form-help">{help}</div>}
    </div>
  );
});

Input.displayName = 'Input';

export const Select = forwardRef(({
  label,
  error,
  help,
  options = [],
  placeholder,
  className = '',
  id,
  ...props
}, ref) => {
  const selectId = id || label?.toLowerCase().replace(/\s+/g, '-');

  return (
    <div className="form-group">
      {label && <label htmlFor={selectId} className="form-label">{label}</label>}
      <select
        ref={ref}
        id={selectId}
        className={`form-select ${className}`}
        aria-invalid={!!error}
        aria-describedby={error ? `${selectId}-error` : help ? `${selectId}-help` : undefined}
        {...props}
      >
        {placeholder && <option value="" disabled>{placeholder}</option>}
        {options.map(opt => (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        ))}
      </select>
      {error && <div id={`${selectId}-error`} className="form-error" role="alert">{error}</div>}
      {help && !error && <div id={`${selectId}-help`} className="form-help">{help}</div>}
    </div>
  );
});

Select.displayName = 'Select';

export const Card = ({ children, className = '', ...props }) => (
  <div className={`card ${className}`.trim()} {...props}>
    {children}
  </div>
);

export const CardHeader = ({ title, action, children, className = '' }) => (
  <div className={`card-header ${className}`.trim()}>
    <h3 className="card-title">{title}</h3>
    {action && <div>{action}</div>}
    {children}
  </div>
);

export const Badge = ({ children, variant = 'neutral', className = '' }) => {
  const variantClass = variant !== 'neutral' ? `badge-${variant}` : '';
  return (
    <span className={`badge ${variantClass} ${className}`.trim()}>
      {children}
    </span>
  );
};

export const Alert = ({ children, variant = 'info', className = '', onClose }) => {
  const variantClass = `alert-${variant}`;
  return (
    <div className={`alert ${variantClass} ${className}`.trim()} role="alert">
      <div style={{ flex: 1 }}>{children}</div>
      {onClose && (
        <button onClick={onClose} className="btn-ghost" style={{ padding: 0, lineHeight: 1 }} aria-label="Dismiss">
          ×
        </button>
      )}
    </div>
  );
};

export const Spinner = ({ size = 20, className = '' }) => (
  <div className={`spinner ${className}`.trim()} style={{ width: size, height: size }} aria-label="Loading" />
);

export const Table = ({ columns, data, keyField = 'id', emptyMessage = 'No data', renderRow, className = '' }) => {
  if (!data.length) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: 40 }}>
        <p className="text-muted">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className={`table-container ${className}`.trim()}>
      <table className="table">
        <thead>
          <tr>
            {columns.map(col => (
              <th key={col.key} style={{ width: col.width }}>
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map(item => (
            <tr key={item[keyField]}>
              {columns.map(col => (
                <td key={col.key}>
                  {col.render ? col.render(item, item[keyField]) : item[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export const Modal = ({ isOpen, onClose, title, children, size = 'md', className = '' }) => {
  if (!isOpen) return null;

  const sizeClass = size === 'lg' ? 'max-w-2xl' : size === 'sm' ? 'max-w-md' : 'max-w-lg';

  return (
    <div className="loading-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby={title ? 'modal-title' : undefined}>
      <div className={`card ${sizeClass} w-full mx-4 slide-up ${className}`.trim()} onClick={e => e.stopPropagation()}>
        {title && (
          <div className="card-header">
            <h3 id="modal-title" className="card-title">{title}</h3>
            <button onClick={onClose} className="btn-ghost" aria-label="Close" style={{ padding: 4 }}>×</button>
          </div>
        )}
        <div>{children}</div>
      </div>
    </div>
  );
};

export const Tabs = ({ tabs, activeTab, onChange, className = '' }) => (
  <div className={`tabs ${className}`.trim()} role="tablist">
    {tabs.map(tab => (
      <button
        key={tab.id}
        role="tab"
        aria-selected={activeTab === tab.id}
        aria-controls={`${tab.id}-panel`}
        id={`${tab.id}-tab`}
        className={`tab ${activeTab === tab.id ? 'active' : ''}`}
        onClick={() => onChange(tab.id)}
      >
        {tab.label}
      </button>
    ))}
  </div>
);

export const PageHeader = ({ title, subtitle, action, className = '' }) => (
  <div className={`page-header ${className}`.trim()}>
    <div>
      <h1 className="page-title">{title}</h1>
      {subtitle && <p className="page-subtitle">{subtitle}</p>}
    </div>
    {action && <div>{action}</div>}
  </div>
);

export const LoadingState = ({ message = 'Loading...', className = '' }) => (
  <div className={`flex flex-col items-center justify-center gap-3 py-12 ${className}`.trim()}>
    <Spinner size={32} />
    <p className="text-muted">{message}</p>
  </div>
);

export const ErrorState = ({ message, onRetry, className = '' }) => (
  <div className={`card text-center py-8 ${className}`.trim()}>
    <p className="text-danger" style={{ marginBottom: 16 }}>{message}</p>
    {onRetry && <Button variant="primary" onClick={onRetry}>Try Again</Button>}
  </div>
);

export const EmptyState = ({ title, description, action, className = '' }) => (
  <div className={`card text-center py-12 ${className}`.trim()}>
    <h3 style={{ marginBottom: 8 }}>{title}</h3>
    {description && <p className="text-muted" style={{ marginBottom: 16 }}>{description}</p>}
    {action}
  </div>
);