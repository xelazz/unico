'use strict';
// Sidetone software: la voce dal microfono di Windows torna nelle cuffie in uso, con un ritardo minimo.
// Tutto passa da Windows (registrazione e riproduzione normali): alle cuffie non viene mandato niente.
// Parte solo se l'uscita di Windows sono cuffie o auricolari: dagli altoparlanti fischierebbe.
const api = window.unico;
let ctx = null, gain = null, stream = null, cfg = { volume: 40 };

const isHeadphones = (label) => /cuffi|auricolar|headset|headphone|earpods|earbuds|airpods|buds|hands-free|vivavoce|g435/i.test(label || '');
// Chromium chiama "default" il predefinito di Windows, con etichetta "Predefinito - <nome>": trovo il vero
const realOf = (devs, kind) => {
  const def = devs.find((d) => d.kind === kind && d.deviceId === 'default');
  const name = def ? def.label.replace(/^[^-]*-\s*/, '') : '';
  return devs.find((d) => d.kind === kind && d.deviceId !== 'default' && d.deviceId !== 'communications' && d.label === name) || null;
};
async function start() {
  stop();
  try {
    // prima una richiesta qualsiasi, così i nomi dei dispositivi diventano leggibili
    const probe = await navigator.mediaDevices.getUserMedia({ audio: true });
    probe.getTracks().forEach((t) => t.stop());
    const devs = await navigator.mediaDevices.enumerateDevices();
    const mic = realOf(devs, 'audioinput');
    const out = realOf(devs, 'audiooutput');
    if (!mic) return report({ ok: false, error: 'Windows non ha un microfono in uso' });
    if (!out) return report({ ok: false, error: 'Windows non ha un\'uscita audio in uso' });
    // solo nelle cuffie: mai dagli altoparlanti, farebbe fischiare
    if (!isHeadphones(out.label)) return report({ ok: false, error: `l'audio esce da ${out.label}: si accende solo con cuffie o auricolari` });
    stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: mic.deviceId }, echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1, latency: 0 } });
    ctx = new AudioContext({ latencyHint: 'interactive' });
    if (!ctx.setSinkId) { stop(); return report({ ok: false, error: 'Questa versione non sa scegliere l\'uscita audio' }); }
    await ctx.setSinkId(out.deviceId);
    gain = ctx.createGain();
    gain.gain.value = level(cfg.volume);
    ctx.createMediaStreamSource(stream).connect(gain).connect(ctx.destination);
    report({ ok: true, latencyMs: Math.round(((ctx.baseLatency || 0) + (ctx.outputLatency || 0)) * 1000) || null });
  } catch (e) { report({ ok: false, error: e.message }); }
}
function stop() {
  if (stream) stream.getTracks().forEach((t) => t.stop());
  if (ctx) ctx.close().catch(() => {});
  stream = null; ctx = null; gain = null;
}
// volume percepito: curva quadratica, al massimo come la voce a pieno volume
const level = (v) => Math.pow(Math.max(0, Math.min(100, v)) / 100, 2);
function report(st) { api.sidetoneReport(st); }

api.on('sidetone', (c) => {
  const restart = !ctx;
  cfg = { ...cfg, ...c };
  if (gain) gain.gain.setTargetAtTime(level(cfg.volume), ctx.currentTime, 0.05);
  if (restart) start();
});
navigator.mediaDevices.addEventListener('devicechange', () => { if (ctx) setTimeout(start, 800); });
