'use strict';
(() => {
    const SS = globalThis.SS ||= {};
    const PITCHED = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15];
    // MIDI bytes for one note event. `channels` remembers which instrument has which channel, the one used last at the end.
    // When all are taken, the instrument that was used longest ago gives up its channel, unless that is still `busy`.
    SS.midiMessages = (event, voices, channels, busy = () => true) => {
        const on = [];
        let channel = channels.get(event.sound);
        if (channel === undefined) {
            const taken = [...channels.values()];
            channel = event.sound === 'Drums' ? 9 : PITCHED.find(c => !taken.includes(c));
            if (channel === undefined) {
                const [old] = [...channels].find(([, c]) => c !== 9 && !busy(c)) ?? [];
                if (old === undefined) return null;
                channel = channels.get(old);
                channels.delete(old)
            }
            on.push([0xc0 + channel, voices[event.sound] ?? 0])
        }
        channels.delete(event.sound);
        channels.set(event.sound, channel);
        on.push([0x90 + channel, event.p, Math.max(1, Math.min(127, Math.round(event.v * 110)))]);
        return { on, off: [0x80 + channel, event.p, 0] }
    }
})();
