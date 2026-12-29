'use strict';
// What this build is: its release version, its build date, and the version of every algorithm whose results are
// shown, saved or heard. Help shows it, and reports and sessions carry it.
(() => {
    const SS = globalThis.SS ||= {};
    // Set by `npm run stamp`, which must run after every change of the app. `id` is worked out from the files.
    SS.BUILD = { version: '1.1.0', date: '2026-12-29', id: '8b88e8b7' };

    // The number of an algorithm rises by one when the same data and settings give another result than before, and
    // tests/algorithms.json holds the results that belong to it.
    const list = (group, all) => Object.fromEntries(Object.entries(all).map(([id, [name, version, about]]) => [id, { name, version, group, about }]));
    SS.ALGORITHMS = {
        ...list('Analysis', {
            align: ['Align sequences', 2, 'progressive alignment along a guide tree, then refined'],
            columns: ['Columns of the alignment', 2, 'consensus, conservation, entropy, low complexity, variants'],
            logo: ['Sequence logo', 2, 'information in bits, with the correction for few rows, and the probabilities of a matrix or profile'],
            patterns: ['Patterns in one sequence', 2, 'strongest rhythm, longest repeat and motif against shuffled versions'],
            borders: ['Borders in one sequence', 1, 'cuts where the two sides differ most, against shuffled versions'],
            spectrum: ['Sequence spectrum', 1, 'Fourier transform of the letters'],
            tree: ['Tree of the rows', 1, 'neighbor joining on the share of differing letters'],
            branches: ['Branches of the tree', 1, 'support from columns drawn anew'],
            groups: ['Two groups of rows', 1, 'exact test for each column, and a second test on the tree'],
            rows: ['Two or three rows', 1, 'identity with its interval, clustering of differences, relative rate'],
            family: ['Which rows fit the family', 2, 'rows ranked by their energy from the letters of the others'],
            coupled: ['Columns that change together', 2, 'corrected mutual information, as a description without a test'],
            motifs: ['Motifs that give chords', 3, 'published patterns, words that come back and conserved blocks, found and expected numbers'],
            themes: ['Motif melodies', 1, 'motifs by letters, pattern or matrix, their conservation in the rows, and a melody for each'],
            likeness: ['Biology against sound', 2, 'distances by letters and by melody, compared by the Mantel test'],
            structures: ['Protein structures', 2, 'placing on the rows, exposure, superposition, B-factor and pLDDT'],
            known: ['Known biology', 1, 'placing of annotations and predicted effects on the rows'],
            repeats: ['Marked repeats', 1, 'words in a row, stretches that come back, and copies compared letter by letter'],
            maps: ['Maps and rows in space', 1, 'similarity, dot plot, repeats, local rhythm, principal components, landscape'],
            explorer: ['Explorer regions and findings', 1, 'conserved regions and the evidence of a finding']
        }),
        ...list('Sound', {
            notes: ['Note map and listening modes', 1, 'from letters, columns and codons to notes'],
            arrangement: ['Arrangement', 2, 'chords, bass, drums, arpeggio and song form'],
            chords: ['Chords from motifs', 1, 'a progression for each motif'],
            properties: ['Sound from properties', 2, 'the research mappings I to V'],
            fit: ['Fit and smoothness', 1, 'similar letters against similar notes, how the music may sound, and the search for the best notes'],
            tune: ['Music to sequence', 1, 'from notes to letters'],
            trials: ['Listening experiment', 1, 'the made-up sequences of its trials'],
            sound: ['Instruments and effects', 1, 'synthesis of the sound itself, and its spectrogram']
        })
    };

    const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    SS.dayWords = date => {
        const [y, m, d] = date.split('-').map(Number);
        return d + ' ' + MONTHS[m - 1] + ' ' + y
    };
    SS.buildDay = () => SS.dayWords(SS.BUILD.date) + ' (build ' + SS.BUILD.id + ')';
    // The versions of some algorithms, or of all, as { name: version }.
    SS.algorithmVersions = (ids = Object.keys(SS.ALGORITHMS)) => Object.fromEntries(ids.map(id => [SS.ALGORITHMS[id].name, SS.ALGORITHMS[id].version]));
    // For files that a program may read.
    SS.buildRecord = ids => ({ ...SS.BUILD, algorithms: SS.algorithmVersions(ids) });
    // For the Help topic.
    SS.buildHtml = () => '<dl><dt>Release version</dt><dd>' + SS.BUILD.version + '</dd><dt>Build date</dt><dd>' + SS.buildDay() + '</dd></dl>' +
        [...new Set(Object.values(SS.ALGORITHMS).map(a => a.group))].map(group => '<h3>Algorithm versions: ' + group + '</h3><dl>' + Object.values(SS.ALGORITHMS).filter(a => a.group === group).map(a => '<dt>' + a.name + '</dt><dd>Version ' + a.version + '. ' + a.about[0].toUpperCase() + a.about.slice(1) + '.</dd>').join('') + '</dl>').join('')
})();
