'use strict';
// Long notes in the panel show their first sentence. The rest is in the tooltip of the ⓘ after it, and a press shows it in place.
(() => {
    const LONG = 110;
    function shorten(p) {
        if (!p.dataset || p.dataset.brief || !p.childNodes || p.closest('#duoOut') || p.querySelector('input, select, button, textarea')) return;
        p.dataset.brief = '1';
        if (p.textContent.trim().length <= LONG) return;
        // Find the end of the first sentence that is not too short.
        let seen = 0, cut = null;
        for (const node of Array.from(p.childNodes ?? [])) {
            const text = node.textContent ?? '';
            if (node.nodeType === 3) {
                // Not a mark that stands on its own, as in the custom pattern, nor "et al."
                const re = /(?<!\s|\bal)[.?](?=\s)/g;
                let m;
                while ((m = re.exec(text))) if (seen + m.index >= 30) { cut = [node, m.index + 1]; break }
            }
            if (cut) break;
            seen += text.length
        }
        if (!cut) return;
        const [node, at] = cut,
            restText = node.textContent.slice(at),
            more = document.createElement('span'),
            open = document.createElement('button');
        if ((p.textContent.length - seen - at) < 40) return;
        node.textContent = node.textContent.slice(0, at);
        more.className = 'more';
        more.hidden = true;
        more.append(document.createTextNode(restText));
        for (let next = node.nextSibling; next;) {
            const after = next.nextSibling;
            more.append(next);
            next = after
        }
        open.className = 'moreTip';
        open.type = 'button';
        open.textContent = 'ⓘ';
        open.setAttribute('aria-label', 'More about this');
        open.setAttribute('aria-expanded', 'false');
        open.title = more.textContent.trim();
        open.onclick = () => {
            more.hidden = !more.hidden;
            open.setAttribute('aria-expanded', String(!more.hidden))
        };
        node.after(open, more)
    }
    const all = () => $('panes').querySelectorAll('p').forEach(shorten);
    all();
    if (globalThis.MutationObserver) {
        let waiting = 0;
        new MutationObserver(() => {
            clearTimeout(waiting);
            waiting = setTimeout(all, 50)
        }).observe($('panes'), { childList: true, subtree: true })
    }
})();
