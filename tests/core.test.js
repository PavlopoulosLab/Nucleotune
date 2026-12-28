import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/alignment.js';
import '../js/core/share.js';
import '../js/core/compare.js';
import '../js/core/validate.js';
import '../js/core/midiout.js';

const SS = globalThis.SS;

test('settings survive a share-link round trip, including non-ASCII mode names', () => {
  const state = { c: { tempo: '96', mode: 'I · Hydrophobicity' }, s: { t: 'lib', i: 0 } };
  const text = SS.encodeSettings(state);
  assert.match(text, /^[A-Za-z0-9_-]+$/);
  assert.deepEqual(SS.decodeSettings(text), state);
});

test('a damaged or oversized share link is rejected', () => {
  assert.equal(SS.decodeSettings('%%%'), null);
  assert.equal(SS.decodeSettings('bm90IGpzb24'), null);
  assert.equal(SS.decodeSettings(SS.encodeSettings([1, 2])), null);
  assert.equal(SS.decodeSettings('A'.repeat(20001)), null);
});

test('pair comparison ignores gaps and counts differences by column', () => {
  assert.deepEqual(SS.comparePair('ACGT-A', 'ACCTGA'), { compared: 5, identical: 4, identity: 0.8, diff: [2] });
  assert.deepEqual(SS.comparePair('--', 'AC'), { compared: 0, identical: 0, identity: null, diff: [] });
});

test('a note map from a project file is accepted only if it holds letters and MIDI notes', () => {
  assert.deepEqual(SS.safeMap({ A: 60, C: -1 }), { A: 60, C: -1 });
  assert.equal(SS.safeMap({ "A');alert(1)//": 60 }), null);
  assert.equal(SS.safeMap({ A: '60"><img>' }), null);
  assert.equal(SS.safeMap({ A: 400 }), null);
  assert.equal(SS.safeMap(null), null);
});

test('MIDI output gives each instrument a channel and puts drums on channel 10', () => {
  const voices = { Piano: 0, Flute: 73, Drums: 0 };
  const channels = new Map();
  const piano = SS.midiMessages({ sound: 'Piano', p: 60, v: 1 }, voices, channels);
  assert.deepEqual(piano.on, [[0xc0, 0], [0x90, 60, 110]]);
  assert.deepEqual(piano.off, [0x80, 60, 0]);
  const again = SS.midiMessages({ sound: 'Piano', p: 62, v: 2 }, voices, channels);
  assert.deepEqual(again.on, [[0x90, 62, 127]]);
  const flute = SS.midiMessages({ sound: 'Flute', p: 72, v: 0.5 }, voices, channels);
  assert.deepEqual(flute.on, [[0xc1, 73], [0x91, 72, 55]]);
  const drum = SS.midiMessages({ sound: 'Drums', p: 36, v: 0.5 }, voices, channels);
  assert.deepEqual(drum.on[1], [0x99, 36, 55]);
});

test('MIDI output drops notes once all 15 pitched channels are taken', () => {
  const voices = Object.fromEntries(Array.from({ length: 16 }, (_, i) => ['v' + i, i]));
  const channels = new Map();
  const sent = Object.keys(voices).map(sound => SS.midiMessages({ sound, p: 60, v: 1 }, voices, channels));
  assert.equal(sent.filter(Boolean).length, 15);
  assert.equal(sent[15], null);
});

test('MIDI output gives a channel on when its notes have ended, first the one used longest ago', () => {
  const voices = { ...Object.fromEntries(Array.from({ length: 40 }, (_, i) => ['v' + i, i])), Drums: 0 };
  const channels = new Map();
  const send = (sound, busy) => SS.midiMessages({ sound, p: 60, v: 1 }, voices, channels, busy);
  const idle = () => false;
  send('Drums', idle);
  for (let i = 0; i < 15; i++) send('v' + i, idle);
  // Heard again, so v1 is now the one that rests longest.
  send('v0', idle);
  const first = send('v15', idle);
  assert.deepEqual(first.on, [[0xc1, 15], [0x91, 60, 110]]);
  // The one that lost its channel gets another, and says again which instrument it is.
  assert.deepEqual(send('v1', idle).on, [[0xc2, 1], [0x92, 60, 110]]);
  // Channels with notes that still sound are left alone.
  assert.equal(send('v20', channel => channel !== 7).on[0][0], 0xc7);
  assert.equal(send('v21', () => true), null);
  // The drums keep theirs.
  for (let i = 0; i < 40; i++) assert.notEqual(send('v' + i, idle).off[0], 0x89);
  assert.equal(send('Drums', idle).off[0], 0x89);
  assert.equal(new Set(channels.values()).size, channels.size)
});
