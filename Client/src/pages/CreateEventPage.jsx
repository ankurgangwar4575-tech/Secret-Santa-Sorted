import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createEvent } from '../api.js';
import { useToast } from '../components/Toast.jsx';

export default function CreateEventPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [name, setName] = useState('');
  const [yourName, setYourName] = useState('');
  const [budget, setBudget] = useState('1500');
  const [date, setDate] = useState('2026-12-25');
  const [saving, setSaving] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const event = await createEvent({ name, budget, date, organizerName: yourName });
      toast.success('Event created — share the invite link with your friends.');
      navigate(`/event/${event.eventId}`);
    } catch (err) {
      toast.error(err.message);
      setSaving(false);
    }
  }

  return (
    <section className="card form-card mx-auto max-w-2xl rounded-3xl border border-white/60 p-6 shadow-xl sm:p-10">
      <p className="eyebrow">Start a new circle</p>
      <h2>Create your event</h2>
      <p className="muted">You’ll be the organizer. Invite friends with one private link when you’re ready.</p>
      <form className="stack grid gap-5" onSubmit={onSubmit}>
        <label>
          Event name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Office friends 2026"
            required
          />
        </label>
        <label>
          Your name (members will see this)
          <input
            value={yourName}
            onChange={(e) => setYourName(e.target.value)}
            placeholder="What should friends call you?"
            required
          />
        </label>
        <label>
          Budget (₹)
          <input
            type="number"
            min="1"
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
            required
          />
        </label>
        <label>
          Gift exchange date
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </label>
        <button className="btn btn-primary" type="submit" disabled={saving}>
          {saving ? 'Creating…' : 'Create event'}
        </button>
      </form>
    </section>
  );
}
