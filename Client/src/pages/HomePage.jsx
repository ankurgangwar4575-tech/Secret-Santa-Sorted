import { Link } from 'react-router-dom';

function StepIcon({ children }) {
  return <span className="step-icon">{children}</span>;
}

const STEPS = [
  {
    title: 'Create or join',
    text: 'Start an event and share the invite link, or paste a friend’s link to join theirs.',
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    title: 'Add wishlists & rules',
    text: 'Everyone adds gift ideas privately. The organizer can mark pairs who must not draw each other.',
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M20 6 9 17l-5-5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    title: 'Draw & reveal',
    text: 'One fair circle, then each person privately reveals only their own Santa.',
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="4" y="10" width="16" height="10" rx="2" stroke="currentColor" strokeWidth="2" />
        <path d="M12 10v10M4 14h16" stroke="currentColor" strokeWidth="2" />
        <path d="M12 10c-2-3-5-1.5-5-1.5S8.5 10 11 10h1zm0 0c2-3 5-1.5 5-1.5S15.5 10 13 10h-1z" fill="currentColor" />
      </svg>
    ),
  },
];

export default function HomePage() {
  return (
    <>
      <section className="hero hero-home relative isolate overflow-hidden rounded-[2rem] border border-white/15 shadow-2xl">
        <div className="hero-copy relative z-10 max-w-3xl">
          <p className="eyebrow">A more thoughtful Secret Santa</p>
          <h2 className="text-5xl font-semibold leading-[1.04] tracking-tight sm:text-6xl lg:text-7xl">Make Christmas Magical, Even From Miles Apart.</h2>
          <p className="tagline mt-5 text-lg leading-relaxed sm:text-xl">Draw names. Share wishlists. Keep surprises alive, wherever your circle calls home.</p>
          <div className="row hero-actions mt-8 flex flex-wrap gap-3">
            <Link className="btn btn-primary half" to="/create">Create an event <span aria-hidden="true">→</span></Link>
            <Link className="btn btn-secondary half" to="/join">Join with an invite</Link>
          </div>
          <p className="hero-proof"><span aria-hidden="true">✦</span> Private by design - even organizers cannot peek.</p>
        </div>
        <div className="hero-art" aria-hidden="true">
          <span className="ornament ornament-one" />
          <span className="ornament ornament-two" />
          <div className="gift-illustration">
            <span className="gift-bow" />
            <span className="gift-ribbon-v" />
            <span className="gift-ribbon-h" />
            <span className="gift-tag">For you</span>
          </div>
          <span className="spark spark-one">✦</span><span className="spark spark-two">✦</span>
        </div>
      </section>

      <section className="home-section how-section py-4 sm:py-8" id="how-it-works">
        <div className="section-heading">
          <p className="eyebrow">Simple by design</p>
          <h3>All the magic, none of the admin.</h3>
          <p>Set the circle in motion in three calm, private steps.</p>
        </div>
        <ol className="steps grid grid-cols-1 gap-5 md:grid-cols-3">
          {STEPS.map((step, i) => (
            <li className="step" key={step.title}>
              <span className="step-number">0{i + 1}</span>
              <StepIcon>{step.icon}</StepIcon>
              <div>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="trust-grid grid grid-cols-1 gap-4 md:grid-cols-3">
        <article className="trust-card"><span className="trust-icon">⌁</span><h3>Private reveals</h3><p>Every match stays between you and the person you draw.</p></article>
        <article className="trust-card"><span className="trust-icon">♡</span><h3>Thoughtful gifting</h3><p>Wishlists make every surprise feel personal, never guesswork.</p></article>
        <article className="trust-card"><span className="trust-icon">✦</span><h3>Fair circles</h3><p>Smart exclusions keep couples, flatmates, and siblings apart.</p></article>
      </section>

      <section className="home-cta flex-col rounded-3xl sm:flex-row">
        <div>
          <p className="eyebrow">Ready when your people are</p>
          <h3>Make this year’s exchange one to remember.</h3>
          <p>Bring your circle together, wherever everyone happens to be.</p>
        </div>
        <div className="home-cta-actions">
          <Link className="btn btn-primary" to="/create">Start a new circle</Link>
          <Link className="text-link" to="/event/evt-friends-2026">Explore the demo <span aria-hidden="true">→</span></Link>
        </div>
      </section>
    </>
  );
}
