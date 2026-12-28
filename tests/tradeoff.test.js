// The trade-off between smooth notes and notes that keep similar amino acids close.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/mapsearch.js';
import { openStudio } from './helpers/studio.js';

const SS = globalThis.SS;

test('the frontier holds each point that no other beats in both respects', () => {
    const p = (score, fit) => ({ score, fit }),
        points = [p(50, .7), p(60, .5), p(55, .4), p(70, .1), p(60, .6), p(70, .1), p(40, .7), p(65, null)];
    assert.deepEqual(SS.paretoFront(points), [p(50, .7), p(60, .6), p(70, .1)], 'from the most alike to the smoothest, each once');
    assert.deepEqual(SS.paretoFront([]), []);
    // Checked against the definition on many points.
    let n = 7;
    const next = () => (n = n * 16807 % 2147483647) / 2147483647,
        many = Array.from({ length: 300 }, () => p(Math.round(next() * 40), Math.round(next() * 40) / 40)),
        beaten = a => many.some(b => b.score >= a.score && b.fit >= a.fit && (b.score > a.score || b.fit > a.fit)),
        want = new Set(many.filter(a => !beaten(a)).map(a => a.score + ' ' + a.fit));
    assert.deepEqual(new Set(SS.paretoFront(many).map(a => a.score + ' ' + a.fit)), want)
});

const settle = async (page, busy) => {
    for (let i = 0; i < 20000 && page.run(busy); i++) await new Promise(r => setTimeout(r, 1))
};
const searched = async view => {
    const page = openStudio({ url: '?lib=0&view=' + view });
    page.give('setTimeout', setTimeout);
    page.run("$('to').value = 24; range(); 1");
    page.$('findNotes').click();
    for (let i = 0; i < 20000 && page.run('!!searching'); i++) {
        await new Promise(r => setTimeout(r, 1));
        if (page.run('searching?.trials > 150 && !searching.enough')) page.$('findNotes').click()
    }
    return page
};

test('the trade-off is drawn after a search, and any point of the line can be used', async () => {
    const page = await searched('science'), { run, $ } = page;
    assert.match($('schemes').innerHTML, /data-do="tradeoff"/);
    run('ACTIONS.tradeoff(); 1');
    await settle(page, '!!searching');
    const front = JSON.parse(run('JSON.stringify(tradeoff.front)'));
    assert.ok(front.length >= 3, front.length + ' points');
    front.slice(1).forEach((x, i) => assert.ok(x.score > front[i].score && x.fit < front[i].fit, 'smoother is less alike'));
    // What each point says is what the app measures for its notes.
    for (const i of [0, front.length - 1]) {
        run(`hearIt = () => {}; ACTIONS.trade(${i}); 1`);
        assert.equal(run('SS.forecast(forecastNotes()).score'), Math.round(front[i].score));
        assert.ok(Math.abs(run('pitchFit(map)') - front[i].fit) < 1e-9)
    }
    assert.match($('schemes').innerHTML, /<svg[^>]*role="img"[^>]*aria-label="[^"]+"/);
    assert.match($('schemes').innerHTML, /data-do="trade 0"/);
    run('ACTIONS.tradeCsv(); 1');
    const text = page.downloads.at(-1).text;
    assert.match(text, /^"?smoothness"?,"?similarity_BLOSUM62"?,"?palette"?,"?note_A"?,/);
    assert.equal(text.trim().split('\n').length, front.length + 1);
    // Other sequences have another trade-off.
    run("pick(1); 1");
    assert.equal(run('tradeoff'), null)
});

test('where the chords choose the pitch there is no trade-off to show', async () => {
    const { $ } = await searched('music');
    assert.doesNotMatch($('schemes').innerHTML, /tradeoff/);
    assert.match($('schemes').innerHTML, /set Listening mode to Direct first/)
});
