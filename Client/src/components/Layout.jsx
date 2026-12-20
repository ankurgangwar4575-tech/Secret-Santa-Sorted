import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { signOut } from 'aws-amplify/auth';
import { getCurrentUser } from '../api.js';
import { USE_FAKE } from '../auth.js';
import Snowflakes from './Snowflakes.jsx';
import { ToastProvider } from './Toast.jsx';
import Footer from './Footer.jsx';

function BrandMark() {
  return (
    <svg width="34" height="34" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <rect x="6" y="20" width="36" height="22" rx="4" fill="#d9a441" />
      <rect x="6" y="14" width="36" height="9" rx="3" fill="#1e5c3a" />
      <rect x="21" y="14" width="6" height="28" fill="#f3d488" />
      <path d="M24 14c-5-7-12-4-12-4s2 7 7 7h5zm0 0c5-7 12-4 12-4s-2 7-7 7h-5z" fill="#f7ecd7" />
    </svg>
  );
}

export default function Layout({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [user, setUser] = useState(null);
  const [authStatus, setAuthStatus] = useState('loading');

  async function handleSignOut() {
    try {
      if (!USE_FAKE) await signOut();
      setUser(null);
      setAuthStatus('unauthenticated');
      navigate('/', { replace: true });
    } catch (error) {
      // Keep the current signed-in view if Cognito could not end the session.
      console.error('Sign out failed:', error);
    }
  }

  useEffect(() => {
    getCurrentUser()
      .then((currentUser) => {
        setUser(currentUser);
        setAuthStatus('authenticated');
      })
      .catch(() => {
        setUser(null);
        setAuthStatus('unauthenticated');
      });
  }, []);

  useEffect(() => {
    if (!location.hash) {
      window.scrollTo({ top: 0, behavior: 'auto' });
      return undefined;
    }
    const targetId = decodeURIComponent(location.hash.slice(1));
    const timeout = window.setTimeout(() => {
      document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
    return () => window.clearTimeout(timeout);
  }, [location.pathname, location.hash]);

  return (
    <ToastProvider>
      <div className="app-shell">
        <Snowflakes />
        <header className="header flex items-center justify-between gap-4">
          <Link className="brand" to="/">
            <BrandMark />
            <span>
              <h1>Secret Santa, Sorted</h1>
              <p>Draw names. Keep secrets. Spread joy.</p>
            </span>
          </Link>
          <div className="header-actions">
          <Link className="header-home-link" to="/" aria-label="Go to home">Home</Link>
          <div className="user-chip">
            {authStatus === 'loading' ? (
              <span aria-live="polite">Checking account…</span>
            ) : user ? (
              <details className="profile-menu">
                <summary aria-label="Open profile menu">
                  <span className="profile-avatar" aria-hidden="true">
                    {(user.name || '?').slice(0, 1).toUpperCase()}
                  </span>
                  <span className="profile-copy">
                    <small>Signed in as</small>
                    <strong>{user.name || 'Santa’s helper'}</strong>
                  </span>
                  <span className="chevron" aria-hidden="true">⌄</span>
                </summary>
                <div className="profile-popover">
                  <span className="profile-email">{user.name || 'Account'}</span>
                  <span className="profile-menu-item">Account</span>
                  {!USE_FAKE ? (
                    <button className="profile-signout" type="button" onClick={handleSignOut}>
                      Sign out
                    </button>
                  ) : (
                    <span className="profile-demo">Demo mode</span>
                  )}
                </div>
              </details>
            ) : (
              <Link className="btn btn-ghost" to="/create">
                Sign in
              </Link>
            )}
          </div>
          </div>
        </header>
        <main className="page">{children}</main>
        <Footer />
      </div>
    </ToastProvider>
  );
}
