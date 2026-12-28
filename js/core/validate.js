'use strict';
(() => {
    const SS = globalThis.SS ||= {};
    // Note maps from project files and links end up in markup, so only letters and MIDI notes pass.
    SS.safeMap = map => {
        if (!map || typeof map !== 'object' || Array.isArray(map)) return null;
        const entries = Object.entries(map);
        const ok = entries.every(([k, n]) => /^[A-Z]$/.test(k) && Number.isInteger(n) && n >= -1 && n <= 119);
        return ok ? Object.fromEntries(entries) : null
    };
    // How long a letter lasts, in times the usual length. What is not a length is left out.
    SS.safeLengths = x => !x || typeof x !== 'object' || Array.isArray(x) ? {} : Object.fromEntries(Object.entries(x).filter(([k, n]) => /^[A-Z]$/.test(k) && typeof n === 'number' && n >= .25 && n <= 4 && n !== 1))
})();
