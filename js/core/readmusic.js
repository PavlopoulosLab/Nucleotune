'use strict';
// Reads music that was written elsewhere: Standard MIDI files, and MusicXML as text or packed (.mxl).
// Both give { title, tempo, tracks: [{ name, program, drums, notes: [{ at, length, p, v }] }] }, with times in quarter
// notes. Nothing here touches the page.
(() => {
    const SS = globalThis.SS ||= {},
        MOST = 200000, // notes in one file
        tidy = s => String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 80),
        bad = why => Error('This music file cannot be read: ' + why);

    SS.readMidi = bytes => {
        const b = new Uint8Array(bytes),
            word = (at, n) => {
                if (at + n > b.length) throw bad('it ends too early.');
                let x = 0;
                for (let i = 0; i < n; i++) x = x * 256 + b[at + i];
                return x
            },
            text = (at, n) => new TextDecoder().decode(b.subarray(at, at + n));
        if (text(0, 4) !== 'MThd') throw bad('it is not a MIDI file.');
        const count = word(10, 2),
            division = word(12, 2);
        if (division & 0x8000 || !division) throw bad('its times are in film frames, not in beats.');
        let at = 8 + word(4, 4),
            tempo = null,
            total = 0,
            title = '';
        const parts = new Map();
        for (let k = 0; k < count && at + 8 <= b.length; k++) {
            const size = word(at + 4, 4),
                end = Math.min(b.length, at + 8 + size),
                known = text(at, 4) === 'MTrk';
            let i = at + 8,
                time = 0,
                running = 0,
                name = '';
            at = end;
            if (!known) continue;
            const open = new Map(),
                programs = Array(16).fill(0),
                number = () => {
                    let x = 0;
                    for (let n = 0; n < 4; n++) {
                        if (i >= end) throw bad('it ends too early.');
                        const y = b[i++];
                        x = x * 128 + (y & 127);
                        if (y < 128) return x
                    }
                    throw bad('a time in it is damaged.')
                },
                close = (key, now) => {
                    const waiting = open.get(key),
                        n = waiting?.shift();
                    if (n) n.length = Math.max(1 / 48, now - n.at)
                };
            while (i < end) {
                time += number() / division;
                if (b[i] >= 128) running = b[i++];
                if (running === 0xff) {
                    const kind = b[i++],
                        n = number();
                    if (kind === 3 && !name) name = tidy(text(i, n));
                    if (kind === 0x51 && tempo === null) tempo = Math.round(6e7 / word(i, 3));
                    i += n;
                    running = 0;
                    if (kind === 0x2f) break;
                    continue
                }
                if (running === 0xf0 || running === 0xf7) {
                    i += number();
                    running = 0;
                    continue
                }
                if (running < 128) throw bad('an event in it is damaged.');
                const what = running >> 4,
                    channel = running & 15,
                    first = b[i++],
                    second = what === 12 || what === 13 ? 0 : b[i++];
                if (first > 127 || second > 127) throw bad('an event in it is damaged.');
                if (what === 12) programs[channel] = first;
                if (what !== 8 && what !== 9) continue;
                const key = channel * 128 + first;
                if (what === 8 || !second) {
                    close(key, time);
                    continue
                }
                if (++total > MOST) throw bad('it has more than 200,000 notes.');
                const id = k + ' ' + channel;
                if (!parts.has(id)) parts.set(id, { name: '', track: k, channel, program: programs[channel], drums: channel === 9, notes: [] });
                const note = { at: time, length: null, p: first, v: second / 127 };
                parts.get(id).notes.push(note);
                if (!open.has(key)) open.set(key, []);
                open.get(key).push(note)
            }
            for (const list of open.values()) for (const n of list) n.length = Math.max(1 / 48, time - n.at);
            if (k === 0 && name) title = name;
            for (const p of parts.values()) if (p.track === k) p.name = name
        }
        const tracks = [...parts.values()];
        return finish(title, tempo, tracks.map(p => ({ ...p, name: (p.name || 'Track ' + (p.track + 1)) + (tracks.filter(q => q.track === p.track).length > 1 ? ', channel ' + (p.channel + 1) : '') })))
    };
    function finish(title, tempo, tracks) {
        // A score may ask for a note that no keyboard has.
        tracks = tracks.map(t => ({ ...t, notes: t.notes.filter(n => n.p >= 0 && n.p <= 127) })).filter(t => t.notes.length).map(({ name, program, drums, notes }) => ({ name, program: program ?? 0, drums: !!drums, notes: notes.sort((a, b) => a.at - b.at || a.p - b.p) }));
        if (!tracks.length) throw bad('it has no notes.');
        return { title: tidy(title), tempo: tempo || 120, tracks }
    }

    // As much of XML as scores use: elements, attributes and text. Entities that name a file are never followed.
    const PLAIN = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" },
        plain = s => s.replace(/&(#x?[\da-f]+|\w+);/gi, (all, x) => {
            if (x[0] !== '#') return PLAIN[x] ?? '';
            const n = x[1] === 'x' || x[1] === 'X' ? parseInt(x.slice(2), 16) : +x.slice(1);
            return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''
        });
    function parse(text) {
        const root = { name: '', of: {}, kids: [], text: '' },
            stack = [root],
            piece = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<!DOCTYPE[^>\[]*(?:\[[\s\S]*?\])?[^>]*>|<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
        for (const [, data, closing, name, attributes, single, words] of text.matchAll(piece)) {
            const top = stack.at(-1);
            if (words !== undefined) top.text += plain(words);
            else if (data !== undefined) top.text += data;
            else if (!name) continue;
            else if (closing) {
                if (top.name !== name) throw bad('its parts are not closed in order.');
                stack.pop()
            } else {
                const e = { name, of: Object.fromEntries(Array.from(attributes.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g), m => [m[1], plain(m[2] ?? m[3])])), kids: [], text: '' };
                top.kids.push(e);
                if (!single) stack.push(e);
                if (stack.length > 60) throw bad('its parts are too deep.')
            }
        }
        if (stack.length > 1) throw bad('it ends too early.');
        return root
    }
    const kid = (e, name) => e?.kids.find(k => k.name === name),
        kidsOf = (e, name) => e?.kids.filter(k => k.name === name) ?? [],
        said = (e, ...path) => path.reduce((x, name) => kid(x, name), e)?.text.trim(),
        STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

    SS.readMusicXml = text => {
        const root = parse(text);
        if (kid(root, 'score-timewise')) throw bad('its measures come before its parts. Save it as score-partwise.');
        const score = kid(root, 'score-partwise');
        if (!score) throw bad('it is not a MusicXML score.');
        const about = Object.fromEntries(kidsOf(kid(score, 'part-list'), 'score-part').map(p => [p.of.id, p]));
        let tempo = null,
            total = 0;
        const tracks = kidsOf(score, 'part').map((part, k) => {
            const info = about[part.of.id],
                midi = kid(info, 'midi-instrument'),
                notes = [],
                tied = new Map();
            let from = 0,
                per = 1,
                move = 0;
            for (const measure of kidsOf(part, 'measure')) {
                let now = from,
                    last = from,
                    end = from;
                for (const e of measure.kids) {
                    if (e.name === 'attributes') {
                        per = +(said(e, 'divisions') || per) || 1;
                        const shift = kid(e, 'transpose');
                        if (shift) move = (+said(shift, 'chromatic') || 0) + 12 * (+said(shift, 'octave-change') || 0)
                    }
                    const speed = e.name === 'sound' ? e : kid(e, 'sound');
                    if (speed?.of.tempo && tempo === null) tempo = +speed.of.tempo || null;
                    if (e.name === 'backup' || e.name === 'forward') now += (e.name === 'backup' ? -1 : 1) * (+said(e, 'duration') || 0) / per;
                    if (e.name !== 'note' || kid(e, 'grace')) {
                        end = Math.max(end, now);
                        continue
                    }
                    const length = (+said(e, 'duration') || 0) / per,
                        at = kid(e, 'chord') ? last : now,
                        pitch = kid(e, 'pitch');
                    if (!kid(e, 'chord')) {
                        last = now;
                        now += length
                    }
                    end = Math.max(end, now);
                    // A cue shows what another instrument plays.
                    if (!pitch || !length || kid(e, 'cue')) continue;
                    const p = STEP[said(pitch, 'step')] + (Math.round(+said(pitch, 'alter')) || 0) + 12 * (+said(pitch, 'octave') + 1) + move,
                        ties = kidsOf(e, 'tie').map(t => t.of.type);
                    if (!(p >= 0 && p < 128)) continue;
                    const before = tied.get(p);
                    if (ties.includes('stop') && before && Math.abs(before.at + before.length - at) < 1e-6) {
                        before.length += length;
                        if (!ties.includes('start')) tied.delete(p)
                    } else {
                        if (++total > MOST) throw bad('it has more than 200,000 notes.');
                        notes.push({ at, length, p, v: .8 });
                        // Another voice may play the same pitch while a tie goes on.
                        if (ties.includes('start')) tied.set(p, notes.at(-1))
                    }
                }
                from = end
            }
            return { name: tidy(said(info, 'part-name')) || 'Part ' + (k + 1), program: (+said(midi, 'midi-program') || 1) - 1, drums: said(midi, 'midi-channel') === '10', notes }
        });
        return finish(said(score, 'work', 'work-title') || said(score, 'movement-title') || '', tempo && Math.round(tempo), tracks)
    };

    // A packed score is a ZIP archive with the score in it. Its table of contents says where, and how large it is.
    async function unpackScore(b) {
        const v = new DataView(b.buffer, b.byteOffset, b.length);
        let end = b.length - 22;
        while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
        if (end < 0) throw bad('it is a damaged archive.');
        let at = v.getUint32(end + 16, true);
        for (let k = v.getUint16(end + 10, true); k > 0 && at + 46 <= b.length; k--) {
            const how = v.getUint16(at + 10, true),
                size = v.getUint32(at + 20, true),
                name = new TextDecoder().decode(b.subarray(at + 46, at + 46 + v.getUint16(at + 28, true))),
                head = v.getUint32(at + 42, true);
            at += 46 + v.getUint16(at + 28, true) + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
            if (/^META-INF|\/$/.test(name) || !/\.(musicxml|xml)$/i.test(name)) continue;
            const from = head + 30 + v.getUint16(head + 26, true) + v.getUint16(head + 28, true),
                data = b.subarray(from, from + size);
            if (how === 0) return new TextDecoder().decode(data);
            if (how !== 8) break;
            const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(),
                decoder = new TextDecoder();
            for (let text = '', total = 0;;) {
                const { done, value } = await reader.read();
                if (done) return text + decoder.decode();
                if ((total += value.length) > 5e7) throw bad('it is too large.');
                text += decoder.decode(value, { stream: true })
            }
        }
        throw bad('there is no score in the archive.')
    }
    SS.MUSIC_FILE = /\.(midi?|kar|musicxml|mxl|xml)$/i;
    SS.readMusic = async bytes => {
        const b = new Uint8Array(bytes),
            start = String.fromCharCode(...b.subarray(0, 4));
        if (start === 'MThd') return SS.readMidi(b);
        if (start.startsWith('PK')) return SS.readMusicXml(await unpackScore(b));
        const wide = b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : 'utf-8';
        return SS.readMusicXml(new TextDecoder(wide).decode(b))
    }
})();
