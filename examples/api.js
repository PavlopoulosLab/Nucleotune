'use strict';
const $ = id => document.getElementById(id),
    say = text => $('says').textContent = text,
    // Whatever goes wrong is said on the page.
    attempt = f => async () => {
        try {
            await f()
        } catch (e) {
            say(e.message)
        }
    };

attempt(async () => {
    const tune = await Nucleotune.open({ in: '#player' });
    let sequences = [];

    // Calls: each returns a promise.
    const load = async () => {
        await tune.load($('sequences').value, { title: 'From the example page' });
        await tune.set({ mode: 'Direct' })
    };
    $('load').onclick = attempt(load);
    $('play').onclick = attempt(() => tune.state.playing ? tune.pause() : tune.play());

    const { options } = (await tune.settings()).find(x => x.name === 'mode');
    $('mode').replaceChildren(...options.map(name => new Option(name)));

    // Two values that go both ways: this page sets them, and shows what the visitor chooses in the Studio.
    const tempo = tune.observe('settings.tempo'),
        mode = tune.observe('settings.mode');
    tempo.subscribe(x => $('tempo').value = x);
    mode.subscribe(x => $('mode').value = x);
    // What the Studio refuses goes back to what it has.
    $('tempo').onchange = attempt(() => tempo.set(+$('tempo').value).finally(() => $('tempo').value = tempo.value));
    $('mode').onchange = attempt(() => mode.set($('mode').value).finally(() => $('mode').value = mode.value));

    // The page follows the music.
    tune.watch('playing', on => $('play').textContent = on ? 'Pause' : 'Play');
    const showColumn = () => $('letters').textContent = sequences.map(s => s.letters[tune.state.column - 1] ?? '').join('');
    tune.watch('column', showColumn);
    // The letters are not part of the state, so they are fetched when other sequences are open, also when the visitor opened them.
    tune.watch(['title', 'columns', 'alphabet'], attempt(async () => {
        sequences = await tune.sequences();
        showColumn()
    }));
    // A screen reader reads the first line whenever it changes, so what changes with every column has a line of its own.
    tune.watch(s => s.title + ', ' + s.rows.length + ' sequences, ' + s.columns + ' columns.', say);
    tune.watch(s => 'Column ' + s.column + ', ' + s.sounding.length + ' notes sound. Its letters:', text => $('now').textContent = text);

    await load();
    for (const e of document.querySelectorAll('[disabled]')) e.disabled = false
})();
