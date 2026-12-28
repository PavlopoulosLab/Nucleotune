// Sets the release version, the build date and the build number in js/core/build.js. Run it before every release or
// push that changes the app: npm run stamp. The version is that of package.json. The build number is worked out from the
// files of the app, so the same files always have the same one, and a test fails while it is out of date.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url),
    BUILD = 'js/core/build.js',
    LINE = /^( *SS\.BUILD = ).*$/m,
    read = path => readFileSync(new URL(path, root)),
    inside = folder => readdirSync(new URL(folder, root), { withFileTypes: true }).flatMap(x => x.name.startsWith('.') ? [] : x.isDirectory() ? inside(folder + x.name + '/') : [folder + x.name]);

// Everything a visitor runs. The line with the stamp itself is left out.
export function fingerprint() {
    const sum = createHash('sha256');
    for (const path of ['index.html', 'studio.html', 'explore.html', 'help.html', ...inside('css/'), ...inside('js/')].sort())
        sum.update(path + '\0').update(path === BUILD ? read(path).toString().replace(LINE, '') : read(path)).update('\0');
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
}
