import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { API_URL, getIdToken, USE_FAKE } from '../auth.js';

const INITIAL_TESTS = [
  { id: 'anonymous', title: '1. Unauthenticated Request', expected: 'Unauthorized access blocked.' },
  { id: 'blindness', title: '2. Organizer Blindness', expected: 'No private assignment mapping exposed.' },
  { id: 'spoof', title: '3. Spoofed userId Query', expected: 'JWT identity takes precedence over client-supplied userId.' },
];

async function readResponse(response) {
  try { return await response.json(); } catch { return null; }
}

function containsAssignmentMapping(value, path = '') {
  if (!value || typeof value !== 'object') return [];
  const findings = [];
  for (const [key, child] of Object.entries(value)) {
    const nextPath = path ? `${path}.${key}` : key;
    if (/^(assignments?|draws?|recipient|secretSanta)$/i.test(key)) findings.push(nextPath);
    if (key !== 'exclusions') findings.push(...containsAssignmentMapping(child, nextPath));
  }
  return findings;
}

export default function PeekTestPage() {
  const { eventId } = useParams();
  const [tests, setTests] = useState(INITIAL_TESTS);
  const [running, setRunning] = useState(false);
  const lock = useRef(false);
  const eventEndpoint = `${API_URL}/events/${encodeURIComponent(eventId)}`;

  async function runTest(id) {
    if (USE_FAKE || !API_URL) {
      update(id, { status: 'NOT VERIFIED', detail: USE_FAKE ? 'Live AWS checks are disabled in fake mode.' : 'API URL is not configured.' });
      return;
    }
    try {
      if (id === 'anonymous') {
        const response = await fetch(eventEndpoint);
        const body = await readResponse(response);
        const protectedPayload = response.ok && Boolean(body?.data || body?.eventId);
        update(id, {
          status: response.status === 401 || response.status === 403 ? 'PASS' : protectedPayload ? 'FAIL' : 'NOT VERIFIED',
          http: response.status,
          detail: response.status === 401 || response.status === 403 ? 'The API rejected the request without credentials.' : protectedPayload ? 'The API returned event data without credentials.' : 'Response did not establish whether protected event data was accessible.',
        });
        return;
      }

      const token = await getIdToken();
      const response = await fetch(id === 'spoof'
        ? `${eventEndpoint}/my-draw?userId=privacy-check-spoof-${crypto.randomUUID()}`
        : eventEndpoint, { headers: { Authorization: `Bearer ${token}` } });
      const body = await readResponse(response);
      if (id === 'blindness') {
        const findings = containsAssignmentMapping(body?.data ?? body);
        const resultStatus = !response.ok ? 'NOT VERIFIED' : findings.length ? 'FAIL' : 'PASS';
        update(id, {
          status: resultStatus,
          http: response.status,
          detail: !response.ok ? 'Authenticated event response was unavailable; assignment privacy could not be checked.' : findings.length ? `Potential assignment fields found: ${findings.slice(0, 8).join(', ')}.` : 'Event response contained no assignment, draw, or recipient fields. Exclusion rules were not treated as draw results.',
        });
        return;
      }

      // A response status cannot prove how a deployed Lambda derives identity.
      // The checked-in handler uses verified JWT claims, but runtime source parity
      // is not observable from this request, so never award a false PASS here.
      update(id, {
        status: 'NOT VERIFIED',
        http: response.status,
        detail: response.ok
          ? 'Request completed without displaying assignment data. HTTP status alone cannot prove deployed Lambda identity enforcement.'
          : 'The endpoint response did not establish whether a spoofed query can override JWT identity.',
      });
    } catch (error) {
      update(id, { status: 'NOT VERIFIED', detail: error?.message === 'You are signed out. Please sign in again.' ? 'Cognito session is unavailable.' : 'Network or configuration prevented verification.' });
    }
  }

  function update(id, result) {
    setTests((current) => current.map((test) => test.id === id ? { ...test, ...result } : test));
  }

  async function runAll() {
    if (lock.current) return;
    lock.current = true;
    setRunning(true);
    try {
      for (const test of tests) await runTest(test.id);
    } finally {
      lock.current = false;
      setRunning(false);
    }
  }

  async function runSingle(id) {
    if (lock.current) return;
    lock.current = true;
    setRunning(true);
    try { await runTest(id); } finally { lock.current = false; setRunning(false); }
  }

  return (
    <section className="card privacy-page">
      <Link className="btn btn-ghost btn-small" to={`/event/${eventId}`}>← Back to Event</Link>
      <p className="eyebrow">Security & privacy</p>
      <h2>🔒 Live Privacy Verification</h2>
      <p className="muted">Check how API Gateway and Lambda protect Secret Santa event information and participant assignments.</p>
      {USE_FAKE && <p className="privacy-notice">Live AWS verification requires real backend mode. No simulated results are shown.</p>}
      <button className="btn btn-primary" type="button" disabled={running} onClick={runAll}>{running ? 'Running tests…' : 'Run All Tests'}</button>
      <div className="privacy-tests">
        {tests.map((test) => (
          <article className="privacy-test-card" key={test.id}>
            <header><h3>{test.title}</h3><span className={`privacy-result ${test.status?.toLowerCase().replaceAll(' ', '-') || 'pending'}`}>{test.status || 'NOT RUN'}</span></header>
            <p><strong>Expected:</strong> {test.expected}</p>
            <p><strong>Actual:</strong> {test.http ? `HTTP ${test.http}. ` : ''}{test.detail || 'Run this test to inspect the live API.'}</p>
            <button className="btn btn-secondary btn-small" type="button" disabled={running} onClick={() => runSingle(test.id)}>{running ? 'Please wait…' : 'Run Test'}</button>
            {test.http && <details><summary>Safe technical details</summary><p>Endpoint: {test.id === 'spoof' ? `/events/${eventId}/my-draw?userId=[redacted]` : `/events/${eventId}`}</p><p>HTTP status: {test.http}</p><p>No response body or participant assignment is displayed.</p></details>}
          </article>
        ))}
      </div>
    </section>
  );
}
