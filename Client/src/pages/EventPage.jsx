import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  addExclusion,
  drawEvent,
  dropoutMember,
  getCurrentUser,
  getEvent,
  listMembers,
} from '../api.js';
import EmptyState from '../components/EmptyState.jsx';
import { SkeletonCard } from '../components/Skeleton.jsx';
import { useToast } from '../components/Toast.jsx';
import { downloadEventIcs, getWhatsAppInviteUrl } from '../utils/share.js';

const AVATAR_COLORS = 6;

function avatarIndex(userId) {
  let hash = 0;
  for (const ch of String(userId)) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return hash % AVATAR_COLORS;
}

function initials(name) {
  const parts = String(name || '?').trim().split(/\s+/);
  const first = parts[0]?.[0] || '?';
  const second = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + second).toUpperCase();
}

function Avatar({ userId, name }) {
  return (
    <span
      className={`avatar avatar-${avatarIndex(userId)}`}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}

function CopyInviteButton({ text }) {
  const [copied, setCopied] = useState(false);

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  return (
    <button
      type="button"
      className={`btn btn-ghost btn-small copy-btn ${copied ? 'is-copied' : ''}`}
      onClick={onCopy}
    >
      {copied ? 'Copied' : 'Copy link'}
    </button>
  );
}

export default function EventPage() {
  const { eventId } = useParams();
  const toast = useToast();
  const [user, setUser] = useState(null);
  const [event, setEvent] = useState(null);
  const [members, setMembers] = useState([]);
  const [personA, setPersonA] = useState('');
  const [personB, setPersonB] = useState('');
  const [dropoutId, setDropoutId] = useState('');
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  async function load() {
    const [current, ev, list] = await Promise.all([
      getCurrentUser(),
      getEvent(eventId),
      listMembers(eventId),
    ]);
    setUser(current);
    setEvent(ev);
    setMembers(list);
  }

  useEffect(() => {
    setLoading(true);
    setLoadError('');
    load()
      .catch((err) => setLoadError(err.message))
      .finally(() => setLoading(false));
  }, [eventId]);

  const isOrganizer = user && event && user.userId === event.organizerId;
  const activeMembers = members.filter((m) => m.active);
  const nameById = useMemo(
    () => Object.fromEntries(members.map((m) => [m.userId, m.name])),
    [members],
  );

  async function onAddPair(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await addExclusion(eventId, personA, personB);
      setPersonA('');
      setPersonB('');
      await load();
      toast.success('Not-allowed pair saved.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function onDraw() {
    setBusy(true);
    try {
      await drawEvent(eventId);
      await load();
      toast.success('Draw complete. Each person can now open Reveal to see only their match.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function confirmDropout() {
    setBusy(true);
    try {
      const result = await dropoutMember(eventId, dropoutId);
      setShowConfirm(false);
      setDropoutId('');
      await load();
      toast.success(result.message);
    } catch (err) {
      toast.error(err.message);
      setShowConfirm(false);
    } finally {
      setBusy(false);
    }
  }

  if (loading && !event) {
    return (
      <>
        <SkeletonCard />
        <SkeletonCard />
      </>
    );
  }

  if (!event) {
    return (
      <section className="card">
        <EmptyState icon="snow" title="Could not load event">
          {loadError || 'Something went wrong.'}
        </EmptyState>
      </section>
    );
  }

  const inviteLink = `${window.location.origin}/join/${eventId}?code=${event.inviteCode}`;

  return (
    <>
      <section className="card">
        <div className="event-head">
          <div>
            <h2>{event.name}</h2>
            <p className="muted">
              Budget ₹{event.budget} · {event.date}
            </p>
          </div>
          <span className={`badge ${event.status === 'drawn' ? 'badge-drawn' : 'badge-open'}`}>
            {event.status === 'drawn' ? 'Drawn' : 'Open'}
          </span>
        </div>
        <div className="invite-box" style={{ marginTop: 12 }}>
          <span className="invite-link">{inviteLink}</span>
          <CopyInviteButton text={inviteLink} />
        </div>
        <div className="row" style={{ marginTop: 12 }}>
          <a className="btn btn-secondary half" href={getWhatsAppInviteUrl(event, inviteLink)} target="_blank" rel="noreferrer">Share on WhatsApp</a>
          <button className="btn btn-ghost half" type="button" onClick={() => {
            try {
              downloadEventIcs(event, inviteLink);
              toast.success('Calendar event downloaded.');
            } catch (error) {
              toast.error(error.message || 'Could not create the calendar file.');
            }
          }}>Add to Calendar (.ics)</button>
        </div>
        <div className="row" style={{ marginTop: 14 }}>
          <Link className="btn btn-primary half" to={`/event/${eventId}/wishlist`}>
            My wishlist
          </Link>
          <Link className="btn btn-secondary half" to={`/event/${eventId}/reveal`}>
            Reveal
          </Link>
        </div>
        <div style={{ marginTop: 12 }}>
          <Link className="btn btn-ghost btn-small" to={`/event/${eventId}/privacy-check`}>Privacy Check</Link>
        </div>
      </section>

      <section className="card">
        <h3>Members</h3>
        {activeMembers.length === 0 ? (
          <EmptyState icon="users" title="No members yet">
            Share the invite link so friends can join your circle.
          </EmptyState>
        ) : (
          <ul className="member-list">
            {members.map((m) => (
              <li key={m.userId}>
                <span className="member-name">
                  <Avatar userId={m.userId} name={m.name} />
                  <span className="who">
                    {m.name}
                    {m.userId === event.organizerId ? ' (organizer)' : ''}
                  </span>
                </span>
                <span className={m.active ? 'pill' : 'pill pill-quiet'}>
                  {m.active ? 'Active' : 'Dropped out'}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {isOrganizer ? (
        <section className="card">
          <h3>Not-allowed pairs</h3>
          <p className="muted">Pick two people who must not give to each other, for example a couple.</p>
          {event.exclusions.length === 0 ? (
            <EmptyState icon="lock" title="No pairs yet">
              Everyone can draw anyone until you add a pair.
            </EmptyState>
          ) : (
            <ul className="member-list">
              {event.exclusions.map(([a, b]) => (
                <li key={`${a}-${b}`}>
                  <span className="member-name">
                    <Avatar userId={a} name={nameById[a]} />
                    <span className="who">
                      {nameById[a] || a} and {nameById[b] || b}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {event.status === 'open' ? (
            <form className="stack" onSubmit={onAddPair} style={{ marginTop: 14 }}>
              <label>
                First person
                <select value={personA} onChange={(e) => setPersonA(e.target.value)} required>
                  <option value="">Pick someone</option>
                  {activeMembers.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Second person
                <select value={personB} onChange={(e) => setPersonB(e.target.value)} required>
                  <option value="">Pick someone</option>
                  {activeMembers.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>
              <button className="btn btn-ghost" type="submit" disabled={busy}>
                Add not-allowed pair
              </button>
            </form>
          ) : (
            <p className="muted">The draw already happened, so pairs cannot be changed.</p>
          )}
        </section>
      ) : null}

      {isOrganizer ? (
        <section className="card">
          <h3>Draw</h3>
          <p className="muted">
            Makes one big circle. Nobody gets themselves. Not-allowed pairs are skipped. After this,
            even you cannot see other people’s matches.
          </p>
          <button
            className="btn btn-primary"
            type="button"
            onClick={onDraw}
            disabled={busy || event.status === 'drawn'}
          >
            {event.status === 'drawn' ? 'Already drawn' : busy ? 'Working…' : 'Draw'}
          </button>
        </section>
      ) : null}

      {isOrganizer ? (
        <section className="card">
          <h3>Someone dropped out</h3>
          <p className="muted">
            We will change as few assignments as possible. Only the people who got a new match are told.
          </p>
          <label>
            Member
            <select value={dropoutId} onChange={(e) => setDropoutId(e.target.value)}>
              <option value="">Pick someone</option>
              {activeMembers
                .filter((m) => m.userId !== event.organizerId)
                .map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.name}
                  </option>
                ))}
            </select>
          </label>
          <button
            className="btn btn-secondary"
            type="button"
            style={{ marginTop: 12 }}
            onClick={() => {
              if (!dropoutId) {
                toast.error('Pick the person who dropped out.');
                return;
              }
              setShowConfirm(true);
            }}
            disabled={busy}
          >
            Dropout
          </button>
        </section>
      ) : null}

      {showConfirm ? (
        <div className="modal-backdrop">
          <div className="modal" role="dialog" aria-modal="true" aria-label="Confirm dropout">
            <h3>Confirm dropout</h3>
            <p className="muted">
              Remove {nameById[dropoutId] || 'this person'} and reconnect the gift circle with as few
              changes as possible?
            </p>
            <div className="stack">
              <button className="btn btn-danger" type="button" onClick={confirmDropout} disabled={busy}>
                Yes, remove them
              </button>
              <button className="btn btn-ghost" type="button" onClick={() => setShowConfirm(false)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
