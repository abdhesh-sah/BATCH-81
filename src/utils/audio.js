import { getState } from '../state.js';

let ctx;
/** Small Web-Audio synth: clicks and chimes on the boot screen only. */
export function playTone(freq = 520, duration = 0.08, type = 'sine') {
  const st = getState();
  if (!st.sound || st.mode !== 'boot') return;
  try {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch { /* audio blocked — ignore */ }
}
