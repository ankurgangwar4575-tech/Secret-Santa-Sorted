import { Link, useLocation, useNavigate } from 'react-router-dom';

function Tree() {
  return (
    <svg viewBox="0 0 88 118" aria-hidden="true" focusable="false">
      <rect x="39" y="92" width="10" height="20" rx="2" fill="#7a4930" />
      <path d="M44 6 15 49h16L8 82h25v10h22V82h25L57 49h16z" fill="#164b3b" />
      <path d="m44 19 5 12 13 1-10 9 3 13-11-7-11 7 3-13-10-9 13-1z" fill="#d9b15f" />
      <circle cx="28" cy="65" r="4" fill="#a92835" />
      <circle cx="58" cy="67" r="4" fill="#d9b15f" />
    </svg>
  );
}

export default function Footer() {
  const location = useLocation();
  const navigate = useNavigate();

  function goToHowItWorks(event) {
    event.preventDefault();
    if (location.pathname === '/') {
      document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (location.hash !== '#how-it-works') navigate('/#how-it-works', { replace: true });
      return;
    }
    navigate('/#how-it-works');
  }

  function goToHome(event) {
    event.preventDefault();
    if (location.pathname === '/') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (location.hash) navigate('/', { replace: true });
      return;
    }
    navigate('/');
  }

  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <div className="footer-brand">
          <p className="footer-kicker">A little holiday magic</p>
          <h2>Secret Santa, Sorted</h2>
          <p>Private wishlists and joyful surprises for every kind of Christmas circle.</p>
        </div>
        <nav className="footer-nav" aria-label="Footer navigation">
          <div>
            <p>Explore</p>
            <Link to="/" onClick={goToHome}>Home</Link>
            <Link to="/create">Create an event</Link>
            <Link to="/join">Join an event</Link>
          </div>
          <div>
            <p>Good to know</p>
            <Link to="/#how-it-works" onClick={goToHowItWorks}>How it works</Link>
            <span>Private by design</span>
          </div>
        </nav>
        <div className="footer-scene" aria-hidden="true">
          <span className="footer-snow footer-snow-one">✦</span>
          <span className="footer-snow footer-snow-two">✦</span>
          <div className="footer-gift"><i /><b /></div>
          <Tree />
        </div>
      </div>
      <div className="footer-bottom">© 2026 Secret Santa, Sorted. All rights reserved.</div>
    </footer>
  );
}
