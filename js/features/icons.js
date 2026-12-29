'use strict';
// Icons for the tabs, the groups and every section. With the panel closed the sections stay at the left edge as icons.
const ICONS = {
    data: 'M4 5c0-1.7 12-1.7 12 0v10c0 1.7-12 1.7-12 0zM4 5c0 1.7 12 1.7 12 0M4 10c0 1.7 12 1.7 12 0',
    music: 'M8 15V4l8-2v11M8 15a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM16 13a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
    science: 'M6 2c0 6 8 6 8 12v4M14 2c0 6-8 6-8 12v4M7 6h6M7 14h6',
    stats: 'M3 17h14M5 17V10M9 17V4M13 17v-6M17 17V7'
},
    SECTION_ICONS = {
        0: 'M3 4h14v12H3zM7 4v7M10 4v7M13 4v7', 1: 'M5 3v14M10 3v14M15 3v14M3 7h4M8 12h4M13 6h4',
        2: 'M3 7c0-2 14-2 14 0v6c0 2-14 2-14 0zM3 7c0 2 14 2 14 0M6 2l3 4M14 2l-3 4', 3: 'M10 2l2 6 6 2-6 2-2 6-2-6-6-2 6-2z',
        4: 'M2 16c4 0 4-12 8-12s4 12 8 12M2 17.5h16', 5: 'M3 4h14v12H3zM3 8h14M3 12h14M8 4v12M13 4v12',
        6: 'M3 4h14v12H3zM8 7v6l5-3z', 8: 'M10 2l7 4v8l-7 4-7-4V6z',
        10: 'M10 2l7 4v8l-7 4-7-4V6zM3 6l7 4 7-4M10 10v8',
        11: 'M7 17l3-14 3 14zM10 12l4-5M5 17h10', 12: 'M3 3h7l7 7-7 7-7-7zM7 7h.01',
        13: 'M4 9a5 5 0 0 1 9-3l2 2M16 11a5 5 0 0 1-9 3l-2-2M15 4v4h-4M5 16v-4h4', 14: 'M3 17l1-4 9-9 3 3-9 9zM12 5l3 3',
        15: 'M2 5h6l2 2h8v9H2z', 16: 'M3 5h9M3 10h9M3 15h9M15 7l3 3-3 3',
        17: 'M8.5 3a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11zM12.5 12.5L17 17', 18: 'M4 4v12M4 4h4M4 10h6M4 16h6M10 7v6M10 7h6M10 13h6',
        19: 'M10 2v4M10 14v4M2 10h4M14 10h4M10 7l3 3-3 3-3-3z', 20: 'M10 2l2.4 5 5.6.8-4 3.9 1 5.5-5-2.7-5 2.7 1-5.5-4-3.9 5.6-.8z',
        21: 'M3 10h10M10 6l4 4-4 4M17 4v12', 22: 'M3 3h6v6H3zM11 3h6v6h-6zM3 11h6v6H3zM11 11h6v6h-6z',
        23: 'M3 4h14l-5 7v5l-4 2v-7z', 24: 'M6 3H3v14h3M14 3h3v14h-3M8 10h4',
        25: 'M4 13v-3a6 6 0 0 1 12 0v3M2 13h4v5H2zM14 13h4v5h-4z', 26: 'M2 5h16M2 8h16M2 11h16M2 14h16M12 3v11',
        27: 'M3 4h14v12H3zM3 13l4-4 4 4 2-2 4 4', 28: 'M3 4h14v12H3zM3 8h14M3 12h14M9 4v12',
        29: 'M5 18V3h10l-2 4 2 4H5', 30: 'M10 3l7 13H3z', 31: 'M4 15h.01M7 9h.01M11 13h.01M14 6h.01M16.5 11h.01',
        32: 'M14 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM5 8a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM14 13a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM7 9l5-3M7 11l5 3',
        // Measurements: a ruler.
        33: 'M3 14L14 3l3 3L6 17zM6.5 10.5l1.5 1.5M9 8l1.5 1.5M11.5 5.5l1.5 1.5',
        // The piano, a logo, a wave and two maps.
        41: 'M2 4h16v12H2zM6 4v12M10 4v12M14 4v12', 42: 'M3 17V6l3-3 3 3v11M3 11h6M12 17v-7h3a2 2 0 0 1 0 4h-3M2 17.5h16', 43: 'M2 10c2-9 4-9 6 0s4 9 6 0 3-6 4-6', 44: 'M3 4h6v12H3zM11 4h6v12h-6zM3 8h6M11 12h6',
        // A frame around letters, and a note.
        45: 'M3 4h8v5H3zM5 6.5h4M9 16a2 2 0 1 1 0-.1zM9 16V11l7-2v5M16 14a2 2 0 1 1 0-.1z',
        // Song form, versions, recordings, own values, alignment, two likenesses and the settings of tests.
        34: 'M2 6h4v8H2zM7 4h6v12H7zM14 6h4v8h-4z', 35: 'M4 7h9v10H4zM7 7V3h9v10h-3', 36: 'M10 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM10 7.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z',
        37: 'M3 17V3M3 17h14M5 13l3-5 3 3 5-7', 38: 'M3 4h10M7 8h10M3 12h7M13 12h4M3 16h12', 39: 'M7.5 5a5 5 0 1 1 0 10 5 5 0 0 1 0-10zM12.5 5a5 5 0 1 1 0 10 5 5 0 0 1 0-10z',
        40: 'M3 5h8M15 5h2M3 10h2M9 10h8M3 15h8M15 15h2M13 3.5v3M7 8.5v3M13 13.5v3'
    };
