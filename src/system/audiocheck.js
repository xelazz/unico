'use strict';
// Controllo di audio e microfono che Windows sta usando (qualsiasi cuffia, auricolare o altoparlante).
// Tutto avviene in Windows (dispositivo predefinito, volume, silenziamento): alle periferiche non viene
// mandato nessun comando, quindi niente può bloccarle.

const guidOf = (id) => { const m = String(id || '').match(/\{[0-9a-f-]{36}\}$/i); return m ? m[0] : null; };
// cuffie e auricolari: l'unica uscita su cui è sicuro rimandare la voce (dagli altoparlanti fischierebbe)
const isHeadphones = (name) => /cuffi|auricolar|headset|headphone|earpods|earbuds|airpods|buds|hands-free|vivavoce|g435/i.test(String(name || ''));
// nome leggibile: "Cuffie (G435 Wireless Gaming Headset)" → "G435 Wireless Gaming Headset"
const shortName = (d) => { const n = String((d && d.name) || ''); const m = n.match(/\(([^)]+)\)\s*$/); return m ? m[1] : n; };

// render/capture: liste da audioDevices; extra: { apo: { id: bool }, privacy: { user, desktop, machine } }
function analyze({ render = [], capture = [], extra = {} }) {
  const out = render.find((d) => d.isDefault) || null;
  const outComm = render.find((d) => d.isDefaultComm) || null;
  const mic = capture.find((d) => d.isDefault) || null;
  const micComm = capture.find((d) => d.isDefaultComm) || null;
  const items = [];
  const add = (key, ok, title, detail, fix = null) => items.push({ key, ok: !!ok, title, detail, fix });

  if (out) {
    const same = !outComm || outComm.id === out.id;
    add('outDefault', same, `Audio: ${shortName(out)}`,
      same ? 'È l\'uscita audio di Windows, anche per le chiamate.' : `Le chiamate (Discord, Teams) escono da ${shortName(outComm)}.`, 'outDefault');
    add('outMuted', !out.muted, 'Audio non silenziato', out.muted ? 'L\'uscita audio è silenziata in Windows.' : 'Non silenziato.', 'outMuted');
    add('outVolume', out.volume >= 5, 'Volume dell\'audio', out.volume >= 5 ? `${out.volume}%.` : `${out.volume}%: non senti niente.`, 'outVolume');
  } else add('out', false, 'Uscita audio', 'Windows non ha un\'uscita audio: collega o accendi cuffie o altoparlanti.');

  if (mic) {
    const same = !micComm || micComm.id === mic.id;
    add('micDefault', same, `Microfono: ${shortName(mic)}`,
      same ? 'È il microfono di Windows, anche per le chiamate.' : `Nelle chiamate Windows usa ${shortName(micComm)}.`, 'micDefault');
    add('micMuted', !mic.muted, 'Microfono attivo in Windows', mic.muted ? 'Il microfono è silenziato in Windows.' : 'Non silenziato.', 'micMuted');
    add('micVolume', mic.volume >= 30, 'Volume del microfono', mic.volume >= 30 ? `${mic.volume}%.` : `Solo ${mic.volume}%: gli altri ti sentono poco o niente.`, 'micVolume');
    const apoOnMic = extra.apo && extra.apo[mic.id];
    add('micApo', !apoOnMic, 'Nessun filtro sul microfono', apoOnMic ? 'Equalizer APO è installato sul microfono e può bloccarlo. Va tolto dal Configurator di Equalizer APO (serve il "Sì" da amministratore).' : 'Equalizer APO non tocca il microfono.');
  } else add('mic', false, 'Microfono', 'Windows non ha un microfono: collega o accendi cuffie o auricolari.');

  const p = extra.privacy || {};
  const denied = [p.machine, p.user, p.desktop].some((v) => String(v || '').toLowerCase() === 'deny');
  add('privacy', !denied, 'Permesso microfono di Windows', denied ? 'In Privacy e sicurezza → Microfono l\'accesso è disattivato: le app non possono usarlo.' : 'Le app possono usare il microfono.', denied ? 'privacy' : null);

  const bad = items.filter((i) => !i.ok);
  return { out, mic, items, ok: bad.length === 0, fixable: bad.some((i) => i.fix && i.fix !== 'privacy') };
}

// Azioni per sistemare quello che si può sistemare da Windows senza diritti di amministratore.
function fixPlan(result) {
  const steps = [];
  const bad = new Set(result.items.filter((i) => !i.ok && i.fix).map((i) => i.fix));
  if (result.out && bad.has('outDefault')) steps.push({ op: 'default', id: result.out.id });
  if (result.out && bad.has('outMuted')) steps.push({ op: 'mute', id: result.out.id, mute: false });
  if (result.out && bad.has('outVolume')) steps.push({ op: 'volume', id: result.out.id, volume: 40 });
  if (result.mic && bad.has('micDefault')) steps.push({ op: 'default', id: result.mic.id });
  if (result.mic && bad.has('micMuted')) steps.push({ op: 'mute', id: result.mic.id, mute: false });
  if (result.mic && bad.has('micVolume')) steps.push({ op: 'volume', id: result.mic.id, volume: 80 });
  return steps;
}

module.exports = { analyze, fixPlan, guidOf, isHeadphones, shortName };
