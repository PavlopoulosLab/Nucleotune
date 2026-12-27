'use strict';
// Color themes. Light unless the visitor picks another; the pick stays in this browser.
// Each theme is light or dark in tone, which picks the logo and the canvas colors that go with it.
(() => {
    const KEY = 'ss-theme',
        root = document.documentElement,
        THEMES = { light: ['Light', 'light'], dark: ['Dark', 'dark'], contrast: ['High contrast', 'light'], colorblind: ['Colorblind safe', 'light'], 'colorblind-dark': ['Colorblind safe, dark', 'dark'] },
        BARS = { light: '#f4f8fc', dark: '#081222', contrast: '#ffffff', colorblind: '#f5f7fa', 'colorblind-dark': '#0b1220' };
    let choice = null;
    try {
        choice = localStorage.getItem(KEY)
    } catch {}

    function apply(theme) {
        if (!THEMES[theme]) theme = 'light';
        root.dataset.theme = theme;
        root.dataset.tone = THEMES[theme][1];
        // phones color their own bar to match the page
        document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BARS[theme]);
        for (const pick of document.querySelectorAll?.('[data-theme-pick]') ?? []) pick.value = theme;
        document.dispatchEvent(new CustomEvent('themechange'))
    }
    function keep(theme) {
        choice = theme;
        try {
            localStorage.setItem(KEY, choice)
        } catch {}
        apply(choice)
    }
    apply(choice ?? 'light');
    // A menu of themes where a page has one.
    const fill = () => {
        for (const pick of document.querySelectorAll?.('[data-theme-pick]') ?? []) {
            if (!pick.options.length) for (const [id, [name]] of Object.entries(THEMES)) pick.append(new Option(name, id));
            pick.value = root.dataset.theme;
            pick.onchange = () => keep(pick.value)
        }
    };
    // Another tab, or a page visited since, may have changed the pick.
    const again = () => {
        try {
            choice = localStorage.getItem(KEY)
        } catch {}
        if ((choice ?? 'light') !== root.dataset.theme) apply(choice ?? 'light')
    };
    globalThis.addEventListener?.('pageshow', e => e.persisted && again());
    globalThis.addEventListener?.('storage', e => e.key === KEY && again());
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fill);
    else fill()
})();
