import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { getCurrentUser, joinEvent } from '../api.js';
import { useToast } from '../components/Toast.jsx';

// Invite links look like:  /#/join/<eventId>?code=<INVITECODE>
// (HashRouter keeps the route inside the URL hash so static hosts never 404.)
// The /join page (no event id) accepts a pasted link, "eventId CODE",
// or a bare invite code.
function parseInviteInput(text) {
  const t = (text || '').trim();
  if (!t) return { eventId: '', inviteCode: '' };

  // Pasted link or URL, hash or path style: grab the id after /join/
  // and the ?code= param. Works for "#/join/..", "/join/.." and bare
  // "join/.." fragments alike.
  const idMatch = t.match(/(?:^|[/#])join\/([^/?#\s]+)/i);
  const codeMatch = t.match(/[?&#]code=([^&#\s]+)/i);
  if (idMatch) {
    return {
      eventId: decodeURIComponent(idMatch[1]),
      inviteCode: codeMatch ? decodeURIComponent(codeMatch[1]) : '',
    };
  }

  // Or two plain values: "<eventId> <code>" (space or comma separated).
  const parts = t.split(/[\s,]+/).filter(Boolean);
  if (parts.length >= 2) {
    return { eventId: parts[0], inviteCode: parts[1] };
  }

  // A single bare value: treat it as both the event id and the invite
  // code. In fake/demo mode they are the same string, so this joins
  // straight away; against the real API the server returns a clear
  // "Event not found" because invite codes cannot be resolved to an
  // event id without the full link.
  return { eventId: parts[0] || '', inviteCode: parts[0] || '' };
}

export default function JoinEventPage() {
  const { eventId: eventIdFromUrl } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [name, setName] = useState('');
  const [inviteCode, setInviteCode] = useState(searchParams.get('code') || '');
  const [linkInput, setLinkInput] = useState('');
  const [saving, setSaving] = useState(false);
  const autoJoined = useRef(false);

  // Pre-fill the name from the signed-in account (email prefix if needed).
  useEffect(() => {
    getCurrentUser()
      .then((user) => {
        const display = user.name && !user.name.includes('@')
          ? user.name
          : (user.email || user.name || '').split('@')[0];
        setName((prev) => prev || display);
      })
      .catch(() => {});
  }, []);

  async function doJoin(targetEventId, code, displayName) {
    setSaving(true);
    try {
      const result = await joinEvent(targetEventId, {
        inviteCode: code,
        name: displayName,
      });
      toast.success('You joined the event.');
      navigate(`/event/${result.eventId}`);
    } catch (err) {
      toast.error(err.message);
      setSaving(false);
    }
  }

  // Came via /join/<eventId>?code=... -> join straight away, once the
  // signed-in user's name is known. No extra screens, no re-login.
  useEffect(() => {
    if (!eventIdFromUrl || !inviteCode || !name || autoJoined.current) return;
    autoJoined.current = true;
    doJoin(eventIdFromUrl, inviteCode, name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventIdFromUrl, inviteCode, name]);

  function onOpenLink(e) {
    e.preventDefault();
    const { eventId, inviteCode: code } = parseInviteInput(linkInput);
    if (!eventId) {
      toast.error('Paste the full invite link your friend sent you.');
      return;
    }
    const params = code ? `?code=${encodeURIComponent(code)}` : '';
    navigate(`/join/${encodeURIComponent(eventId)}${params}`);
  }

  function onSubmit(e) {
    e.preventDefault();
    if (!eventIdFromUrl) return;
    doJoin(eventIdFromUrl, inviteCode, name);
  }

  // ---- Mode 1: no event id -> ask for the invite link ----
  if (!eventIdFromUrl) {
    return (
      <section className="card form-card">
        <p className="eyebrow">You’re invited</p>
        <h2>Join an event</h2>
        <p className="muted">
          Paste the invite link your friend sent you (it looks like
          /#/join/…?code=…).
        </p>
        <form className="stack" onSubmit={onOpenLink}>
          <label>
            Invite link
            <input
              value={linkInput}
              onChange={(e) => setLinkInput(e.target.value)}
              placeholder="https://your-site.com/#/join/abc123?code=A1B2C3D4"
              required
            />
          </label>
          <button className="btn btn-primary" type="submit">
            Continue
          </button>
        </form>
      </section>
    );
  }

  // ---- Mode 2: event id in the URL -> confirm name + code, then join ----
  return (
    <section className="card form-card">
      <p className="eyebrow">You’re invited</p>
      <h2>Join an event</h2>
      <p className="muted">You are signed in. Confirm your name and join.</p>
      {saving ? <p className="muted">Joining…</p> : null}
      <form className="stack" onSubmit={onSubmit}>
        <label>
          Your name (members will see this)
          <input value={name} onChange={(e) => setName(e.target.value)} required />
        </label>
        <label>
          Invite code
          <input
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value)}
            placeholder="From the invite link"
            required
          />
        </label>
        <button className="btn btn-primary" type="submit" disabled={saving}>
          {saving ? 'Joining…' : 'Join event'}
        </button>
      </form>
    </section>
  );
}
