import { useEffect, useRef, useState } from 'react';

const MUSIC_URL = '/music/christmas.mp3';
const VOLUME_KEY = 'secret-santa-music-volume';
const DEFAULT_VOLUME = 0.15;

function readVolume() {
  try {
    const saved = Number(window.localStorage.getItem(VOLUME_KEY));
    return Number.isFinite(saved) && saved >= 0 && saved <= 1 ? saved : DEFAULT_VOLUME;
  } catch {
    return DEFAULT_VOLUME;
  }
}

export default function MusicPlayer() {
  const audioRef = useRef(null);
  const fadeRef = useRef(null);
  const playerRef = useRef(null);
  const [volume, setVolume] = useState(readVolume);
  const [playing, setPlaying] = useState(false);
  const [message, setMessage] = useState('');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const audio = new Audio(MUSIC_URL);
    audio.loop = true;
    audio.preload = 'none';
    audio.volume = 0;
    audioRef.current = audio;
    const onError = () => {
      setPlaying(false);
      setMessage('Add a Christmas MP3 to enable music.');
    };
    audio.addEventListener('error', onError);
    return () => {
      window.clearInterval(fadeRef.current);
      audio.pause();
      audio.removeEventListener('error', onError);
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    try { window.localStorage.setItem(VOLUME_KEY, String(volume)); } catch { /* Storage can be disabled. */ }
    if (audioRef.current && playing) audioRef.current.volume = volume;
  }, [volume, playing]);

  useEffect(() => {
    if (!open) return undefined;
    const closeOutside = (event) => {
      if (!playerRef.current?.contains(event.target)) setOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  async function togglePlayback() {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      window.clearInterval(fadeRef.current);
      audio.pause();
      setPlaying(false);
      setMessage('');
      return;
    }

    setMessage('');
    audio.volume = 0;
    try {
      await audio.play();
      setPlaying(true);
      const startedAt = Date.now();
      window.clearInterval(fadeRef.current);
      fadeRef.current = window.setInterval(() => {
        const progress = Math.min((Date.now() - startedAt) / 2500, 1);
        if (audioRef.current) audioRef.current.volume = volume * progress;
        if (progress >= 1) window.clearInterval(fadeRef.current);
      }, 50);
    } catch {
      setPlaying(false);
      setMessage('Music could not start. Please try again.');
    }
  }

  return (
    <aside className="music-player" ref={playerRef} aria-label="Christmas background music">
      <button className={`music-player__toggle${playing ? ' is-playing' : ''}`} type="button" onClick={() => setOpen((value) => !value)} aria-label="Music controls" aria-expanded={open} aria-haspopup="dialog">
        <span aria-hidden="true">🎵</span>
      </button>
      {open && <div className="music-player__popover" role="dialog" aria-label="Music controls">
        <div className="music-player__popover-head">
          <span className="music-player__state">{playing ? 'Playing softly' : 'Paused'}</span>
          <button className="music-player__play" type="button" onClick={togglePlayback}>{playing ? 'Pause' : 'Play'}</button>
        </div>
        <label className="music-player__volume">
          <span>Volume</span>
          <input type="range" min="0" max="1" step="0.01" value={volume} onChange={(event) => setVolume(Number(event.target.value))} />
        </label>
        {message && <span className="music-player__message" role="status">{message}</span>}
      </div>}
    </aside>
  );
}
