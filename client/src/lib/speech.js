export const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;

export function voices() {
  return canSpeak ? window.speechSynthesis.getVoices() : [];
}

export function speak(text, { voice = "", rate = 1 } = {}) {
  if (!canSpeak || !text?.trim()) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = rate;
  const v = voices().find((x) => x.name === voice);
  if (v) u.voice = v;
  window.speechSynthesis.speak(u);
}
