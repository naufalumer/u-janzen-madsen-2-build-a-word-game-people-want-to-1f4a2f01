// Sound for Wordweave: everything is synthesised with WebAudio, no audio files and no
// network. A soft plucked arpeggio loops under play; each action has its own short voice:
// pluck for a traced letter, chime for a woven word, buzz for a miss, tick for the last
// seconds, fanfare for a grand weave. The context starts on the first user gesture.
export function createAudio() {
  let context = null;
  let muted = false;
  let musicTimer = null;
  /** True only after a user gesture: browsers block AudioContext before one, so no
   * sound is even attempted until the player has touched the game (this also keeps
   * headless screenshot runs silent instead of warning on every note). */
  let unlocked = false;
  const MELODY = [523.25, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33, 493.88];
  let melodyStep = 0;

  function ensure() {
    if (!unlocked) return null;
    if (context === null) {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    }
    if (context.state === 'suspended') void context.resume();
    return context;
  }

  /** One short oscillator note: `type` wave, `freq` Hz, `seconds` long, `gain` loud. */
  function tone(freq, seconds, type = 'sine', gain = 0.12, when = 0) {
    if (muted) return;
    const ctx = ensure();
    if (ctx === null) return;
    const start = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(gain, start + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(amp).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  return {
    /** Call on the first gesture so the browser unlocks sound. */
    unlock() {
      unlocked = true;
      ensure();
    },
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (muted) this.stopMusic();
      else this.startMusic();
      return muted;
    },
    pluck() {
      tone(660 + Math.random() * 220, 0.12, 'triangle', 0.08);
    },
    chime() {
      tone(523.25, 0.25, 'sine', 0.12);
      tone(659.25, 0.3, 'sine', 0.12, 0.07);
      tone(783.99, 0.4, 'sine', 0.12, 0.14);
    },
    buzz() {
      tone(140, 0.22, 'sawtooth', 0.06);
      tone(110, 0.25, 'sawtooth', 0.06, 0.05);
    },
    tick() {
      tone(880, 0.07, 'square', 0.05);
    },
    fanfare() {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => tone(freq, 0.35, 'triangle', 0.12, i * 0.09));
    },
    /** The quiet plucked loop underneath play; one soft note every 450 ms. */
    startMusic() {
      if (musicTimer !== null || muted) return;
      musicTimer = window.setInterval(() => {
        if (muted) return;
        tone(MELODY[melodyStep % MELODY.length], 0.5, 'triangle', 0.035);
        melodyStep += 1;
      }, 450);
    },
    stopMusic() {
      if (musicTimer !== null) {
        window.clearInterval(musicTimer);
        musicTimer = null;
      }
    },
  };
}
