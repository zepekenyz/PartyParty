let audio: AudioContext | undefined,
  muted = false;
export function sound(start: boolean) {
  if (location.pathname === "/join" || muted || !audio) return;
  const ctx = audio;
  (start ? [392, 494, 587, 784] : [523, 784]).forEach((hz, i) => {
    const osc = ctx.createOscillator(),
      gain = ctx.createGain(),
      t = ctx.currentTime + i * 0.09;
    osc.frequency.value = hz;
    osc.connect(gain).connect(ctx.destination);
    gain.gain.setValueAtTime(0.09, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.start(t);
    osc.stop(t + 0.23);
  });
}
export function unlock() {
  if (window.AudioContext) {
    audio ??= new AudioContext();
    void audio.resume();
  }
}
export const isMuted = () => muted;
export function flipSound() {
  unlock();
  muted = !muted;
  return muted;
}

export const context = () => audio;
