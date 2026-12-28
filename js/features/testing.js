'use strict';
// How the tests are done: the number of shuffled versions and redrawn trees, where the random numbers start, and what is
// done about many tests at once. Note maps and melodies have shuffles of their own.
$('p40').innerHTML = card('', '<p>The tests of this tab share these settings, and the Analysis report writes them down. Note maps compared always uses 99 shuffles, and Rows as melodies 20. Borders, note maps and two or three rows are not corrected.</p><div class="fields"><label>Shuffled versions<select id="testShuffles">' + opts([199, 499, 999, 4999, 9999]) + '</select></label><label>Redrawn columns, for trees and intervals<select id="testDraws">' + opts([100, 200, 500, 1000, 2000]) + '</select></label><label>Random numbers start at<input id="testSeed" type="number" min="1" max="999999" step="1" value="1"></label><label>Correction for many tests<select id="testCorrect">' + opts(SS.CORRECTIONS) + '</select></label></div><p id="testNote" class="hint"></p>' +
    '<details class="fold"><summary>What to choose</summary><p>With 999 versions the smallest p there can be is 0.001. Where a border lies near its limit, and for each column of two groups, up to ten times as many are drawn. The same start gives the same result, and another start shows how much a result depends on the draw.</p><p>Benjamini and Hochberg keeps the share of false finds among the finds below the limit. Holm and Bonferroni keep the chance of any false find below it, and miss more. Choose before you look at the results.</p></details>');
$('testShuffles').value = '999';
$('testDraws').value = '1000';
const shuffles = () => num('testShuffles'),
    // For answers near a limit, and for single columns.
    moreShuffles = () => 10 * (shuffles() + 1) - 1,
    draws = () => num('testDraws'),
    testSeed = () => clamp(Math.round(num('testSeed')) || 1, 1, 999999),
    // `more` gives a part of a test draws of its own. With the usual start they are the same as ever.
    testDice = (more = 0) => SS.dice(testSeed() * 1e6 - 1e6 + 1 + more),
    correct = list => SS.adjustP(list, val('testCorrect')),
    testKey = () => [val('testShuffles'), val('testDraws'), testSeed(), val('testCorrect')].join(),
    CORRECTED_BY = { 'Benjamini and Hochberg': 'by the method of Benjamini and Hochberg {benjamini}', Holm: 'by the method of Holm {holm}', Bonferroni: 'by the method of Bonferroni' },
    // " Corrected ... " for the report, or that nothing was corrected.
    correctedWords = () => CORRECTED_BY[val('testCorrect')] ?? 'not at all, as chosen under Test settings';
function showTesting() {
    $('testNote').textContent = 'The smallest p with ' + shuffles().toLocaleString('en') + ' versions is ' + 1 / (shuffles() + 1) + '.' + (val('testCorrect') === 'None' ? ' Without a correction, one in twenty tests of pure chance falls below 0.05.' : '')
}
for (const id of ['testShuffles', 'testDraws', 'testSeed', 'testCorrect']) $(id).addEventListener('change', () => {
    $('testSeed').value = testSeed();
    showTesting();
    // What was found with other settings no longer holds.
    if (id !== 'testCorrect' && id !== 'testShuffles') forgetSupport();
    analysis()
});
showTesting();
