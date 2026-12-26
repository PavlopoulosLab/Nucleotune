// The numbers the paper gives for how the forecast behaves on random notes and on known melodies.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/forecast.js';

const { SS } = globalThis,
    voice = (notes, part, from = 0, band = false) => {
        let at = from;
        return notes.map(([p, l]) => ({ at: (at += l) - l, l, p, v: band ? .6 : 1, part, band }))
    },
    chords = (list, l) => list.flatMap((root, i) => ({ C: [48, 52, 55], F: [53, 57, 60], G: [55, 59, 62] })[root].map(p => ({ at: i * l, l, p, v: .6, part: 'Harmony', band: true }))),
    q = (...ps) => ps.map(p => [p, 1]),
    // Ode to Joy, first two lines, over one triad in every half bar.
    ODE = [...q(64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64), [64, 1.5], [62, .5], [62, 2], ...q(64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64), [62, 1.5], [60, .5], [60, 2]],
    ODE_CHORDS = chords(['C', 'C', 'C', 'G', 'C', 'C', 'C', 'G', 'C', 'C', 'C', 'G', 'C', 'C', 'G', 'C'], 2),
    TWINKLE = [...q(60, 60, 67, 67, 69, 69), [67, 2], ...q(65, 65, 64, 64, 62, 62), [60, 2]],
    TWINKLE_CHORDS = chords(['C', 'C', 'F', 'C', 'F', 'C', 'G', 'C'], 2),
    half = q(60, 62, 64, 60, 60, 62, 64, 60),
    FRERE = [...half, ...q(64, 65), [67, 2], ...q(64, 65), [67, 2]];

let seed = 7;
const random = () => (seed = seed * 16807 % 2147483647) / 2147483647,
    average = list => list.reduce((s, x) => s + x) / list.length;

test('random notes score close to 0', () => {
    const scores = Array.from({ length: 1000 }, () => SS.forecast(['a', 'b'].flatMap(part =>
        voice(Array.from({ length: 500 }, () => [48 + Math.floor(random() * 25), 1]), part))).score).sort((a, b) => a - b);
    console.log('random', average(scores), scores[950]);
    assert.ok(average(scores) < 2);
    assert.ok(scores[950] <= 5)
});

test('known melodies score high, and lower against the wrong chords', () => {
    const ode = SS.forecast([...voice(ODE, 'a'), ...ODE_CHORDS]).score,
        twinkle = SS.forecast([...voice(TWINKLE, 'a'), ...TWINKLE_CHORDS]).score,
        frere = SS.forecast([...voice(FRERE, 'a'), ...voice(FRERE, 'b', 8)]).score,
        wrong = SS.forecast([...voice(ODE.map(([p, l]) => [p + 1, l]), 'a'), ...ODE_CHORDS]).score,
        mixed = average(Array.from({ length: 1000 }, () => {
            const ps = ODE.map(n => n[0]);
            for (let i = ps.length - 1; i > 0; i--) {
                const j = Math.floor(random() * (i + 1));
                [ps[i], ps[j]] = [ps[j], ps[i]]
            }
            return SS.forecast([...voice(ODE.map(([, l], i) => [ps[i], l]), 'a'), ...ODE_CHORDS]).score
        }));
    console.log({ ode, twinkle, frere, wrong, mixed });
    assert.ok(Math.min(ode, twinkle, frere) >= 90);
    assert.ok(wrong < 50);
    // What the forecast does not hear: the same notes in any order.
    assert.ok(mixed > 70 && mixed < ode);
    assert.equal(SS.forecast(voice(q(...Array(32).fill(60)), 'a')).score, 100)
});
