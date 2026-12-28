'use strict';
// Plots of the page as figures: what is drawn on a canvas or stands in the page as SVG, as the items of js/core/figures.js.
globalThis.SS ??= {};
(() => {
    const hex = v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0'),
        WIDTH = 180 / 25.4 * 96,
        EDGE = 12;
    // Any color of the page as { color: '#rrggbb', alpha }, or null for none.
    SS.plainColor = css => {
        const s = String(css ?? '').trim().toLowerCase();
        if (!s || s === 'none' || s === 'transparent') return null;
        if (s === 'white') return { color: '#ffffff', alpha: 1 };
        if (s === 'black') return { color: '#000000', alpha: 1 };
        if (s[0] === '#') {
            const x = s.length < 6 ? [...s.slice(1)].map(c => c + c).join('') : s.slice(1);
            return { color: '#' + x.slice(0, 6), alpha: x.length > 6 ? parseInt(x.slice(6, 8), 16) / 255 : 1 }
        }
        const [a, b, c, d] = (s.match(/-?[\d.]+(e-?\d+)?%?/g) ?? []).map(x => x.endsWith('%') ? parseFloat(x) / 100 : +x),
            alpha = d ?? 1;
        if (s.startsWith('rgb')) return { color: '#' + hex(a) + hex(b) + hex(c), alpha };
        // Colors that were mixed in the style sheet come as shares.
        if (s.startsWith('color(srgb')) return { color: '#' + hex(a * 255) + hex(b * 255) + hex(c * 255), alpha };
        if (s.startsWith('hsl')) {
            const part = n => {
                const k = (n + (a % 360 + 360) / 30) % 12;
                return hex(255 * (c - b * Math.min(c, 1 - c) * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
            };
            return { color: '#' + part(0) + part(8) + part(4), alpha }
        }
        return { color: '#000000', alpha: 1 }
    };
    // Figures have no transparency, so a pale color is mixed with the paper.
    const inked = (css, alpha, paper) => {
        const c = SS.plainColor(css);
        return c && c.alpha * alpha > 0 ? c.alpha * alpha >= 1 ? c.color : SS.mix(c.color, c.alpha * alpha, paper) : null
    };

    // Stands in for the drawing context of a canvas, and keeps what is drawn.
    SS.plotRecorder = paper => {
        const items = [];
        let paths = [],
            kept = [];
        const g = {
            fillStyle: '#000000', strokeStyle: '#000000', lineWidth: 1, globalAlpha: 1, font: '13px Arial', textAlign: 'start',
            fillRect(x, y, w, h) {
                const fill = inked(this.fillStyle, this.globalAlpha, paper);
                if (fill && w && h) items.push({ x: Math.min(x, x + w), y: Math.min(y, y + h), w: Math.abs(w), h: Math.abs(h), fill })
            },
            strokeRect(x, y, w, h) {
                const stroke = inked(this.strokeStyle, this.globalAlpha, paper);
                if (stroke) items.push({ points: [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]], stroke, width: this.lineWidth })
            },
            fillText(s, x, y) {
                const fill = inked(this.fillStyle, this.globalAlpha, paper);
                if (fill) items.push({ text: String(s), x, y, size: parseFloat(/([\d.]+)px/.exec(this.font)?.[1] ?? 13), fill, bold: /bold|[6-9]00/.test(this.font), anchor: { center: 'middle', right: 'end', end: 'end' }[this.textAlign] ?? 'start' })
            },
            measureText(s) {
                return { width: SS.textWidth(String(s), parseFloat(/([\d.]+)px/.exec(this.font)?.[1] ?? 13)) }
            },
            beginPath: () => paths = [],
            moveTo: (x, y) => paths.push([[x, y]]),
            lineTo: (x, y) => paths.length ? paths.at(-1).push([x, y]) : paths.push([[x, y]]),
            closePath: () => paths.at(-1)?.push(paths.at(-1)[0]),
            rect: (x, y, w, h) => paths.push([[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]),
            arc: (x, y, r, from, to) => paths.push(Array.from({ length: 25 }, (_, k) => [x + r * Math.cos(from + (to - from) * k / 24), y + r * Math.sin(from + (to - from) * k / 24)])),
            fill() {
                const fill = inked(this.fillStyle, this.globalAlpha, paper);
                if (fill) for (const shape of paths) if (shape.length > 2) items.push({ shape, fill })
            },
            stroke() {
                const stroke = inked(this.strokeStyle, this.globalAlpha, paper);
                if (stroke) for (const points of paths) if (points.length > 1) items.push({ points, stroke, width: this.lineWidth })
            },
            save() {
                kept.push([this.fillStyle, this.strokeStyle, this.lineWidth, this.globalAlpha, this.font, this.textAlign])
            },
            restore() {
                if (kept.length) [this.fillStyle, this.strokeStyle, this.lineWidth, this.globalAlpha, this.font, this.textAlign] = kept.pop()
            }
        };
        for (const f of ['clip', 'setLineDash', 'clearRect', 'scale']) g[f] = () => {};
        return { g, items }
    };

    // The straight lines of a path, as lists of points.
    SS.pathPoints = d => {
        const out = [];
        let x = 0, y = 0, now = null;
        for (const [, letter, rest] of d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
            const v = (rest.match(/-?\d*\.?\d+(?:e-?\d+)?/g) ?? []).map(Number),
                near = letter === letter.toLowerCase(),
                name = letter.toUpperCase();
            if (name === 'Z') {
                if (now) [x, y] = now[0], now.push([x, y]);
                continue
            }
            const wide = name === 'H' || name === 'V' ? 1 : 2;
            for (let k = 0; k + wide <= v.length; k += wide) {
                if (name === 'H') x = near ? x + v[k] : v[k];
                else if (name === 'V') y = near ? y + v[k] : v[k];
                else [x, y] = near ? [x + v[k], y + v[k + 1]] : [v[k], v[k + 1]];
                if (name === 'M' && !k) out.push(now = [[x, y]]);
                else now?.push([x, y])
            }
        }
        return out
    };
    // The parts of an SVG in the page. `styleOf` gives the style an element has there.
    SS.svgItems = (svg, styleOf, paper) => {
        const items = [],
            get = (e, name) => +(e.getAttribute(name) ?? 0),
            walk = (e, dx, dy) => {
                const name = e.tagName.toLowerCase(),
                    move = /translate\(\s*(-?[\d.]+)[ ,]*(-?[\d.]+)?/.exec(e.getAttribute('transform') ?? '');
                if (move) [dx, dy] = [dx + +move[1], dy + +(move[2] ?? 0)];
                if (['title', 'desc', 'defs'].includes(name)) return;
                if (name === 'svg' || name === 'g') return Array.from(e.children).forEach(c => walk(c, dx, dy));
                const s = styleOf(e);
                if (s.display === 'none' || s.visibility === 'hidden') return;
                const all = +(s.opacity || 1),
                    fill = inked(s.fill, all * +(s.fillOpacity || 1), paper),
                    stroke = inked(s.stroke, all * +(s.strokeOpacity || 1), paper),
                    width = parseFloat(s.strokeWidth) || 1,
                    lines = name === 'path' ? SS.pathPoints(e.getAttribute('d') ?? '') : name === 'line' ? [[[get(e, 'x1'), get(e, 'y1')], [get(e, 'x2'), get(e, 'y2')]]] :
                        name === 'circle' ? [Array.from({ length: 21 }, (_, k) => [get(e, 'cx') + get(e, 'r') * Math.cos(k * Math.PI / 10), get(e, 'cy') + get(e, 'r') * Math.sin(k * Math.PI / 10)])] :
                        name.startsWith('poly') ? [(e.getAttribute('points') ?? '').trim().split(/\s+/).map(p => p.split(',').map(Number))] : [];
                if (name === 'rect') {
                    if (fill) items.push({ x: get(e, 'x') + dx, y: get(e, 'y') + dy, w: get(e, 'width'), h: get(e, 'height'), fill });
                    return
                }
                if (name === 'text') {
                    if (fill && e.textContent.trim()) items.push({ text: e.textContent.trim(), x: get(e, 'x') + dx, y: get(e, 'y') + dy, size: parseFloat(s.fontSize) || 13, fill, bold: +s.fontWeight >= 600, anchor: s.textAnchor || 'start', turn: /rotate\(\s*-90/.test(e.getAttribute('transform') ?? '') });
                    return
                }
                for (const l of lines) {
                    const points = l.map(([x, y]) => [x + dx, y + dy]);
                    if (fill && points.length > 2) items.push({ shape: points, fill });
                    if (stroke && points.length > 1) items.push({ points, stroke, width })
                }
            };
        walk(svg, 0, 0);
        return items
    };

    // Items drawn in a space of `width` by `height` as a figure of a full page column, under a title and over a note.
    SS.plotFigure = ({ title, note = '', items, width, height, most = 900 }) => {
        const room = WIDTH - 2 * EDGE,
            z = Math.min(room / width, most / height),
            left = EDGE + (room - z * width) / 2,
            top = 34,
            at = ([x, y]) => [left + x * z, top + y * z],
            moved = items.map(i => i.points ? { ...i, points: i.points.map(at), width: i.width * z } : i.shape ? { ...i, shape: i.shape.map(at) } : i.w !== undefined ? { ...i, x: left + i.x * z, y: top + i.y * z, w: i.w * z, h: i.h * z } : { ...i, x: left + i.x * z, y: top + i.y * z, size: i.size * z }),
            lines = [];
        for (const word of note.split(/\s+/).filter(Boolean)) {
            const longer = lines.length ? lines.at(-1) + ' ' + word : word;
            if (lines.length && SS.textWidth(longer, 11) <= room) lines[lines.length - 1] = longer;
            else lines.push(word)
        }
        const under = top + height * z + 20;
        return {
            title, width: WIDTH, height: under + lines.length * 15,
            items: [{ text: title, x: EDGE, y: 21, size: 15, bold: true, fill: '#04224a' }, ...moved, ...lines.map((text, k) => ({ text, x: EDGE, y: under + k * 15, size: 11, fill: '#4a5d7c' }))]
        }
    }

    // A table on as many A4 pages as it takes, with its header on each.
    SS.tablePages = ({ title, header, rows, note = '' }) => {
        const H = 297 / 25.4 * 96,
            side = 48,
            tall = 19,
            wish = header.map((x, k) => Math.min(260, 14 + Math.max(SS.textWidth(x, 10.5) * 1.08, ...rows.map(r => SS.textWidth(r[k] ?? '', 10.5))))),
            // Down to 7 points the letters shrink. A table that is wider still gets a wider page, so that no number is cut.
            need = wish.reduce((a, b) => a + b, 0),
            z = Math.max(2 / 3, Math.min(1, (210 / 25.4 * 96 - 2 * side) / need)),
            W = Math.max(210 / 25.4 * 96, need * z + 2 * side),
            size = 10.5 * z,
            wide = wish.map(w => w * z),
            left = wide.map((_, k) => side + wide.slice(0, k).reduce((a, b) => a + b, 0)),
            top = 78 + (note ? 16 : 0),
            fits = Math.floor((H - top - tall - 60) / tall),
            many = Math.max(1, Math.ceil(rows.length / fits));
        return Array.from({ length: many }, (_, n) => {
            const items = [{ text: SS.shorten(title, 15, W - 2 * side), x: side, y: 56, size: 15, bold: true, fill: '#04224a' }],
                write = (cells, y, more) => cells.forEach((x, k) => x && items.push({ text: SS.shorten(x, size, wide[k] - 6), x: left[k], y, size, fill: '#04224a', ...more })),
                rule = (y, width) => items.push({ points: [[side, y], [side + wide.reduce((a, b) => a + b, 0), y]], stroke: '#9aa8bd', width });
            if (note) items.push({ text: SS.shorten(note, 10.5, W - 2 * side), x: side, y: 74, size: 10.5, fill: '#4a5d7c' });
            write(header, top + 6, { bold: true });
            rule(top + 12, 1);
            rows.slice(n * fits, (n + 1) * fits).forEach((r, k) => {
                write(r, top + 6 + (k + 1) * tall);
                rule(top + 12 + (k + 1) * tall, .4)
            });
            if (many > 1) items.push({ text: 'Page ' + (n + 1) + ' of ' + many, x: W - side, y: H - 34, size: 9, fill: '#4a5d7c', anchor: 'end' });
            return { title, width: W, height: H, items }
        })
    }
})();
