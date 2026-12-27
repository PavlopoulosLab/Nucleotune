// The box on the timeline that chooses the part to play.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';
import { FakeAudio } from './helpers/audio.js';

// The stand-in page is 800 wide, so with 80 columns one column is 10.
const open = (view = 'music') => {
        const page = openStudio({ url: '?view=' + view });
        page.run(`($('type').value = 'DNA', load('>a\\n${'ACGT'.repeat(20)}\\n>b\\n${'ACGA'.repeat(20)}'), 1)`);
        page.part = () => page.run('[A + 1, B + 1]');
        page.pull = (id, from, ...to) => {
            const say = (type, x) => page.$(id).dispatchEvent({ type, clientX: x, button: 0, pointerId: 1 });
            say('pointerdown', from);
            for (const x of to) say('pointermove', x);
            return () => say('pointerup', to.at(-1))
        };
        page.key = (id, key) => {
            const e = { type: 'keydown', key, preventDefault() { this.prevented = true }, stopPropagation() { this.stopped = true } };
            page.$(id).dispatchEvent(e);
            return e
        };
        return page
    };

test('pulling the ends of the box chooses the part that plays, in both views', () => {
    for (const view of ['music', 'science']) {
        const page = open(view), { $ } = page;
        assert.equal($('trimAll').hidden, true);
        page.pull('trimStart', 0, 95, 200)();
        assert.deepEqual(page.part(), [21, 80]);
        page.pull('trimEnd', 800, 400)();
        assert.deepEqual(page.part(), [21, 40]);
        assert.equal(page.run('plan.length'), 20);
        assert.deepEqual([$('from').value, $('to').value], ['21', '40']);
        assert.deepEqual([$('trimBox').style.left, $('trimBox').style.width, $('trimEnd').style.left], ['25%', '25%', '50%']);
        assert.equal($('trimAll').hidden, false);
        $('trimAll').click();
        assert.deepEqual(page.part(), [1, 80])
    }
});

test('pulling the middle moves the part and keeps its length', () => {
    const page = open();
    page.run("($('from').value = 21, $('to').value = 40, range(), 1)");
    page.pull('trimBox', 300, 350)();
    assert.deepEqual(page.part(), [26, 45]);
    page.pull('trimBox', 300, 5000)();
    assert.deepEqual(page.part(), [61, 80]);
    page.pull('trimBox', 700, -5000)();
    assert.deepEqual(page.part(), [1, 20])
});

test('the part is said while the box is pulled, and plays when it is let go', () => {
    const page = open(), { $ } = page,
        letGo = page.pull('trimStart', 0, 400);
    assert.deepEqual(page.part(), [1, 80]);
    assert.deepEqual([$('trimNow').hidden, $('trimNow').textContent], [false, 'Columns 41 to 80']);
    // What plays meanwhile draws the page again, and the box stays in the hand.
    page.run('(draw(), 1)');
    assert.equal($('trimStart').style.left, '50%');
    letGo();
    assert.deepEqual(page.part(), [41, 80]);
    assert.equal($('trimNow').hidden, true);
    // Called off, for example by a call on a phone.
    page.pull('trimStart', 400, 600);
    $('trimStart').dispatchEvent({ type: 'pointercancel' });
    assert.deepEqual([page.part(), $('trimStart').style.left], [[41, 80], '50%'])
});

test('an end stops at the other one, so that one column is left', () => {
    const page = open();
    page.pull('trimEnd', 800, 300)();
    page.pull('trimStart', 0, 790)();
    assert.deepEqual(page.part(), [30, 30]);
    page.pull('trimEnd', 300, -50)();
    assert.deepEqual(page.part(), [30, 30])
});

test('the ends move with the keyboard and say where they are', () => {
    const page = open(), { $ } = page;
    const e = page.key('trimStart', 'ArrowRight');
    assert.ok(e.prevented && e.stopped);
    page.key('trimStart', 'PageUp');
    page.key('trimEnd', 'ArrowLeft');
    assert.deepEqual(page.part(), [12, 79]);
    assert.deepEqual(['aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-valuetext'].map(k => $('trimStart').getAttribute(k)), ['1', '79', '12', 'Column 12 of 80']);
    page.key('trimEnd', 'End');
    page.key('trimStart', 'Home');
    assert.deepEqual(page.part(), [1, 80]);
    assert.ok(!page.key('trimStart', 'Tab').prevented)
});

