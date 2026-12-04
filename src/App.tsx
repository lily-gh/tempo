import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { AudioEngine, type BeatEvent, type RhythmConfig } from './audio';
import { SHOW_INSTALL_ON_DESKTOP } from './config';

type Theme = 'light' | 'dark';
type Preferences = RhythmConfig & { volume: number; theme: Theme; keepAwake: boolean };
type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
};
const defaults: Preferences = {
  bpm: 120,
  beats: 4,
  division: 1,
  pattern: ['tick', 'tick', 'tick', 'bell'],
  bell: true,
  volume: 70,
  theme: 'light',
  keepAwake: true,
};
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
function loadPreferences(): Preferences {
  try {
    const p = JSON.parse(localStorage.getItem('tempo.preferences') || '{}');
    const beats = clamp(Math.round(Number(p.beats) || 4), 1, 12);
    return {
      ...defaults,
      bpm: clamp(Math.round(Number(p.bpm) || 120), 30, 300),
      beats,
      division: [1, 2, 3, 4].includes(p.division) ? p.division : 1,
      pattern: Array.from({ length: beats }, (_, i) =>
        p.pattern?.[i] === 'bell'
          ? 'bell'
          : p.pattern?.[i] !== undefined
            ? 'tick'
            : i === beats - 1
              ? 'bell'
              : 'tick',
      ),
      bell: p.bell !== false,
      volume: Number.isFinite(p.volume) ? clamp(p.volume, 0, 100) : 70,
      theme: p.theme === 'dark' ? 'dark' : 'light',
      keepAwake: p.keepAwake !== false,
    };
  } catch {
    return defaults;
  }
}
function Icon({ name, size = 20, ...props }: { name: string; size?: number; className?: string }) {
  const paths: Record<string, React.ReactNode> = {
    metronome: (
      <>
        <path d="M6 20h13L13 3h-3L4 20" />
        <path d="m10 15 9-10M8 10h6" />
        <circle cx="17" cy="7" r="1.7" />
      </>
    ),
    sun: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
      </>
    ),
    moon: <path d="M20.7 13.1A8.6 8.6 0 0 1 10.9 3.3 8.7 8.7 0 1 0 20.7 13.1Z" />,
    settings: (
      <>
        <path d="M4 7h8m4 0h4M4 17h3m4 0h9" />
        <circle cx="14" cy="7" r="2" />
        <circle cx="9" cy="17" r="2" />
      </>
    ),
    bell: (
      <>
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
        <path d="M12 2V1" />
      </>
    ),
    'bell-off': (
      <>
        <path d="M6.3 6.3A6 6 0 0 0 6 8c0 7-3 7-3 9h14M9.3 2.65A6 6 0 0 1 18 8c0 2.7.45 4.4 1.02 5.57M10 21h4M12 2V1" />
        <path d="m3 3 18 18" />
      </>
    ),
    volume: (
      <>
        <path d="m11 4-6 5H2v6h3l6 5ZM15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14" />
      </>
    ),
    mute: (
      <>
        <path d="m11 4-6 5H2v6h3l6 5ZM16 9l6 6m0-6-6 6" />
      </>
    ),
    download: (
      <>
        <path d="M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4" />
      </>
    ),
    close: <path d="m6 6 12 12M6 18 18 6" />,
    plus: <path d="M12 5v14M5 12h14" />,
    minus: <path d="M5 12h14" />,
    play: <path d="m9 5 11 7-11 7Z" />,
    pause: (
      <>
        <path d="M8 5v14M16 5v14" />
      </>
    ),
    tap: (
      <>
        <path d="M9 12V5a2 2 0 0 1 4 0v7-3a2 2 0 0 1 4 0v3-1a2 2 0 0 1 4 0v5c0 4-3 6-7 6-3 0-5-2-7-5l-3-4a2 2 0 0 1 3-2l2 2" />
      </>
    ),
    note: (
      <>
        <path d="M10 17V4l10-2v13M10 7l10-2" />
        <ellipse cx="6.5" cy="18" rx="3.5" ry="2.5" />
        <ellipse cx="16.5" cy="16" rx="3.5" ry="2.5" />
      </>
    ),
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={name === 'play' ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {paths[name]}
    </svg>
  );
}
function BellIcon({ enabled, size = 20 }: { enabled: boolean; size?: number }) {
  return (
    <span
      className={`bell-symbol ${enabled ? '' : 'is-off'}`}
      style={{ width: size, height: size }}
    >
      <Icon name="bell" size={size} className="bell-symbol-on" />
      <Icon name="bell-off" size={size} className="bell-symbol-off" />
    </span>
  );
}
function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      className="toggle"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
    >
      <span />
    </button>
  );
}
const themeOptions: { value: Theme; label: string; icon: string }[] = [
  { value: 'light', label: 'Warm cream', icon: 'sun' },
  { value: 'dark', label: 'Catppuccin Mocha', icon: 'moon' },
];

