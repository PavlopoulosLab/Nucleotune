'use strict';
// Every table of the panel can be opened in a large window, and saved from there.
$('playBox').insertAdjacentHTML('afterend', '<dialog id="bigTable" aria-labelledby="bigTableTitle"><h2 id="bigTableTitle"></h2><p id="bigTableNote" class="hint"></p><div id="bigTableView" tabindex="0"></div><div class="row"><label>Save as <select id="bigTableFormat">' + opts(['CSV', 'TSV', 'HTML', 'PDF']) + '</select></label><button id="bigTableSave" class="primary">Save</button><button id="bigTableClose">Close</button></div></dialog>');
// { title, header, rows } of the table in the window.
let bigSheet = null;

const cellText = e => {
    const pick = e.querySelector('select');
    return (pick ? pick.selectedOptions?.[0]?.textContent ?? pick.value : e.textContent).replace(/\s+/g, ' ').trim()
        // Spreadsheets read only the plain minus as a number.
        .replace(/−(?=[\d.])/g, '-')
};
// The words of a table. Columns that hold nothing but a drawing, or the same button in every row, are left out.
function tableData(e) {
    const lines = [...e.querySelectorAll('tr')].map(tr => [...tr.children]),
        head = lines[0]?.every(c => c.tagName === 'TH') ? lines.shift() : [],
        texts = lines.map(l => l.map(cellText)),
        many = Math.max(head.length, ...texts.map(l => l.length)),
        useful = Array.from({ length: many }, (_, k) => k).filter(k => {
            const column = texts.map(l => l[k] ?? '');
            return column.some(Boolean) && !(/^\D+$/.test(column[0]) && column.every(x => x === column[0]) && lines.every(l => l[k]?.querySelector('button')))
        });
    return { header: useful.map(k => head[k] ? cellText(head[k]) : ''), rows: texts.map(l => useful.map(k => l[k] ?? '')) }
}
// What a table is about: the last heading before it, and else the name of its section.
function tableTitle(e) {
    const part = e.closest('.part') ?? $('panes'),
        section = pages[+(e.closest('[id^=p]')?.id ?? '').slice(1)] ?? pages[page] ?? '',
        before = [...part.querySelectorAll('h3, h4, table')],
        heading = before.slice(0, before.indexOf(e)).findLast(x => x.tagName !== 'TABLE')?.textContent.trim();
    return heading && heading !== section ? (section ? section + ': ' : '') + heading : heading || section || 'Table'
}
function openTable(e) {
    const copy = e.cloneNode(true);
    // Two elements of the page cannot share an id.
    for (const x of [copy, ...copy.querySelectorAll('[id]')]) x.removeAttribute('id');
    bigSheet = { title: tableTitle(e), ...tableData(e) };
    $('bigTableTitle').textContent = bigSheet.title;
    $('bigTableNote').textContent = bigSheet.rows.length.toLocaleString('en') + (bigSheet.rows.length === 1 ? ' row.' : ' rows.');
    $('bigTableView').replaceChildren(copy);
    $('bigTable').showModal()
}
const htmlTable = ({ title, header, rows: lines }) => '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>' + esc(title) + '</title><style>body{font:15px Arial,Helvetica,sans-serif;margin:24px}table{border-collapse:collapse}td,th{border:1px solid #cbd7e8;padding:5px 9px;text-align:left}</style></head><body><h1>' + esc(title) + '</h1><table><thead><tr>' + header.map(x => '<th>' + esc(x) + '</th>').join('') + '</tr></thead><tbody>' + lines.map(l => '<tr>' + l.map(x => '<td>' + esc(x) + '</td>').join('') + '</tr>').join('\n') + '</tbody></table></body></html>\n';
$('bigTableSave').onclick = () => {
    const { title, header, rows: lines } = bigSheet,
        format = val('bigTableFormat'),
        file = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.' + format.toLowerCase();
    if (format === 'CSV') download(file, SS.csv([header, ...lines]), 'text/csv');
    else if (format === 'TSV') download(file, [header, ...lines].map(l => l.map(x => x.replace(/\t/g, ' ')).join('\t')).join('\r\n'), 'text/tab-separated-values');
    else if (format === 'HTML') download(file, htmlTable(bigSheet), 'text/html');
    else download(file, SS.pdfFile(title, SS.tablePages(bigSheet).map(SS.pdfPage)), 'application/pdf');
    tell('Saved ' + file)
};
$('bigTableClose').onclick = () => $('bigTable').close();

function addTableButtons() {
    for (const e of $('panes').querySelectorAll('table')) {
        if (e.previousElementSibling?.classList.contains('tableTools') || !e.querySelector('td')) continue;
        const box = document.createElement('div');
        box.className = 'tableTools';
        box.append(plotButton('table', () => openTable(e)));
        box.children[0].className = 'icon tableBig';
        box.children[0].dataset.tip = 'tableBig';
        e.before(box)
    }
}
