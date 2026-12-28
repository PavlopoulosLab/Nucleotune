'use strict';
// The API of Nucleotune for other web pages. Load this file, then:
//     const tune = await Nucleotune.open({ in: '#player' });
//     await tune.load('>a\nMKV\n>b\nMKI');
//     tune.watch('column', n => console.log(n));
// Everything stays in the browser. The Studio opened here starts with a small made-up example, and nothing of the
// visitor's own work is in it.
// The Studio loads this file too, so that its own `Nucleotune` works the same way. API.md describes every call.
(() => {
    const CALLS = ['about', 'load', 'sequences', 'columns', 'examples', 'example', 'settings', 'set', 'workspace', 'range', 'seek', 'reference', 'mapping', 'mixer', 'play', 'pause', 'stop', 'undo', 'redo',
            'notes', 'agreement', 'session', 'open', 'link', 'midi', 'wav', 'musicxml'],
        // Where the Studio is, next to this file. A module does not know its own place, so there `url` has to be given.
        HOME = globalThis.document?.currentScript?.src ? new URL('../studio.html', document.currentScript.src).href : null,
        WAIT_MS = 30000;

    const alike = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
    function frozen(x) {
        if (x && typeof x === 'object' && !Object.isFrozen(x)) {
            Object.freeze(x);
            Object.values(x).forEach(frozen)
        }
        return x
    }
    // What a watcher asks for: a function of the state, a path such as 'settings.tempo', or a list of paths.
    function reader(what) {
        if (typeof what === 'function') return what;
        if (Array.isArray(what)) {
            const all = what.map(reader);
            return state => all.map(f => f(state))
        }
        if (typeof what !== 'string' || !what) throw Error('Say what to watch: a path such as "settings.tempo", a list of paths, or a function of the state.');
        const path = what.split('.');
        return state => path.reduce((x, key) => x !== null && typeof x === 'object' && Object.hasOwn(x, key) ? x[key] : undefined, state)
    }

    // The state, and those who follow it. Parts that did not change stay the very same objects.
    function createStore(state = {}) {
        const listeners = new Set();
        frozen(state);
        return {
            get state() { return state },
            get followed() { return listeners.size > 0 },
            update(next) {
                const news = Object.keys(next).filter(key => !alike(state[key], next[key]));
                if (!news.length) return;
                state = frozen({ ...state, ...Object.fromEntries(news.map(key => [key, next[key]])) });
                // One that fails must not keep the others from hearing it.
                for (const f of [...listeners]) if (listeners.has(f)) try {
                    f(state, news)
                } catch (e) {
                    console.error(e)
                }
            },
            subscribe(f) {
                if (typeof f !== 'function') throw Error('Give a function to call.');
                // Each subscription is its own, also when the same function comes twice.
                const own = (...a) => f(...a);
                listeners.add(own);
                return () => void listeners.delete(own)
            }
        }
    }

    // The object a page works with. `call(name, args)` does the work, here or in the other window.
    function createApi(store, call, calls = CALLS) {
        const api = Object.fromEntries(calls.map(name => [name, (...args) => call(name, args)])),
            // What a watched value is set with. The rest of the state follows from these.
            setters = {
                column: n => api.seek(n),
                range: r => api.range(r?.from, r?.to),
                workspace: name => api.workspace(name),
                mapping: notes => api.mapping(notes),
                playing: on => on ? api.play() : api.pause()
            };
        Object.defineProperty(api, 'state', { get: () => store.state, enumerable: true });
        // Calls `f(state, changed)` after every change, with the names of the parts that changed.
        api.subscribe = f => store.subscribe(f);
        // Calls `f(value, before)` now and whenever that value is another. Returns a function that ends it.
        api.watch = (what, f) => {
            const get = reader(what);
            if (typeof f !== 'function') throw Error('Give a function to call.');
            let last = get(api.state);
            const end = store.subscribe(state => {
                const now = get(state),
                    before = last;
                if (alike(now, before)) return;
                last = now;
                f(now, before)
            });
            f(last, undefined);
            return end
        };
        // One value as an object of its own: read `value`, follow it with `subscribe`, change it with `set`.
        api.observe = what => {
            const get = reader(what);
            return {
                get value() { return get(api.state) },
                subscribe: f => api.watch(what, f),
                set: async value => {
                    const setting = /^settings\.(\w+)$/.exec(what)?.[1];
                    if (setting) return api.set({ [setting]: value });
                    if (typeof what === 'string' && Object.hasOwn(setters, what)) return setters[what](value);
                    throw Error((typeof what === 'string' ? '"' + what + '"' : 'This') + ' cannot be set. These can: settings.<name>, ' + Object.keys(setters).join(', ') + '.')
                }
            }
        };
        return api
    }

    // Waits for the Studio in `win`, a window or the contentWindow of a frame, to say that it is ready, and connects to it.
    function connect(win, origin, { wait = WAIT_MS } = {}) {
        const store = createStore(),
            waiting = new Map();
        let port = null,
            count = 0,
            closed = false;
        const end = why => {
                closed = true;
                port?.close();
                for (const { no } of waiting.values()) no(Error(why));
                waiting.clear()
            },
            api = createApi(store, (name, args) => new Promise((yes, no) => {
                if (closed || win.closed) return no(Error('The Studio is closed or disconnected.'));
                waiting.set(++count, { yes, no });
                try {
                    port.postMessage({ id: count, name, args })
                } catch (e) {
                    // Something that cannot be sent to another window, such as a function.
                    waiting.delete(count);
                    no(e)
                }
            }));
        Object.defineProperty(api, 'closed', { get: () => closed || !!win.closed, enumerable: true });
        api.close = () => end('The Studio was closed.');
        return new Promise((ready, failed) => {
            const stopWaiting = () => (removeEventListener('message', listen), clearTimeout(timer)),
                listen = e => {
                    if (e.source !== win || e.origin !== origin || e.data?.nucleotune !== 'ready') return;
                    stopWaiting();
                    const { port1, port2 } = new MessageChannel();
                    port = port1;
                    port.onmessage = ({ data }) => {
                        if (data.state) {
                            const first = !Object.keys(store.state).length;
                            store.update(data.state);
                            if (first) ready(api)
                        } else if (data.gone) end('The Studio was closed or disconnected.');
                        else {
                            const asked = waiting.get(data.id);
                            waiting.delete(data.id);
                            if (data.error !== undefined) asked?.no(Error(data.error));
                            // A call that changes something answers with the state, which came just before.
                            else asked?.yes(data.changed ? store.state : data.value)
                        }
                    };
                    win.postMessage({ nucleotune: 'hello' }, origin, [port2])
                },
                timer = setTimeout(() => {
                    stopWaiting();
                    failed(Error('The Studio did not answer. Check its address, ' + origin + '.'))
                }, wait);
            addEventListener('message', listen)
        })
    }

    // Opens a Studio in the element `in`, or in a window of its own, which browsers allow only from a click.
    async function open({ in: place, url = HOME, title = 'Nucleotune Studio', wait } = {}) {
        if (!url) throw Error('Give the address of the Studio as `url`.');
        const address = new URL(url, location.href);
        if (!/^https?:$/.test(address.protocol)) throw Error('The Studio has to come from a web server, by http or https.');
        address.searchParams.set('api', '1');
        if (place === undefined) {
            const win = window.open(address.href, '_blank');
            if (!win) throw Error('The browser kept the window from opening. Call open() from a click, or give an element as `in`.');
            const api = await connect(win, address.origin, { wait }),
                end = api.close;
            return Object.assign(api, { window: win, close: () => (end(), win.close()) })
        }
        const box = typeof place === 'string' ? document.querySelector(place) : place;
        if (!box?.append) throw Error('There is no element ' + place + ' to put the Studio in.');
        const frame = document.createElement('iframe');
        Object.assign(frame, { src: address.href, title, allow: 'autoplay' });
        Object.assign(frame.style, { width: '100%', height: '100%', border: '0' });
        box.append(frame);
        try {
            const api = await connect(frame.contentWindow, address.origin, { wait }),
                end = api.close;
            return Object.assign(api, { frame, close: () => (end(), frame.remove()) })
        } catch (e) {
            frame.remove();
            throw e
        }
    }

    globalThis.Nucleotune = { calls: CALLS, open, connect, createStore, createApi }
})();
