# tempo.

A focused metronome with a warm cream theme, Catppuccin Mocha, self-hosted Nunito, and offline PWA support.

## Development

```sh
npm install
npm run dev
```

`npm test` checks the sample-frame clock and rendered audio. `npm run build` checks TypeScript and creates the production app in `dist`. `npm run preview` previews that build, including the service worker; service workers are disabled during development.

## Audio design

`public/audio/clock.js` keeps beat positions in fractional sample frames. The AudioWorklet in `public/audio/metronome-processor.js` generates and mixes local tick and bell buffers on the audio thread. UI timers do not schedule audio. Tempo, subdivision, and pattern changes take effect at the next main beat. Visuals follow the audio output timeline, and visual history is bounded while the page is hidden.

The default cycle is three ticks and a bell. Each numbered beat alternates between tick and bell. Previously saved silent beats become regular ticks. Disabling the bell converts bell accents into regular ticks while preserving the pattern. Zero volume enables visual-only practice.

Tempo presets (60, 80, 100, 120, and 140 BPM) set the tempo and start playback. Selecting one during playback keeps the rhythm running and applies the new tempo at the next beat. Both themes use Catppuccin green accents.

Audio starts after a user gesture. Background and lock-screen playback are subject to browser and operating-system restrictions. The optional screen wake lock is held only during playback, where supported. PWA updates are offered while stopped.

The install button is gated to mobile devices. `SHOW_INSTALL_ON_DESKTOP` in `src/config.ts` temporarily enables it on desktop for debugging; set it to `false` for mobile-only visibility.

## Accent colors

Edit `--accent` in `src/accent.css`: one base hex color for the cream theme and one for Mocha. Soft backgrounds, stronger text and buttons, active-beat contrast, sliders, and hover effects derive from these colors using CSS `color-mix()`. No JavaScript runs to generate shades.

After changing the light accent, run `python3 scripts/generate-icons.py` (requires Pillow) to update the favicon and home-screen icons from the same color.

## Verification

Timing tests check 30 simulated minutes at 137 BPM with triplets at 44.1, 48, and 96 kHz, plus tempo transitions, odd meters, custom accents, legacy silent-beat migration, restarts, and tempo extremes. An audio processor test checks emitted sample data, beat spacing, and stopping. These tests verify the digital audio timeline; they do not measure a device's speaker or Bluetooth latency.

Nunito's font license is included in `public/fonts/Nunito-OFL.txt`.
