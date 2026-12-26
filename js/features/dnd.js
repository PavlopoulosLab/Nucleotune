'use strict';
// Drop an alignment, variant table or saved session anywhere on the page.
async function openFile(file, all = [file]) {
    const structures = Array.from(all).filter(f => /\.(pdb|ent|cif|mmcif)$/i.test(f.name));
    if (structures.length) return openStructures(structures);
    if (file.size > 5000000) return tell('Choose a plain text file under 5 MB.');
    const name = file.name.toLowerCase();
    let target = 'fasta';
    if (/\.(vcf|csv|tsv)$/.test(name)) target = 'vcf';
    else if (name.endsWith('.json')) target = 'restore';
    const read = await $(target).onchange.call({
        files: [file],
        value: ''
    });
    // A file that was refused, or was a session, has said so itself.
    if (read) tell($(target === 'vcf' ? 'report' : 'msg').textContent)
}
const hasFiles = e => Array.from(e.dataTransfer?.types || []).includes('Files');
window.addEventListener('dragover', e => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    $('dropZone').hidden = false
});
window.addEventListener('dragleave', e => {
    if (!e.relatedTarget) $('dropZone').hidden = true
});
window.addEventListener('drop', e => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    $('dropZone').hidden = true;
    openFile(e.dataTransfer.files[0], e.dataTransfer.files)
});
