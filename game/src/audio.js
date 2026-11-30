// Small synthesised effects through WebAudio: no audio files, no network. Every
// sound is an oscillator or a filtered noise burst, and nothing starts until the
// first user gesture (browsers refuse audio before one). M toggles mute. The noise
// buffer is built once, when the context is first created, and shared by every
// noise effect so no effect allocates while it plays.

export function createAudio() {
  let ctx = null;
  let muted = false;
  let noiseBuf = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      const len = Math.floor(ctx.sampleRate * 0.2);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (muted) return;
    const ac = ensure();
    if (!ac || ac.state === 'suspended') { ac?.resume?.().catch(() => {}); return; }
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ac.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
    gain.gain.setValueAtTime(vol, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    osc.connect(gain).connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + dur);
  }

  function noise(dur, vol, lowpass) {
    if (muted) return;
    const ac = ensure();
    if (!ac || !noiseBuf) return;
    const src = ac.createBufferSource();
    src.buffer = noiseBuf;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(vol, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    src.connect(filter).connect(gain).connect(ac.destination);
    src.start();
    src.stop(ac.currentTime + dur);
  }

  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; return muted; },
    isMuted() { return muted; },
    chop() { noise(0.09, 0.25, 900); tone(180, 0.07, 'triangle', 0.12, 90); },
    pickup() { tone(660, 0.09, 'sine', 0.14); setTimeout(() => tone(880, 0.12, 'sine', 0.14), 60); },
    craft() { tone(392, 0.1, 'triangle', 0.16); setTimeout(() => tone(523, 0.1, 'triangle', 0.16), 90); setTimeout(() => tone(659, 0.16, 'triangle', 0.16), 180); },
    eat() { tone(520, 0.08, 'sine', 0.13, 700); },
    hurt() { tone(140, 0.22, 'sawtooth', 0.2, 70); noise(0.15, 0.18, 500); },
    wolfDown() { tone(220, 0.18, 'square', 0.1, 60); },
    growl() { tone(75, 0.5, 'sawtooth', 0.07, 55); },
    swing() { noise(0.12, 0.1, 2400); },
    dawn() { tone(523, 0.2, 'sine', 0.1); setTimeout(() => tone(784, 0.3, 'sine', 0.1), 150); },
    night() { tone(196, 0.4, 'triangle', 0.12, 130); },
    over() { tone(330, 0.3, 'triangle', 0.14, 110); setTimeout(() => tone(220, 0.5, 'triangle', 0.14, 90), 250); },
  };
}
