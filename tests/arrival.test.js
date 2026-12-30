// What a visitor finds on arriving: the Studio opens on Import, says why the sound changes, and keeps its examples short.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openStudio, read } from './helpers/studio.js';

const at = run => run('[view, pages[page]]'),
    root = new URL('../', import.meta.url);

test('the Studio opens on Import, and a link still opens what it names', () => {
    assert.deepEqual(at(openStudio().run), ['data', 'Load sequences']);
    assert.equal(openStudio().run("$('p15').hidden"), false);
    for (const [url, where] of [['?view=music', ['music', 'Style and tempo']], ['?lib=0', ['music', 'Style and tempo']], ['?tab=0', ['music', 'Key and harmony']], ['?view=science', ['science', 'Conserved stretches']], ['?style=3', ['music', 'Style and tempo']]])
        assert.deepEqual(at(openStudio({ url }).run), where, url)
});

test('coming back to the Studio lands on Import with the work still open, and a refresh stays where it was', () => {
    const first = openStudio({ url: '?lib=0&view=stats' });
    first.run("(tab(4), saveWork(), 1)");
    const { sessionStorage } = first,
        label = first.run('label'),
        again = openStudio({ sessionStorage });
    assert.deepEqual(at(again.run), ['data', 'Load sequences']);
    assert.equal(again.run('label'), label);
    const same = openStudio({ url: '?lib=0&view=stats', sessionStorage: first.sessionStorage, navigation: 'reload' });
    assert.equal(same.run('label'), label);
    const back = openStudio({ url: '?lib=0&view=stats' });
    back.run("(tab(4), saveWork(), 1)");
    assert.deepEqual(at(openStudio({ url: '?lib=0&view=stats', sessionStorage: back.sessionStorage, navigation: 'reload' }).run), ['stats', 'Tests'])
});

test('no section has the name of the group it is in', () => {
    const { run } = openStudio();
    for (const [group, , sections] of run('MENU')) for (const i of sections) assert.notEqual(run(`pages[${i}]`), group)
});

test('changing to a tab with another sound says why, once in each direction', () => {
    const { run, $ } = openStudio({ url: '?lib=0' }),
        go = v => (run("($('notice').textContent = '', 1)"), run(`(document.querySelector('[data-view-button=${v}]').click(), 1)`), $('notice').textContent);
    assert.match(go('science'), /plain notes/);
    assert.match(go('science'), /^$/);
    assert.equal(go('stats'), '');
    assert.match(go('music'), /full arrangement/);
    assert.equal(go('science'), '');
    assert.match($('soundWhy').textContent, /Music/);
    // Without the arrangement nothing is said about one.
    const plain = openStudio({ url: '?lib=0&mode=Direct' });
    plain.run("(document.querySelector('[data-view-button=science]').click(), 1)");
    assert.doesNotMatch(plain.$('notice').textContent, /full arrangement/)
});

test('an example shows its name and short marks, and keeps the rest for the pointer, the keyboard and Details', () => {
    const { run, $ } = openStudio(),
        cards = $('library').querySelectorAll('button').filter(b => /^pick /.test(b.dataset.do ?? ''));
    assert.ok(cards.length > 60);
    for (const b of cards) {
        const shown = b.childNodes.filter(n => !n.attrs || !/\bmore\b/.test(n.className)).map(n => n.textContent ?? n).join(' ');
        assert.ok(shown.length < 75, shown);
        assert.doesNotMatch(shown, /identity|gaps/);
        const i = +b.dataset.do.split(' ')[1],
            about = b.getAttribute('data-about');
        assert.ok(about.includes(run(`shelf[${i}][4]`)), about);
        assert.equal(run(`SS.explanationOf($('library').querySelectorAll('button').find(b => b.dataset.do === 'pick ${i}'))`), about)
    }
    assert.match(cards.find(b => b.textContent.startsWith('Beta globin with')).getAttribute('data-about'), /79% identity.*0\.3% gaps.*1A3N.*187 variants/);
    $('shelfDetails').click();
    assert.equal($('shelfDetails').getAttribute('aria-pressed'), 'true');
    assert.ok($('library').classList.contains('details'))
});

test('every page fetches its scripts together and in order, and the Studio shows itself once it is ready', () => {
    for (const page of ['index.html', 'studio.html', 'explore.html', 'help.html', 'about.html']) {
        const tags = read(page).match(/<script [^>]*>/g);
        for (const tag of tags) if (!tag.includes('js/theme.js')) assert.match(tag, / defer>/, page + ' ' + tag)
    }
    assert.match(read('studio.html'), /<body[^>]*class="starting"/);
    assert.equal(openStudio().run("document.body.classList.contains('starting')"), false);
    // A script that fails must not leave an empty page for good.
    assert.match(read('css/theme.css'), /\.starting #loading \{ animation: leave/)
});

test('each script and style is asked for by the content it has now', async () => {
    const { stampOf } = await import('../tools/stamp.mjs');
    for (const page of ['index.html', 'studio.html', 'explore.html', 'help.html', 'about.html'])
        for (const [, path, mark] of read(page).matchAll(/(?:src|href)="((?:js|css)\/[^"?]+)(?:\?v=([^"]*))?"/g))
            assert.equal(mark, stampOf(readFileSync(new URL(path, root))), page + ': ' + path + '. Run: npm run stamp')
});

test('a matrix says its positions, not a number of rows', () => {
    const { run } = openStudio();
    for (const text of run('shelf.filter(x => SS.MATRICES[x[2]]).map(shelfBadges)')) assert.match(text, /(Matrix|Profile), \d+ positions/)
});

test('Help finds every word that it shows', () => {
    for (const d of openStudio().run('SS_DOCS')) {
        const words = d.html.replace(/<[^>]+>/g, ' ').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&').toLowerCase().split(/\s+/).filter(Boolean),
            index = d.index.replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&');
        assert.deepEqual(words.filter(w => !index.includes(w)), [], d.title)
    }
});

test('a slow request brings the loading page with the dancing logo, and a quick one does not', async () => {
    const timers = [],
        page = openStudio({ has: { setTimeout: (f, ms) => timers.push([f, ms]), clearTimeout: n => { if (n) timers[n - 1] = null } } }),
        due = () => timers.splice(0).filter(Boolean).filter(([, ms]) => ms <= 400).forEach(([f]) => f()),
        on = () => page.$('loading').classList.contains('on'),
        later = async () => { for (let i = 0; i < 5; i++) await new Promise(r => setTimeout(r)) };
    timers.length = 0;
    page.run("whileLoading('Waiting for UniProt', Promise.resolve(1)), 1");
    await later();
    due();
    assert.equal(on(), false);
    page.run("whileLoading('Waiting for UniProt', new Promise(done => arrive2 = done)), 1");
    due();
    assert.equal(on(), true);
    assert.equal(page.$('loadingSays').textContent, 'Waiting for UniProt');
    page.run('arrive2(), 1');
    await later();
    due();
    assert.equal(on(), false);
    // The visitor may go on meanwhile.
    page.run("whileLoading('Waiting for UniProt', new Promise(() => {})), 1");
    due();
    page.$('loadingHide').click();
    assert.equal(on(), false)
});
