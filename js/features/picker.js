'use strict';
// One window for whatever comes back from a database: what was found, with tick boxes to choose what to import.
document.body.insertAdjacentHTML('beforeend', '<dialog id="pickBox" aria-labelledby="pickTitle"><h2 id="pickTitle"></h2><p id="pickIntro"></p><p id="pickEffect"></p>' +
    '<div class="row compact" id="pickAllRow"><button id="pickAll">Select all</button><button id="pickNone">Select none</button><span id="pickCount" class="hint" role="status"></span></div>' +
    '<div id="pickScroll"><table id="pickTable"></table></div><p id="pickNote" class="hint"></p><div class="row" id="pickActions"></div></dialog>');

// Opens the window and answers with the rows chosen and the button pressed, or with nothing when it is closed.
// effect: whether the choice will 'replace' what is open or 'add' to it, which the window says; columns: headings; items: rows of cells; checked: the rows ticked at first; actions: [{ label, value, primary, least }]; most: how many rows may be ticked.
// There is one window, so a second list waits until the first is answered.
let pickTurn = Promise.resolve();
function pickFrom(options) {
    const turn = pickTurn.then(() => showPick(options));
    pickTurn = turn.catch(() => {});
    return turn
}
function showPick({ title, effect, intro = '', note = '', columns, items, checked = [], single = false, most = Infinity, actions }) {
    $('pickTitle').textContent = title;
    $('pickIntro').textContent = intro;
    $('pickEffect').textContent = effect === 'replace' ? (touring?.asks ?? replaceable()).says : effect === 'add' ? addWords() : '';
    $('pickNote').textContent = note;
    $('pickAllRow').hidden = single || items.length < 3;
    const asked = rows,
        kind = single ? 'radio' : 'checkbox',
        start = new Set(checked);
    $('pickTable').innerHTML = '<thead><tr><th><span class="sr">Import</span></th>' + columns.map(c => '<th>' + esc(c) + '</th>').join('') + '</tr></thead><tbody>' +
        items.map((cells, i) => '<tr><td><input type="' + kind + '" name="pick" data-i="' + i + '"' + (start.has(i) ? ' checked' : '') + ' aria-label="Import row ' + (i + 1) + '"></td>' +
            cells.map(c => '<td>' + esc(String(c)) + '</td>').join('') + '</tr>').join('') + '</tbody>';
    const boxes = () => Array.from($('pickTable').querySelectorAll('input')),
        picked = () => boxes().filter(b => b.checked).map(b => +b.dataset.i),
        update = () => {
            const n = picked().length;
            $('pickCount').textContent = n + ' of ' + items.length + ' chosen' + (n > most ? '. Choose ' + most + ' or fewer.' : '');
            for (const b of $('pickActions').querySelectorAll('[data-least]')) b.disabled = n < +b.dataset.least || n > most
        };
    return new Promise(done => {
        let answer = null;
        $('pickActions').replaceChildren(...actions.map(a => {
            const b = document.createElement('button');
            b.textContent = a.label;
            if (a.primary) b.className = 'primary';
            b.dataset.least = a.least ?? 1;
            b.onclick = () => {
                answer = { picked: picked(), action: a.value };
                $('pickBox').close()
            };
            return b
        }), Object.assign(document.createElement('button'), { textContent: 'Cancel', onclick: () => $('pickBox').close() }));
        $('pickTable').onchange = update;
        $('pickAll').onclick = () => (boxes().forEach(b => b.checked = true), update());
        $('pickNone').onclick = () => (boxes().forEach(b => b.checked = false), update());
        $('pickBox').onclose = () => {
            // A file may have been dropped on the page meanwhile.
            if (answer && effect && rows !== asked) {
                answer = null;
                tell('The sequences changed, so nothing was imported.')
            }
            done(answer)
        };
        update();
        $('pickBox').showModal()
    })
}
