import { Route, Routes } from 'react-router-dom';
import '@aws-amplify/ui-react/styles.css';
import { USE_FAKE } from './auth.js';
import AuthScreen from './auth/AuthScreen.jsx';
import Layout from './components/Layout.jsx';
import HomePage from './pages/HomePage.jsx';
import CreateEventPage from './pages/CreateEventPage.jsx';
import JoinEventPage from './pages/JoinEventPage.jsx';
import EventPage from './pages/EventPage.jsx';
import PeekTestPage from './pages/PeekTestPage.jsx';
import WishlistPage from './pages/WishlistPage.jsx';
import RevealPage from './pages/RevealPage.jsx';
import MusicPlayer from './components/MusicPlayer.jsx';

function AppRoutes() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/create" element={<CreateEventPage />} />
        <Route path="/join" element={<JoinEventPage />} />
        <Route path="/join/:eventId" element={<JoinEventPage />} />
        <Route path="/event/:eventId" element={<EventPage />} />
        <Route path="/event/:eventId/privacy-check" element={<PeekTestPage />} />
        <Route path="/event/:eventId/wishlist" element={<WishlistPage />} />
        <Route path="/event/:eventId/reveal" element={<RevealPage />} />
      </Routes>
    </Layout>
  );
}

function ProtectedRoutes() {
  return (
    <Layout>
      <Routes>
        <Route path="/create" element={<CreateEventPage />} />
        <Route path="/join" element={<JoinEventPage />} />
        <Route path="/join/:eventId" element={<JoinEventPage />} />
        <Route path="/event/:eventId" element={<EventPage />} />
        <Route path="/event/:eventId/privacy-check" element={<PeekTestPage />} />
        <Route path="/event/:eventId/wishlist" element={<WishlistPage />} />
        <Route path="/event/:eventId/reveal" element={<RevealPage />} />
      </Routes>
    </Layout>
  );
}

export default function App() {
  // Fake-data mode has no Cognito, so skip the login screen entirely.
  if (USE_FAKE) {
    return <><AppRoutes /><MusicPlayer /></>;
  }

  // The landing page is public. All event routes remain behind Cognito, which
  // preserves the existing sign-in, sign-up, and verification screens.
  return (
    <>
    <Routes>
      <Route path="/" element={<Layout><HomePage /></Layout>} />
      <Route path="*" element={<AuthScreen>{() => <ProtectedRoutes />}</AuthScreen>} />
    </Routes>
    <MusicPlayer />
    </>
  );
}
