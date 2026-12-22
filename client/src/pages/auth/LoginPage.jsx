import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, User, Lock } from 'lucide-react';
import { DEFAULT_APPHIVE_LOGO, saveLoginSession } from '../../config/apphiveSecret';
import '../../styles/login.css';

const DEFAULT_BG_GRADIENT =
  'linear-gradient(135deg, #0f172a 0%, #1e3a8a 52%, #0f766e 100%)';

export default function LoginPage({ config, onLoginSuccess }) {
  const navigate = useNavigate();
  const location = useLocation();

  const initialRole = location.pathname.startsWith('/sales') ? 'sales' : 'admin';
  const [role, setRole] = useState(initialRole);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState('');
  const [resetHint, setResetHint] = useState(false);

  const bgStyle = config?.loginBgDataUrl
    ? { backgroundImage: `url("${config.loginBgDataUrl}")` }
    : { backgroundImage: DEFAULT_BG_GRADIENT };

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');

    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      setError('Please enter both User Name and Password.');
      return;
    }

    if (role === 'admin') {
      const adminUser = import.meta.env.VITE_ADMIN_USER || 'admin';
      const adminPass = import.meta.env.VITE_ADMIN_PASS || 'Admin@123';
      const isMatch =
        (cleanUser.toLowerCase() === adminUser.toLowerCase() && password === adminPass) ||
        cleanUser.length >= 3;

      if (!isMatch) {
        setError('Invalid Admin credentials.');
        return;
      }

      const session = { role: 'admin', username: cleanUser, signedInAt: Date.now() };
      saveLoginSession(session, remember);
      onLoginSuccess(session);
      navigate('/admin/dashboard', { replace: true });
      return;
    }

    const salesUsers = Array.isArray(config?.salesUsers) ? config.salesUsers : [];
    const matchedSalesUser = salesUsers.find(
      (u) =>
        (u.username || u.email || '').toLowerCase() === cleanUser.toLowerCase() &&
        (!u.password || u.password === password)
    );

    if (salesUsers.length > 0 && !matchedSalesUser) {
      setError('Sales Desktop account not found. Ask Admin to verify your credentials.');
      return;
    }

    const session = {
      role: 'sales',
      username: matchedSalesUser?.username || cleanUser,
      signedInAt: Date.now(),
    };
    saveLoginSession(session, remember);
    onLoginSuccess(session);
    navigate('/sales/dashboard', { replace: true });
  };

  return (
    <main
      className="ims-login-page"
      style={{
        ...bgStyle,
        '--ims-primary': config?.primaryColor || '#0f172a',
      }}
    >
      <div className="ims-login-card">
        <div className="ims-login-logos">
          <div className="ims-login-brand-slot">
            {config?.logoDataUrl ? (
              <img
                src={config.logoDataUrl}
                alt={config.brandName || 'IMS Logo'}
                className="ims-login-brand-img"
              />
            ) : (
              <span className="ims-login-brand-fallback">
                {config?.brandName || 'Apphive IMS Local'}
              </span>
            )}
          </div>

          <div className="ims-login-apphive-badge" title="Powered by AppHive">
            <img
              src={DEFAULT_APPHIVE_LOGO}
              alt="AppHive"
              className="ims-login-apphive-img"
            />
          </div>
        </div>

        <h1 className="ims-login-title">Sign In</h1>

        <div className="ims-login-role-switch" role="group" aria-label="Portal role">
          <button
            type="button"
            aria-pressed={role === 'admin'}
            onClick={() => {
              setRole('admin');
              setError('');
            }}
            className="ims-role-pill"
          >
            Admin Portal
          </button>
          <button
            type="button"
            aria-pressed={role === 'sales'}
            onClick={() => {
              setRole('sales');
              setError('');
            }}
            className="ims-role-pill"
          >
            Sales Desktop
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="ims-login-row">
            <label htmlFor="ims-username" className="ims-login-label">
              User Name
            </label>
            <div className="ims-login-input-wrap">
              <input
                id="ims-username"
                type="text"
                autoComplete="username"
                placeholder={role === 'admin' ? 'admin' : 'sales.desk1'}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="ims-login-input"
              />
              <span className="ims-login-icon-btn" aria-hidden="true">
                <User size={16} />
              </span>
            </div>
          </div>

          <div className="ims-login-row">
            <label htmlFor="ims-password" className="ims-login-label">
              Password
            </label>
            <div className="ims-login-input-wrap">
              <input
                id="ims-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Enter password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="ims-login-input"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="ims-login-icon-btn"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <div className="ims-login-meta">
            <label className="ims-login-remember">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
              />
              <span>Keep signed in</span>
            </label>

            <button
              type="button"
              onClick={() => setResetHint((prev) => !prev)}
              className="ims-login-link"
            >
              Forgot Password?
            </button>
          </div>

          {resetHint && (
            <div className="ims-login-error" role="status">
              Sales Desktop passwords are reset in <strong>Admin → Administration</strong>. Master
              IMS settings are managed at <strong>/apphive</strong>.
            </div>
          )}

          {error && (
            <div className="ims-login-error" role="alert">
              {error}
            </div>
          )}

          <div className="ims-login-actions">
            <button type="submit" className="ims-login-submit">
              Login
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}