test('the position slider stays within the box', () => {
    const page = open(), { $, run } = page;
    run("($('from').value = 21, $('to').value = 40, range(), 1)");
    $('seek').value = '70';
    $('seek').oninput();
    assert.deepEqual([page.part(), run('pos')], [[21, 40], 39])
});

test('Undo takes the part back', () => {
    const page = open(), { run } = page;
    run('(remember(), 1)');
    page.pull('trimStart', 0, 400)();
    run('(remember(), undo(), 1)');
    assert.deepEqual(page.part(), [1, 80]);
    assert.equal(page.$('trimStart').style.left, '0%')
});

test('while the box is pulled the alignment shows the part at once, and the music follows when it is let go', () => {
    const page = openStudio({ url: '?view=science' });
    // Frames come at once here.
    page.run('(window.requestAnimationFrame = f => (f(), 1), 1)');
    page.run(`($('type').value = 'DNA', load('>a\\n${'ACGT'.repeat(20)}\\n>b\\n${'ACGA'.repeat(20)}'), 1)`);
    const planned = page.run('plan.length'),
        say = (type, x) => page.$('trimEnd').dispatchEvent({ type, clientX: x, button: 0, pointerId: 1 });
    say('pointerdown', 800);
    say('pointermove', 400);
    // The drawing already uses the new end, but nothing was planned again.
    assert.deepEqual(page.run('[A + 1, B + 1]'), [1, 40]);
    assert.equal(page.run('plan.length'), planned);
    say('pointerup', 400);
    assert.deepEqual(page.run('[A + 1, B + 1]'), [1, 40]);
    assert.equal(page.run('plan.length'), 40);
    // Let go off the box, the part is as it was.
    say('pointerdown', 400);
    say('pointermove', 200);
    page.$('trimEnd').dispatchEvent({ type: 'pointercancel', pointerId: 1 });
    assert.deepEqual(page.run('[A + 1, B + 1]'), [1, 40])
});

test('the range boxes show the range in use', () => {
    const page = open(), { $ } = page,
        use = (from, to) => (page.run(`($('from').value = '${from}', $('to').value = '${to}', range(), 1)`), [page.part(), $('from').value, $('to').value].flat().map(Number));
    assert.deepEqual(use(3.4, 9.6), [3, 10, 3, 10]);
    assert.deepEqual(use(30, 9), [3, 10, 3, 10])
});

test('a click beside the notes of the roll leaves the range', () => {
    const page = open(), { run } = page;
    run("($('from').value = 21, $('to').value = 40, range(), 1)");
    const click = x => (page.give('clicked', { clientX: x, shiftKey: false, target: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 200 }) } }), run("(columnClick('roll')(clicked), 1)"));
    for (const x of [5, 800]) {
        click(x);
        assert.deepEqual(page.part(), [21, 40])
    }
    click(420);
    assert.deepEqual([page.part(), run('pos')], [[21, 40], 30])
});

test('the music goes on in its own part while the box is pulled', async () => {
    const page = open(), { run } = page;
    let tick;
    page.give('AudioContext', FakeAudio);
    page.give('setInterval', f => (tick = f, 1));
    page.run('(window.requestAnimationFrame = f => (globalThis.nextFrame = f, 1), 1)');
    run('(seek(30), void play(), 1)');
    for (let i = 0; i < 20 && !tick; i++) await new Promise(r => setTimeout(r, 1));
    const later = columns => (run(`(ctx.currentTime += ${columns} * plan[1].t, 1)`), tick(), run('pos'));
    later(1);
    const before = run('pos');
    // Past the column that plays, and then to one before it.
    page.pull('trimStart', 0, 600);
    run('(nextFrame(), 1)');
    assert.equal(run('A'), 60);
    assert.equal(later(2), before + 2);
    page.$('trimStart').dispatchEvent({ type: 'pointermove', clientX: 200, pointerId: 1 });
    run('(nextFrame(), 1)');
    assert.equal(run('A'), 20);
    assert.equal(later(2), before + 4)
});
