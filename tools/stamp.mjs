// Sets the release version, the build date and the build number in js/core/build.js. Run it before every release or
// push that changes the app: npm run stamp. The version is that of package.json. The build number is worked out from the
// files of the app, so the same files always have the same one, and a test fails while it is out of date.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url),
    BUILD = 'js/core/build.js',
    PAGES = ['index.html', 'studio.html', 'explore.html', 'help.html', 'about.html'],
    // The address of a script or style in a page, with the mark of its version.
    ADDRESS = /((?:src|href)="((?:js|css)\/[^"?]+))(?:\?v=[^"]*)?"/g,
    LINE = /^( *SS\.BUILD = ).*$/m,
    read = path => readFileSync(new URL(path, root)),
    inside = folder => readdirSync(new URL(folder, root), { withFileTypes: true }).flatMap(x => x.name.startsWith('.') ? [] : x.isDirectory() ? inside(folder + x.name + '/') : [folder + x.name]);

// Browsers and the servers in between keep scripts and styles for hours, but ask for the pages each time. So a page names
// each by what is in it. After an update a visitor gets the new ones at once, and never new pages with old scripts.
export const stampOf = bytes => createHash('sha256').update(bytes).digest('hex').slice(0, 10);
const marked = html => html.replace(ADDRESS, (_, start, path) => start + '?v=' + stampOf(read(path)) + '"'),
    unmarked = html => html.replace(ADDRESS, '$1"');

// Everything a visitor runs. The line with the stamp itself, and the marks in the pages, are left out.
export function fingerprint() {
    const sum = createHash('sha256');
    for (const path of [...PAGES, ...inside('css/'), ...inside('js/')].sort())
        sum.update(path + '\0').update(path === BUILD ? read(path).toString().replace(LINE, '') : PAGES.includes(path) ? unmarked(read(path).toString()) : read(path)).update('\0');
    return sum.digest('hex').slice(0, 8)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const text = read(BUILD).toString(),
        { version } = JSON.parse(read('package.json')),
        id = fingerprint(),
        now = new Date(),
        date = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
    if (text.includes("'" + id + "'") && text.includes("version: '" + version + "'")) console.log('Nothing changed since the last stamp.');
    else {
        writeFileSync(new URL(BUILD, root), text.replace(LINE, "$1{ version: '" + version + "', date: '" + date + "', id: '" + id + "' };"));
        console.log('Nucleotune ' + version + ', ' + date + ', build ' + id)
    }
    // Last, since the stamp is part of a script.
    for (const page of PAGES) writeFileSync(new URL(page, root), marked(read(page).toString()))
}