function ThemeSelect({ value, onChange }: { value: Theme; onChange: (theme: Theme) => void }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const container = useRef<HTMLDivElement>(null);
  const selected = themeOptions.findIndex((option) => option.value === value);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open]);

  const choose = (index: number) => {
    onChange(themeOptions[index].value);
    setOpen(false);
  };

  return (
    <div
      className={`theme-select ${open ? 'is-open' : ''}`}
      ref={container}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <button
        id="theme"
        type="button"
        className="theme-select-trigger"
        role="combobox"
        aria-labelledby="appearance-label theme-value"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls="theme-options"
        aria-activedescendant={open ? `theme-option-${active}` : undefined}
        onClick={() => {
          setActive(selected);
          setOpen(!open);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setActive(
              open
                ? (active + (event.key === 'ArrowDown' ? 1 : -1) + themeOptions.length) %
                    themeOptions.length
                : selected,
            );
            setOpen(true);
          } else if (event.key === 'Home' || event.key === 'End') {
            event.preventDefault();
            setActive(event.key === 'Home' ? 0 : themeOptions.length - 1);
            setOpen(true);
          } else if ((event.key === 'Enter' || event.key === ' ') && open) {
            event.preventDefault();
            choose(active);
          } else if (event.key === 'Escape' && open) {
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
          } else if (event.key === 'Tab') {
            setOpen(false);
          } else if (event.key.toLowerCase() === 'w' || event.key.toLowerCase() === 'c') {
            event.preventDefault();
            setActive(event.key.toLowerCase() === 'w' ? 0 : 1);
            setOpen(true);
          }
        }}
      >
        <Icon name={themeOptions[selected].icon} size={19} />
        <span id="theme-value">{themeOptions[selected].label}</span>
        <svg
          className="theme-chevron"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      <div
        id="theme-options"
        className="theme-select-menu"
        role="listbox"
        aria-labelledby="appearance-label"
        aria-hidden={!open}
      >
        {themeOptions.map((option, index) => (
          <div
            id={`theme-option-${index}`}
            key={option.value}
            role="option"
            aria-selected={value === option.value}
            className={`theme-option ${active === index ? 'is-active' : ''}`}
            onPointerMove={() => setActive(index)}
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => choose(index)}
          >
            <Icon name={option.icon} size={19} />
            <span>{option.label}</span>
            {value === option.value && (
              <svg
                className="theme-check"
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m5 12 4 4L19 6" />
              </svg>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
function tempoName(bpm: number) {
  return bpm < 45
    ? 'Grave'
    : bpm < 60
      ? 'Largo'
      : bpm < 76
        ? 'Adagio'
        : bpm < 108
          ? 'Andante'
          : bpm < 120
            ? 'Moderato'
            : bpm < 156
              ? 'Allegro'
              : bpm < 176
                ? 'Vivace'
                : bpm < 200
                  ? 'Presto'
                  : 'Prestissimo';
}

export default function App() {
  const [prefs, setPrefs] = useState(loadPreferences);
  const [running, setRunning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [activeBeat, setActiveBeat] = useState(-1);
  const [bpmDraft, setBpmDraft] = useState(String(prefs.bpm));
  const [error, setError] = useState('');
  const [modal, setModal] = useState<'settings' | 'install' | null>(null);
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(
    () =>
      matchMedia('(display-mode: standalone)').matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone),
  );
  const [tapCount, setTapCount] = useState(0);
  const engine = useRef(new AudioEngine());
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const runningRef = useRef(running);
  runningRef.current = running;
  const startingRef = useRef(false);
  const visual = useRef<BeatEvent | undefined>(undefined);
  const dial = useRef<HTMLDivElement>(null);
  const marker = useRef<SVGGElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const taps = useRef<number[]>([]);
  const tapReset = useRef<number | undefined>(undefined);
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();
  const update = (patch: Partial<Preferences>) => setPrefs((p) => ({ ...p, ...patch }));
  const setBpm = useCallback(
    (value: number) => setPrefs((p) => ({ ...p, bpm: clamp(Math.round(value), 30, 300) })),
    [],
  );

  useEffect(() => {
    try {
      localStorage.setItem('tempo.preferences', JSON.stringify(prefs));
    } catch {
      /* Storage is optional. */
    }
    engine.current.configure(prefs);
    engine.current.setVolume(prefs.volume);
  }, [prefs]);
  useEffect(() => {
    setBpmDraft(String(prefs.bpm));
  }, [prefs.bpm]);
  useEffect(() => {
    document.documentElement.dataset.theme = prefs.theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', prefs.theme === 'dark' ? '#1e1e2e' : '#f6f3eb');
  }, [prefs.theme]);
  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as InstallEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setInstallEvent(null);
      setModal(null);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);
  useEffect(() => {
    if (modal) dialog.current?.showModal();
    else dialog.current?.close();
  }, [modal]);
  useEffect(() => {
    const audio = engine.current;
    audio.onInterrupted = () => {
      runningRef.current = false;
      setRunning(false);
      setActiveBeat(-1);
      setError('Playback was interrupted. Press play to start again.');
    };
    return () => {
      audio.stop();
      window.clearTimeout(tapReset.current);
    };
  }, []);
  useEffect(() => {
    if (!running || !prefs.keepAwake || !('wakeLock' in navigator)) return;
    let cancelled = false;
    let lock: WakeLockSentinel | undefined;
    const request = async () => {
      if (document.visibilityState !== 'visible' || cancelled || (lock && !lock.released)) return;
      try {
        const acquired = await navigator.wakeLock.request('screen');
        if (cancelled) await acquired.release();
        else lock = acquired;
      } catch {
        /* Browser/power settings may deny a wake lock. */
      }
    };
    void request();
    document.addEventListener('visibilitychange', request);
    return () => {
      cancelled = true;
      void lock?.release();
      document.removeEventListener('visibilitychange', request);
    };
  }, [running, prefs.keepAwake]);

  const startPlayback = useCallback(async (config: Preferences = prefsRef.current) => {
    if (startingRef.current) return;
    if (runningRef.current) {
      engine.current.configure(config);
      return;
    }
    startingRef.current = true;
    setBusy(true);
    setError('');
    visual.current = undefined;
    try {
      const started = await engine.current.start(config, config.volume);
      if (started) {
        runningRef.current = true;
        setRunning(true);
      }
    } catch {
      setError(
        'Audio could not start. Please use a current browser on HTTPS or localhost, then try again.',
      );
    } finally {
      startingRef.current = false;
      setBusy(false);
    }
  }, []);
  const togglePlayback = useCallback(() => {
    if (startingRef.current) return;
    if (runningRef.current) {
      engine.current.stop();
      runningRef.current = false;
      setRunning(false);
      setActiveBeat(-1);
      visual.current = undefined;
    } else {
      void startPlayback();
    }
  }, [startPlayback]);
  const playPreset = (bpm: number) => {
    if (startingRef.current) return;
    const config = { ...prefsRef.current, bpm };
    // Pass the new tempo directly: React's state update is asynchronous.
    prefsRef.current = config;
    setPrefs(config);
    setBpmDraft(String(bpm));
    void startPlayback(config);
  };
  const tapTempo = useCallback(() => {
    const now = performance.now();
    if (taps.current.length && now - taps.current.at(-1)! > 2000) taps.current = [];
    taps.current = [...taps.current.slice(-7), now];
    if (taps.current.length > 1) {
      const intervals = taps.current
        .slice(1)
        .map((t, i) => t - taps.current[i])
        .sort((a, b) => a - b);
      const trimmed = intervals.length > 4 ? intervals.slice(1, -1) : intervals;
      setBpm(60000 / (trimmed.reduce((a, b) => a + b, 0) / trimmed.length));
    }
    setTapCount(taps.current.length);
    window.clearTimeout(tapReset.current);
    tapReset.current = window.setTimeout(() => {
      taps.current = [];
      setTapCount(0);
    }, 2000);
  }, [setBpm]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.repeat ||
        modal ||
        (event.target as HTMLElement).closest(
          'input, textarea, select, button, [contenteditable="true"]',
        )
      )
        return;
      if (event.code === 'Space') {
        event.preventDefault();
        void togglePlayback();
      }
      if (event.code === 'KeyT') {
        event.preventDefault();
        tapTempo();
      }
      if (event.code === 'ArrowUp' || event.code === 'ArrowRight') {
        event.preventDefault();
        setBpm(prefsRef.current.bpm + (event.shiftKey ? 5 : 1));
      }
      if (event.code === 'ArrowDown' || event.code === 'ArrowLeft') {
        event.preventDefault();
        setBpm(prefsRef.current.bpm - (event.shiftKey ? 5 : 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modal, togglePlayback, tapTempo, setBpm]);
  useEffect(() => {
    let frame: number;
    let previousBeat = -1;
    if (!running) {
      dial.current?.style.setProperty('--pulse', '0');
      marker.current?.setAttribute('transform', 'rotate(-60 160 160)');
      return;
    }
    const animate = () => {
      const now = engine.current.audibleTime();
      const event = engine.current.consumeEvents(now);
      if (event) visual.current = event;
      const current = visual.current;
      if (current) {
        const beatDuration = 60 / current.bpm;
        const elapsed = Math.max(0, now - current.time);
        const phase = (current.sub / current.division + elapsed / beatDuration) % 1;
        const swing = Math.cos(phase * Math.PI) * (current.ordinal % 2 ? -60 : 60);
        marker.current?.setAttribute('transform', `rotate(${swing} 160 160)`);
        dial.current?.style.setProperty('--pulse', String(Math.max(0, 1 - elapsed * 8)));
        if (previousBeat !== current.beat) {
          previousBeat = current.beat;
          setActiveBeat(current.beat);
        }
      }
      frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [running]);

  function changeBeats(value: number) {
    const beats = clamp(value, 1, 12);
    if (beats === prefs.beats) return;
    update({
      beats,
      pattern: Array.from({ length: beats }, (_, i) =>
        i === beats - 1
          ? 'bell'
          : prefs.pattern[i] === 'bell'
            ? 'tick'
            : prefs.pattern[i] || 'tick',
      ),
    });
  }
  function cycleBeat(index: number) {
    update({
      pattern: prefs.pattern.map((sound, i) =>
        i === index ? (sound === 'tick' ? 'bell' : 'tick') : sound,
      ),
    });
  }
  async function install() {
    if (!installEvent) {
      setModal('install');
      return;
    }
    await installEvent.prompt();
    await installEvent.userChoice;
    setInstallEvent(null);
  }
  const rangeStyle = (value: number, min: number, max: number) =>
    ({ '--range': `${((value - min) / (max - min)) * 100}%` }) as CSSProperties;
  const ios =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const mobile = ios || /Android|Mobi/i.test(navigator.userAgent);
  const bellBeats = prefs.pattern.flatMap((s, i) => (s === 'bell' ? [i + 1] : []));

  return (
    <div className="app-shell">
      <header className="site-header">
        <a className="brand" href="./" aria-label="tempo home">
          <span className="brand-mark">
            <Icon name="metronome" size={27} />
          </span>
          tempo<span className="brand-period">.</span>
        </a>
        <div className="header-actions">
          {!installed && (mobile || SHOW_INSTALL_ON_DESKTOP) && (
            <>
              <button className="install-button" onClick={() => void install()}>
                <Icon name="download" size={17} />
                <span>Get the app</span>
              </button>
              <span className="header-divider" />
            </>
          )}
          <button
            className="icon-button"
            aria-label={
              prefs.theme === 'light'
                ? 'Switch to Catppuccin Mocha dark theme'
                : 'Switch to cream light theme'
            }
            onClick={() => update({ theme: prefs.theme === 'light' ? 'dark' : 'light' })}
          >
            <Icon name={prefs.theme === 'light' ? 'moon' : 'sun'} />
          </button>
          <button
            className="icon-button"
            aria-label="Open settings"
            onClick={() => setModal('settings')}
          >
            <Icon name="settings" />
          </button>
        </div>
      </header>

      <main>
        <p className="eyebrow">
          <span aria-hidden="true" />A little rhythm goes a long way
        </p>
        <div className="workspace">
          <section
            className={`instrument card ${running ? 'is-playing' : ''}`}
            aria-label="Metronome"
          >
            <div className="instrument-top">
              <div className="card-heading">
                <div className="heading-icon">
                  <Icon name="metronome" />
                </div>
                <h1>Metronome</h1>
              </div>
              <span className={`playback-status ${running ? 'on' : ''}`}>
                <span />
                {running
                  ? prefs.volume === 0
                    ? 'Visual only'
                    : 'In the groove'
                  : 'Ready when you are'}
              </span>
            </div>
            <div className="instrument-center">
              <div className="dial" ref={dial}>
                <svg className="dial-art" viewBox="0 0 320 320" fill="none" aria-hidden="true">
                  <circle className="dial-halo" cx="160" cy="160" r="127" />
                  {Array.from({ length: 60 }, (_, i) => {
                    const angle = (i * Math.PI) / 30;
                    const major = i % 5 === 0;
                    return (
                      <line
                        key={i}
                        x1={160 + Math.sin(angle) * (major ? 137 : 143)}
                        y1={160 - Math.cos(angle) * (major ? 137 : 143)}
                        x2={160 + Math.sin(angle) * 150}
                        y2={160 - Math.cos(angle) * 150}
                        className={major ? 'tick-major' : 'tick-minor'}
                      />
                    );
                  })}
                  <path className="dial-track" d="M30.096 85a150 150 0 0 1 259.808 0" />
                  <g ref={marker} transform="rotate(-60 160 160)" className="dial-marker">
                    <path d="m160 4-5 9h10Z" />
                    <circle cx="160" cy="29" r="4.5" />
                  </g>
                  <circle className="dial-inner" cx="160" cy="160" r="116" />
                </svg>
                <div className="dial-content">
                  <span className="dial-caption">SET YOUR TEMPO</span>
                  <input
                    aria-label="Tempo in beats per minute"
                    className="bpm-input"
                    inputMode="numeric"
                    value={bpmDraft}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => {
                      if (/^\d{0,3}$/.test(e.target.value)) setBpmDraft(e.target.value);
                    }}
                    onBlur={() => {
                      const bpm = clamp(Number(bpmDraft) || prefs.bpm, 30, 300);
                      setBpm(bpm);
                      setBpmDraft(String(bpm));
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                      if (e.key === 'Escape') {
                        setBpmDraft(String(prefs.bpm));
                        e.currentTarget.blur();
                      }
                    }}
                  />
                  <span className="bpm-unit">BEATS PER MINUTE</span>
                  <span className="tempo-name">{tempoName(prefs.bpm)}</span>
                </div>
              </div>
              <div className="tempo-adjustment">
                <button
                  className="round-button"
                  aria-label="Decrease tempo"
                  disabled={prefs.bpm <= 30}
                  onClick={() => setBpm(prefs.bpm - 1)}
                >
                  <Icon name="minus" size={18} />
                </button>
                <div className="tempo-range">
                  <input
                    type="range"
                    min="30"
                    max="300"
                    value={prefs.bpm}
                    onChange={(e) => setBpm(+e.target.value)}
                    aria-label="Tempo"
                    style={rangeStyle(prefs.bpm, 30, 300)}
                  />
                  <div className="range-labels">
                    <span>30</span>
                    <span>300</span>
                  </div>
                </div>
                <button
                  className="round-button"
                  aria-label="Increase tempo"
                  disabled={prefs.bpm >= 300}
                  onClick={() => setBpm(prefs.bpm + 1)}
                >
                  <Icon name="plus" size={18} />
                </button>
              </div>
            </div>
            <div className="tempo-presets" role="group" aria-label="Tempo presets">
              {[60, 80, 100, 120, 140].map((bpm) => (
                <button
                  key={bpm}
                  type="button"
                  aria-label={`Play at ${bpm} BPM`}
                  aria-pressed={prefs.bpm === bpm}
                  disabled={busy}
                  onClick={() => playPreset(bpm)}
                >
                  {bpm}
                </button>
              ))}
            </div>
            <div className="transport">
              <button
                className="play-button"
                aria-label={running ? 'Stop metronome' : 'Start metronome'}
                aria-pressed={running}
                disabled={busy}
                onClick={() => void togglePlayback()}
              >
                <Icon name={running ? 'pause' : 'play'} size={21} />
                {busy ? 'Getting ready…' : running ? 'Pause' : 'Let’s play'}
                <kbd>space</kbd>
              </button>
              <button className={`tap-button ${tapCount ? 'is-tapping' : ''}`} onClick={tapTempo}>
                <Icon name="tap" size={20} />
                <span>{tapCount ? `${tapCount} taps` : 'Tap tempo'}</span>
              </button>
            </div>
          </section>

          <aside className="control-column" aria-label="Rhythm and sound controls">
            <section className="rhythm-card card">
              <div className="card-heading">
                <div className="heading-icon">
                  <Icon name="note" />
                </div>
                <h2>Make it your rhythm</h2>
              </div>
              <div className="control-label-row">
                <label>Beats per cycle</label>
                <div className="beat-stepper">
                  <button
                    aria-label="Fewer beats"
                    disabled={prefs.beats === 1}
                    onClick={() => changeBeats(prefs.beats - 1)}
                  >
                    <Icon name="minus" size={15} />
                  </button>
                  <span>{prefs.beats}</span>
                  <button
                    aria-label="More beats"
                    disabled={prefs.beats === 12}
                    onClick={() => changeBeats(prefs.beats + 1)}
                  >
                    <Icon name="plus" size={15} />
                  </button>
                </div>
              </div>
              <div
                className={`beat-grid ${prefs.beats > 6 ? 'many-beats' : ''}`}
                style={{ '--beat-columns': Math.min(prefs.beats, 6) } as CSSProperties}
              >
                {prefs.pattern.map((sound, index) => (
                  <button
                    key={index}
                    className={`beat-button ${sound} ${activeBeat === index ? 'active' : ''} ${!prefs.bell && sound === 'bell' ? 'bell-disabled' : ''}`}
                    onClick={() => cycleBeat(index)}
                    aria-label={`Beat ${index + 1}: ${sound === 'bell' && !prefs.bell ? 'bell disabled, regular tick' : sound}. Click to change.`}
                    aria-pressed={activeBeat === index}
                  >
                    <span className="beat-number">{index + 1}</span>
                    <span className="beat-symbol">
                      {sound === 'bell' ? (
                        <BellIcon enabled={prefs.bell} size={14} />
                      ) : (
                        <span className="beat-dot" />
                      )}
                    </span>
                  </button>
                ))}
              </div>
              <p className="beat-help">Tap a beat to change its sound.</p>
              <div className="section-rule" />
              <div className="subdivision-label">
                <label>Subdivisions</label>
                <span>A little more detail</span>
              </div>
              <div className="subdivision-options" role="group" aria-label="Subdivisions">
                {[
                  {
                    value: 1,
                    symbol: '♩',
                    label: 'Quarter',
                    aria: 'Quarter notes, one tick per beat',
                  },
                  {
                    value: 2,
                    symbol: '♫',
                    label: 'Eighth',
                    aria: 'Eighth notes, two ticks per beat',
                  },
                  {
                    value: 3,
                    symbol: '3',
                    label: 'Triplet',
                    aria: 'Triplets, three ticks per beat',
                  },
                  {
                    value: 4,
                    symbol: '♬',
                    label: 'Sixteenth',
                    aria: 'Sixteenth notes, four ticks per beat',
                  },
                ].map((option) => (
                  <button
                    key={option.value}
                    className={prefs.division === option.value ? 'selected' : ''}
                    aria-label={option.aria}
                    aria-pressed={prefs.division === option.value}
                    onClick={() => update({ division: option.value })}
                  >
                    <span className={option.value === 3 ? 'triplet-symbol' : ''}>
                      {option.symbol}
                    </span>
                    <small>{option.label}</small>
                  </button>
                ))}
              </div>
            </section>

            <section className="sound-card card">
              <div className="bell-row">
                <div className={`heading-icon bell-icon ${prefs.bell ? '' : 'is-off'}`}>
                  <BellIcon enabled={prefs.bell} />
                </div>
                <div className="bell-description">
                  <h2>That little ding</h2>
                  <p>
                    {!prefs.bell
                      ? 'Bell off. Just the ticks.'
                      : bellBeats.length
                        ? `Bell on beat${bellBeats.length > 1 ? 's' : ''} ${bellBeats.join(', ')}`
                        : 'Tap a beat to add a bell'}
                  </p>
                </div>
                <Toggle
                  label="Enable bell sound"
                  checked={prefs.bell}
                  onChange={() => update({ bell: !prefs.bell })}
                />
              </div>
              <div className={`volume-section ${prefs.bell ? '' : 'is-grayscale'}`}>
                <div className="section-rule" />
                <div className="control-label-row">
                  <label htmlFor="volume">Volume</label>
                  <span className="volume-value">
                    {prefs.volume === 0 ? 'Silent' : `${prefs.volume}%`}
                  </span>
                </div>
                <div className="volume-control">
                  <Icon name={prefs.volume === 0 ? 'mute' : 'volume'} size={18} />
                  <input
                    id="volume"
                    aria-label="Volume"
                    type="range"
                    min="0"
                    max="100"
                    value={prefs.volume}
                    style={rangeStyle(prefs.volume, 0, 100)}
                    onChange={(e) => update({ volume: +e.target.value })}
                  />
                  <span className="volume-high">
                    <Icon name="volume" size={18} />
                  </span>
                </div>
              </div>
            </section>
          </aside>
        </div>
        {error && (
          <div className="notice error-notice" role="alert">
            <span>{error}</span>
            <button
              className="icon-button"
              onClick={() => setError('')}
              aria-label="Dismiss message"
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        )}
        {needRefresh && !running && (
          <div className="notice" role="status">
            <span>A fresh tempo is ready.</span>
            <button onClick={() => void updateServiceWorker(true)}>Update app</button>
          </div>
        )}
      </main>

      <footer aria-hidden="true">
        <div className="footer-notes">
          {['♩', '♪', '♫', '♬', '♭', '♮', '♯'].map((note) => (
            <span key={note}>{note}</span>
          ))}
        </div>
      </footer>

      <dialog
        ref={dialog}
        onCancel={() => setModal(null)}
        onClose={() => setModal(null)}
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            const r = e.currentTarget.getBoundingClientRect();
            if (
              e.clientX < r.left ||
              e.clientX > r.right ||
              e.clientY < r.top ||
              e.clientY > r.bottom
            )
              setModal(null);
          }
        }}
        aria-labelledby="dialog-title"
      >
        <div className="dialog-heading">
          <h2 id="dialog-title">
            {modal === 'install' ? 'Add tempo to your home screen' : 'Your preferences'}
          </h2>
          <button className="icon-button" aria-label="Close dialog" onClick={() => setModal(null)}>
            <Icon name="close" />
          </button>
        </div>
        {modal === 'settings' ? (
          <>
            <label id="appearance-label" className="settings-label" htmlFor="theme">
              Appearance
            </label>
            <ThemeSelect value={prefs.theme} onChange={(theme) => update({ theme })} />
            <div className="wake-row">
              <div>
                <h3>Keep the screen awake</h3>
                <p>Stay with the beat while playing.</p>
              </div>
              <Toggle
                checked={prefs.keepAwake}
                label="Keep screen awake while playing"
                onChange={() => update({ keepAwake: !prefs.keepAwake })}
              />
            </div>
            <p className="settings-footnote">
              Your preferences stay on this device. Offline-ready after the first visit. Screen wake
              lock depends on your browser and power settings.
            </p>
          </>
        ) : (
          <>
            <div className="install-illustration">
              <Icon name="metronome" size={48} />
            </div>
            <p className="install-copy">
              Make tempo available Offline directly on your phone's home screen.
            </p>
            {ios ? (
              <ol className="install-steps">
                <li>Open this page in Safari.</li>
                <li>Tap the Share button.</li>
                <li>
                  Choose <strong>Add to Home Screen</strong>, then <strong>Add</strong>.
                </li>
              </ol>
            ) : (
              <p className="install-steps">
                Open your browser’s menu and choose <strong>Install app</strong> or{' '}
                <strong>Add to Home screen</strong>. If it isn’t available, you can still use tempo
                right here.
              </p>
            )}
          </>
        )}
      </dialog>
    </div>
  );
}
