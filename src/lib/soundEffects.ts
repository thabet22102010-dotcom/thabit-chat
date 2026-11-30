// Web Audio API notification chimes & incoming call ringtone engine

let sharedAudioCtx: AudioContext | null = null;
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
  }
  return sharedAudioCtx;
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
 * Plays a crisp, non-intrusive chime when a message, video/attachment, meme/sound, or invite arrives.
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
    const startTime = ctx.currentTime + 0.01;
    const notes: Array<{ freq: number; offset: number; duration: number; peak: number }> =
      kind === 'media'
        ? [
            { freq: 659.25, offset: 0, duration: 0.11, peak: 0.14 }, // E5
            { freq: 880.0, offset: 0.09, duration: 0.16, peak: 0.16 }, // A5
            { freq: 1046.5, offset: 0.19, duration: 0.2, peak: 0.12 }, // C6
          ]
        : kind === 'request'
        ? [
            { freq: 587.33, offset: 0, duration: 0.12, peak: 0.14 }, // D5
            { freq: 880.0, offset: 0.11, duration: 0.22, peak: 0.15 }, // A5
          ]
        : [
            { freq: 587.33, offset: 0, duration: 0.1, peak: 0.12 }, // D5
            { freq: 783.99, offset: 0.08, duration: 0.16, peak: 0.14 }, // G5
          ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, startTime + note.offset);

      gain.gain.setValueAtTime(0.0001, startTime + note.offset);
      gain.gain.exponentialRampToValueAtTime(note.peak, startTime + note.offset + 0.018);
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        startTime + note.offset + note.duration
      );

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startTime + note.offset);
      osc.stop(startTime + note.offset + note.duration + 0.02);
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
    const base = ctx.currentTime + 0.02;
    const bursts = [
      { offset: 0, dur: 0.42 },
      { offset: 0.56, dur: 0.42 },
    ];

    for (const b of bursts) {
      for (const freq of [440, 480]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, base + b.offset);

        gain.gain.setValueAtTime(0.0001, base + b.offset);
        gain.gain.exponentialRampToValueAtTime(0.09, base + b.offset + 0.03);
        gain.gain.setValueAtTime(0.09, base + b.offset + b.dur - 0.05);
        gain.gain.exponentialRampToValueAtTime(0.0001, base + b.offset + b.dur);

        osc.connect(gain);
        gain.connect(ctx.destination);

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
  }, 2300);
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
