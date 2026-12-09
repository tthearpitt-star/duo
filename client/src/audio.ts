// Original synthesised audio, so there are no sound files to download or license.
export interface Sound { music: boolean; sfx: boolean; volume: number }
const read = (): Sound => {
  try { return { music: true, sfx: true, volume: 0.6, ...JSON.parse(localStorage.getItem('duo-sound') ?? '{}') }; }
  catch { return { music: true, sfx: true, volume: 0.6 }; }
};
export let sound = read();
export function setSound(next: Sound) {
  sound = next;
  try { localStorage.setItem('duo-sound', JSON.stringify(next)); } catch { /* private mode */ }
}
let ctx: AudioContext | null = null;
const audio = () => {
  try { ctx ??= new AudioContext(); if (ctx.state === 'suspended') void ctx.resume(); } catch { ctx = null; }
  return ctx;
};
addEventListener('pointerdown', () => audio(), { once: true });

function tone(freq: number, length: number, type: OscillatorType, level: number) {
  const a = audio();
  if (!a || a.state !== 'running') return;
  const osc = a.createOscillator(), gain = a.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(Math.max(0.0001, level * sound.volume), a.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + length);
  osc.connect(gain).connect(a.destination);
  osc.start();
  osc.stop(a.currentTime + length);
}
export const sfx = (kind: 'hit' | 'bad' | 'win' | 'lose' | 'tick') => {
  if (!sound.sfx) return;
  if (kind === 'hit') tone(660, 0.09, 'triangle', 0.25);
  if (kind === 'tick') tone(440, 0.08, 'sine', 0.2);
  if (kind === 'bad') tone(130, 0.2, 'sawtooth', 0.2);
  if (kind === 'win') [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'triangle', 0.3), i * 120));
  if (kind === 'lose') [392, 330, 262].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'sine', 0.3), i * 160));
};
const TUNE = [262, 330, 392, 330, 440, 392, 330, 294, 349, 440, 523, 440, 392, 330, 294, 247];
export function music(bpm: number) {
  let i = 0;
  const id = setInterval(() => {
    if (!sound.music) return;
    tone(TUNE[i % TUNE.length], 0.16, 'square', 0.08);
    if (i % 4 === 0) tone(TUNE[i % TUNE.length] / 4, 0.25, 'triangle', 0.25);
    i++;
  }, 30000 / bpm);
  return () => clearInterval(id);
}
