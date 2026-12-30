// Sound on a phone: heard with the silent switch on, and back again after a call.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';
import { FakeAudio } from './helpers/audio.js';

const phone = file => {
    const page = openStudio({ file }), session = { type: 'auto' }, seen = [];
    page.run('1');
    page.give('navigator', { audioSession: session });
    page.give('AudioContext', class extends FakeAudio {
        constructor(...a) { super(...a); seen.push(session.type) }
    });
    return { ...page, session, seen }
};

test('an iPhone is told that this is music before the first sound, so that its silent switch does not mute it', async () => {
    const studio = phone('studio.html');
    await studio.wait('audio()');
    assert.deepEqual(studio.seen, ['playback']);
    const explorer = phone('explore.html');
    explorer.run('audio(); 1');
    assert.deepEqual(explorer.seen, ['playback']);
    const home = phone('index.html');
    home.$('hear').click();
    assert.deepEqual(home.seen, ['playback'])
});

test('a browser without audio sessions plays as before', async () => {
    const page = openStudio();
    page.give('AudioContext', FakeAudio);
    await page.wait('audio()')
});

test('sound that the phone paused wakes at the next touch', async () => {
    const page = phone('studio.html');
    page.fire('touchend');
    await page.wait('audio()');
    page.run("globalThis.woken = 0; Object.defineProperty(ctx, 'state', { value: 'interrupted', writable: true, configurable: true }); ctx.resume = async () => { woken++ }; 1");
    page.fire('touchend');
    assert.equal(page.run('woken'), 1);
    page.run("ctx.state = 'running'; 1");
    page.fire('touchend');
    assert.equal(page.run('woken'), 1)
});
