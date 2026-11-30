// Web Audio API notification chimes & incoming call ringtone engine (high-clarity / boosted output)

let sharedAudioCtx: AudioContext | null = null;
let sharedMasterChain: { compressor: DynamicsCompressorNode; masterGain: GainNode } | null = null;
let unlockListenersInstalled = false;
let lastNotifPlayedAt = 0;

let ringtoneIntervalId: number | null = null;
let ringtoneActive = false;
const activeRingOscillators = new Set<OscillatorNode>();
const activeRingGains = new Set<GainNode>();

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx();
    sharedMasterChain = null;
  }
  return sharedAudioCtx;
}

function getOutputNode(ctx: AudioContext): AudioNode {
  if (sharedMasterChain && sharedMasterChain.compressor.context === ctx) {
    return sharedMasterChain.masterGain;
  }
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-10, ctx.currentTime);
  compressor.knee.setValueAtTime(6, ctx.currentTime);
  compressor.ratio.setValueAtTime(10, ctx.currentTime);
  compressor.attack.setValueAtTime(0.002, ctx.currentTime);
  compressor.release.setValueAtTime(0.12, ctx.currentTime);

  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(1.15, ctx.currentTime);

  masterGain.connect(compressor);
  compressor.connect(ctx.destination);
  sharedMasterChain = { compressor, masterGain };
  return masterGain;
}

export function resumeAudioEngine(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

export function installAudioUnlockListeners(): void {
  if (typeof window === 'undefined' || unlockListenersInstalled) return;
  unlockListenersInstalled = true;
  const unlock = () => {
    resumeAudioEngine();
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
  window.addEventListener('touchstart', unlock, { passive: true });
}

export type NotificationChimeKind = 'message' | 'media' | 'request';

/**
 * Plays a loud, crisp, clear chime when a message, video/attachment, meme/sound, or invite arrives.
 * Throttled briefly (~420ms) to avoid double-triggering when both thread & notification listeners fire.
 */
export function playNotificationSound(kind: NotificationChimeKind = 'message'): void {
  const nowMs = Date.now();
  if (nowMs - lastNotifPlayedAt < 420) return;
  lastNotifPlayedAt = nowMs;

  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  try {
    const dest = getOutputNode(ctx);
    const startTime = ctx.currentTime + 0.01;
    const notes: Array<{ freq: number; offset: number; duration: number; peak: number }> =
      kind === 'media'
        ? [
            { freq: 659.25, offset: 0, duration: 0.14, peak: 0.78 }, // E5
            { freq: 880.0, offset: 0.1, duration: 0.18, peak: 0.85 }, // A5
            { freq: 1174.66, offset: 0.21, duration: 0.24, peak: 0.72 }, // D6
          ]
        : kind === 'request'
        ? [
            { freq: 783.99, offset: 0, duration: 0.14, peak: 0.82 }, // G5
            { freq: 987.77, offset: 0.11, duration: 0.15, peak: 0.82 }, // B5
            { freq: 1174.66, offset: 0.22, duration: 0.24, peak: 0.86 }, // D6
          ]
        : [
            { freq: 659.25, offset: 0, duration: 0.12, peak: 0.76 }, // E5
            { freq: 987.77, offset: 0.09, duration: 0.2, peak: 0.84 }, // B5
          ];

    for (const note of notes) {
      const noteStart = startTime + note.offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(note.freq, noteStart);

      gain.gain.setValueAtTime(0.0001, noteStart);
      gain.gain.exponentialRampToValueAtTime(note.peak, noteStart + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, noteStart + note.duration);

      osc.connect(gain);
      gain.connect(dest);
      osc.start(noteStart);
      osc.stop(noteStart + note.duration + 0.02);

      // Harmonic overtone for bright, unmistakable clarity on laptop/phone speakers
      const harmonic = ctx.createOscillator();
      const harmonicGain = ctx.createGain();
      harmonic.type = 'sine';
      harmonic.frequency.setValueAtTime(note.freq * 2, noteStart);
      harmonicGain.gain.setValueAtTime(0.0001, noteStart);
      harmonicGain.gain.exponentialRampToValueAtTime(note.peak * 0.34, noteStart + 0.012);
      harmonicGain.gain.exponentialRampToValueAtTime(0.0001, noteStart + note.duration * 0.85);

      harmonic.connect(harmonicGain);
      harmonicGain.connect(dest);
      harmonic.start(noteStart);
      harmonic.stop(noteStart + note.duration + 0.02);
    }
  } catch {
    // Ignore audio synthesis errors
  }
}

function playSingleRingBurst(): void {
  if (!ringtoneActive) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  try {
    const dest = getOutputNode(ctx);
    const base = ctx.currentTime + 0.02;
    const bursts = [
      { offset: 0, dur: 0.48 },
      { offset: 0.58, dur: 0.48 },
    ];

    for (const b of bursts) {
      const tones: Array<{ freq: number; type: OscillatorType; peak: number }> = [
        { freq: 440, type: 'triangle', peak: 0.72 },
        { freq: 480, type: 'triangle', peak: 0.72 },
        { freq: 880, type: 'sine', peak: 0.28 },
        { freq: 960, type: 'sine', peak: 0.24 },
      ];

      for (const tone of tones) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = tone.type;
        osc.frequency.setValueAtTime(tone.freq, base + b.offset);

        gain.gain.setValueAtTime(0.0001, base + b.offset);
        gain.gain.exponentialRampToValueAtTime(tone.peak, base + b.offset + 0.025);
        gain.gain.setValueAtTime(tone.peak, base + b.offset + b.dur - 0.045);
        gain.gain.exponentialRampToValueAtTime(0.0001, base + b.offset + b.dur);

        osc.connect(gain);
        gain.connect(dest);

        activeRingOscillators.add(osc);
        activeRingGains.add(gain);
        osc.onended = () => {
          activeRingOscillators.delete(osc);
          activeRingGains.delete(gain);
          try {
            osc.disconnect();
            gain.disconnect();
          } catch {
            // Ignore cleanup
          }
        };

        osc.start(base + b.offset);
        osc.stop(base + b.offset + b.dur + 0.02);
      }
    }
  } catch {
    // Ignore ringtone synthesis failure
  }
}

export function startIncomingRingtone(): void {
  if (typeof window === 'undefined') return;
  if (ringtoneActive) return;
  ringtoneActive = true;
  playSingleRingBurst();
  ringtoneIntervalId = window.setInterval(() => {
    if (!ringtoneActive) return;
    playSingleRingBurst();
  }, 1900);
}

export function stopIncomingRingtone(): void {
  ringtoneActive = false;
  if (typeof window !== 'undefined' && ringtoneIntervalId !== null) {
    window.clearInterval(ringtoneIntervalId);
    ringtoneIntervalId = null;
  }

  const ctx = sharedAudioCtx;
  activeRingGains.forEach((g) => {
    try {
      if (ctx) {
        g.gain.cancelScheduledValues(ctx.currentTime);
        g.gain.setValueAtTime(0.0001, ctx.currentTime);
      }
      g.disconnect();
    } catch {
      // Ignore
    }
  });
  activeRingGains.clear();

  activeRingOscillators.forEach((osc) => {
    try {
      osc.stop();
      osc.disconnect();
    } catch {
      // Ignore
    }
  });
  activeRingOscillators.clear();
}
