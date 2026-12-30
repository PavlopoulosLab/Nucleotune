// Opens the real studio.html, or another page, in a fresh context and returns a way to run code in it.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { Page, Option, Storage } from './dom.js';

const root = new URL('../../', import.meta.url);
export const read = path => readFileSync(new URL(path, root), 'utf8');

// `agreed` is for tests of something else than the questions before data are replaced or added to: each is answered with
// yes at once.
export function openStudio({ agreed = false, file = 'studio.html', confirm = () => true, url = '', sessionStorage = new Storage(), localStorage = new Storage(), navigation = 'navigate', has = {} } = {}) {
    const document = new Page(read(file)),
        [, search, hash] = /^(\?[^#]*)?(#.*)?$/.exec(url).map(x => x ?? ''),
        listeners = {},
        downloads = [];
    const page = {
        document, sessionStorage, localStorage, Option, console, URLSearchParams, TextEncoder, TextDecoder,
        btoa, atob, AbortSignal, structuredClone,
        location: { search, hash, origin: 'http://localhost', pathname: '/' + file },
        performance: { now: () => performance.now(), getEntriesByType: () => [{ type: navigation }] },
        navigator: {},
        history: { replaceState() {} },
        confirm,
        NodeFilter: { SHOW_TEXT: 4 },
        CustomEvent: class { constructor(type) { this.type = type } },
        Event: class { constructor(type, { bubbles = false } = {}) { this.type = type; this.bubbles = bubbles } },
        Image: class {},
        Blob: class { constructor(parts, options) { this.text = parts.join(''); this.type = options?.type } },
        URL: { createObjectURL: blob => (downloads.push(blob), 'blob:test'), revokeObjectURL() {} },
        getComputedStyle: () => ({ getPropertyValue: () => '#123456' }),
        matchMedia: () => ({ matches: false, addEventListener() {} }),
        // Those that listen in the capture phase come first, as in a browser.
        addEventListener: (type, f, how) => (listeners[type] ??= [])[how === true || how?.capture ? 'unshift' : 'push'](f),
        setTimeout: () => 0,
        clearTimeout() {},
        setInterval: () => 0,
        clearInterval() {},
        requestAnimationFrame: () => 0,
        cancelAnimationFrame() {},
        scrollTo() {},
        devicePixelRatio: 1,
        innerWidth: 1200,
        innerHeight: 800,
        scrollY: 0,
        // What a test adds to the page before its scripts run.
        ...has
    };
    page.window = page;
    vm.createContext(page);
    for (const script of document.querySelectorAll('script[src]')) {
        // Without the mark of its version.
        const path = script.attrs.src.split('?')[0];
        vm.runInContext(read(path), page, { filename: path })
    }
    if (agreed) vm.runInContext('replacing = (what, go) => go(); adding = (what, where, go) => go(); askChange = () => Promise.resolve(true)', page);
    return {
        // Results come back as plain JSON, so values from the page compare cleanly.
        run: code => {
            const value = vm.runInContext(code, page);
            return value === undefined ? undefined : JSON.parse(JSON.stringify(value))
        },
        // Starts something that takes time in the page, and waits for its end.
        wait: code => new Promise((ended, failed) => {
            page.workDone = ended;
            page.workFailed = failed;
            vm.runInContext('(' + code + ').then(workDone, workFailed), 1', page)
        }),
        // Puts something the browser would have into the page.
        give: (name, value) => page[name] = value,
        // Runs what an onclick or onchange attribute would.
        fire: (type, event = {}) => {
            for (const f of listeners[type] ?? []) {
                f(event);
                if (event.stopped) break
            }
        },
        $: id => document.getElementById(id),
        downloads,
        sessionStorage,
        localStorage
    }
}