const icon = d => '<svg class="ico" viewBox="0 0 20 20" aria-hidden="true"><path d="' + d + '"></path></svg>';
const withIcon = (b, d) => d && (b.innerHTML = icon(d) + '<span>' + b.textContent + '</span>');
for (const b of document.querySelectorAll('[data-view-button]')) withIcon(b, ICONS[b.dataset.viewButton]);

tabButtons.forEach((b, i) => withIcon(b, SECTION_ICONS[i]));
// What the middle shows: each choice above it has an icon too.
const STAGE_ICONS = {
    showMoving: 'M2 6h16M2 9h16M2 12h16M2 15h16M6 13.5a1.5 1.5 0 1 1 0 .01M11 10.5a1.5 1.5 0 1 1 0 .01',
    showSheet: 'M4 2h9l3 3v13H4zM7 7h6M7 10h6M7 13h6M10 15.5a1 1 0 1 1 0 .01',
    showWaves: 'M2 10h2l2-6 3 12 3-9 2 5 2-2h2',
    showPianoView: 'M2 4h16v12H2zM6 4v12M10 4v12M14 4v12M5 4v6M8 4v6M13 4v6',
    showRows: 'M3 5h3M8 5h4M14 5h3M3 10h5M10 10h2M14 10h3M3 15h2M7 15h5M14 15h3',
    showStructure: 'M6 2c8 3-4 6 4 8s-4 5 4 8M14 2c-8 3 4 6-4 8s4 5-4 8',
    showLogo: 'M3 17V6l3-3 3 3v11M3 11h6M12 17v-7h3a2 2 0 0 1 0 4h-3M12 17h3M2 17.5h16',
    showMaps: SECTION_ICONS[22],
    showPlots: SECTION_ICONS[31],
    showRoll: 'M2 3v14h16M4 6h5v2H4zM8 10h6v2H8zM13 5h4v2h-4z',
    showNetwork: 'M6 5a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM6 15a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM18 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM5.9 5.7l7.3 3.3M5.9 14.3l7.3-3.3',
    showResults: 'M4 2h12v16H4zM7 6h6M7 10h6M7 14h3M12.5 14l1 1 2-2.5'
};
for (const [id, d] of Object.entries(STAGE_ICONS)) if ($(id)) withIcon($(id), d);

// With the panel closed: the way back, then the sections of the tab in front, as icons.
const railList = $('railList');
function fillRail() {
    railList.replaceChildren(...(exporting ? [EXPORT] : VIEW_GROUPS[view]).flatMap((k, n) => [
        ...(n ? [Object.assign(document.createElement('hr'), { className: 'railLine' })] : []),
        ...MENU[k][2].filter(i => SECTION_ICONS[i] && !partOf(i).classList.contains('none')).map(i => {
            const b = document.createElement('button');
            b.className = 'railIcon';
            b.dataset.group = MENU[k][1];
            b.dataset.section = i;
            b.innerHTML = icon(SECTION_ICONS[i]);
            b.setAttribute('aria-label', pages[i]);
            b.title = pages[i];
            b.onclick = () => {
                roomForPanel();
                tab(i, true);
                if (fromKeyboard()) focusByKey(tabButtons[i])
            };
            return b
        })
    ]))
}
const foldBeforeRail = foldPanel;
foldPanel = function(on) {
    foldBeforeRail(on);
    if (on) fillRail()
};
const viewBeforeRail = setView;
setView = function(...args) {
    const out = viewBeforeRail(...args);
    if (folded) fillRail();
    return out
};
