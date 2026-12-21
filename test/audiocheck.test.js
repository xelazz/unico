'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { analyze, fixPlan, isHeadphones } = require('../src/system/audiocheck');

const OUT = { id: '{0.0.0.00000000}.{11111111-1111-1111-1111-111111111111}', name: 'Cuffie (G435 Wireless Gaming Headset)', isDefault: true, isDefaultComm: true, volume: 40, muted: false };
const SPK = { id: '{0.0.0.00000000}.{44444444-4444-4444-4444-444444444444}', name: 'Altoparlanti (Realtek)', isDefault: false, isDefaultComm: false, volume: 70, muted: false };
const MIC = { id: '{0.0.1.00000000}.{22222222-2222-2222-2222-222222222222}', name: 'Auricolare (G435 Wireless Gaming Headset)', isDefault: true, isDefaultComm: true, volume: 85, muted: false };
const OTHER_MIC = { id: '{0.0.1.00000000}.{33333333-3333-3333-3333-333333333333}', name: 'Gruppo microfoni (Realtek)', isDefault: false, isDefaultComm: false, volume: 70, muted: false };

test('tutto a posto, con qualsiasi cuffia', () => {
  const r = analyze({ render: [OUT, SPK], capture: [MIC, OTHER_MIC], extra: { apo: {}, privacy: { user: 'Allow' } } });
  assert.ok(r.ok, JSON.stringify(r.items.filter((i) => !i.ok)));
  assert.match(r.items[0].title, /G435/);
  assert.deepStrictEqual(fixPlan(r), []);
});

test('microfono silenziato, a volume 0 e chiamate su un altro: si sistema da Windows', () => {
  const mic = { ...MIC, muted: true, volume: 0, isDefaultComm: false };
  const r = analyze({ render: [OUT], capture: [mic, { ...OTHER_MIC, isDefaultComm: true }] });
  assert.ok(!r.ok && r.fixable);
  assert.deepStrictEqual(fixPlan(r).map((s) => s.op).sort(), ['default', 'mute', 'volume']);
  assert.ok(fixPlan(r).every((s) => s.id === mic.id));
});

test('Equalizer APO sul microfono: segnalato, non riparabile da Unico', () => {
  const r = analyze({ render: [OUT], capture: [MIC], extra: { apo: { [MIC.id]: true } } });
  const it = r.items.find((i) => i.key === 'micApo');
  assert.strictEqual(it.ok, false);
  assert.strictEqual(it.fix, null);
  assert.strictEqual(r.fixable, false);
});

test('permesso negato viene spiegato', () => {
  const r = analyze({ render: [OUT], capture: [MIC], extra: { privacy: { desktop: 'Deny' } } });
  assert.strictEqual(r.items.find((i) => i.key === 'privacy').fix, 'privacy');
  assert.deepStrictEqual(fixPlan(r), []);
});

test('nessun dispositivo: nessuna azione', () => {
  const r = analyze({ render: [], capture: [] });
  assert.strictEqual(r.ok, false);
  assert.deepStrictEqual(fixPlan(r), []);
});

test('chiamate su un altro dispositivo: imposta anche il ruolo comunicazioni', () => {
  const r = analyze({ render: [{ ...OUT, isDefaultComm: false }, { ...SPK, isDefaultComm: true }], capture: [MIC] });
  assert.match(r.items[0].detail, /Realtek/);
  assert.deepStrictEqual(fixPlan(r), [{ op: 'default', id: OUT.id }]);
});

test('audio a volume 0: riportato al 40%', () => {
  const r = analyze({ render: [{ ...OUT, volume: 0, muted: true }], capture: [MIC] });
  assert.deepStrictEqual(fixPlan(r), [{ op: 'mute', id: OUT.id, mute: false }, { op: 'volume', id: OUT.id, volume: 40 }]);
});

test('cuffie e auricolari riconosciuti, altoparlanti no', () => {
  for (const n of ['Cuffie (G435 Wireless Gaming Headset)', 'Auricolare (G435)', 'Headphones (EarPods)', 'Cuffie (USB-C to 3.5mm Headphone Jack Adapter)']) assert.ok(isHeadphones(n), n);
  for (const n of ['Altoparlanti (Realtek(R) Audio)', 'PHL 273V7 (NVIDIA High Definition Audio)']) assert.ok(!isHeadphones(n), n);
});
