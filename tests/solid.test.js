// The shapes that a structure is drawn with: folds, ribbons, sticks, atoms and the surface.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/structure.js';
import '../js/core/walk.js';
import '../js/core/solid.js';

const { SS } = globalThis;
const near = (a, b, by) => assert.ok(Math.abs(a - b) <= by, a + ' is not within ' + by + ' of ' + b);
// Alpha carbons of an ideal helix and of a flat strand.
const helix = n => Array.from({ length: n }, (_, i) => [2.3 * Math.cos(i * 100 * Math.PI / 180), 2.3 * Math.sin(i * 100 * Math.PI / 180), 1.5 * i]),
    strand = (n, y = 0) => Array.from({ length: n }, (_, i) => [3.35 * i, y, i % 2 ? .9 : -.9]),
    at = (mesh, i) => Array.from(mesh.position.slice(3 * i, 3 * i + 3)),
    sub = (a, b) => a.map((v, k) => v - b[k]),
    cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// The volume inside a closed mesh. It is negative if the triangles face inwards.
const volume = mesh => {
    let sum = 0;
    for (let i = 0; i < mesh.index.length; i += 3) {
        const [a, b, c] = [0, 1, 2].map(k => at(mesh, mesh.index[i + k]));
        sum += dot(a, cross(b, c)) / 6
    }
    return sum
};
const sound = (mesh, letters) => {
    const n = mesh.position.length / 3;
    assert.ok(n > 0 && mesh.index.length % 3 === 0);
    assert.equal(mesh.normal.length, 3 * n);
    assert.equal(mesh.owner.length, n);
    assert.ok(mesh.position.every(Number.isFinite) && mesh.normal.every(Number.isFinite));
    assert.ok(mesh.index.every(i => i < n));
    assert.ok(mesh.owner.every(k => k >= 0 && k <= letters - 1));
    for (let i = 0; i < n; i += 7) near(Math.hypot(...mesh.normal.slice(3 * i, 3 * i + 3)), 1, 1e-3)
};

test('helices and strands are told from the alpha carbons alone', () => {
    assert.match(SS.foldOf(helix(16)), /^C{0,2}H{12,16}C{0,2}$/);
    assert.match(SS.foldOf(strand(9)), /^C{0,3}E{5,9}C{0,3}$/);
    // Nothing is claimed for a bent chain, and nothing across a hole.
    assert.equal(SS.foldOf([[0, 0, 0], [3.8, 0, 0], [3.8, 3.8, 0], [0, 3.8, 0], [0, 3.8, 3.8], [3.8, 3.8, 3.8]]), 'CCCCCC');
    const holed = helix(16);
    holed[4] = null;
    assert.equal(SS.foldOf(holed)[4], 'C');
    assert.equal(SS.foldOf([]), '')
});

test('a ribbon follows the chain and is wide and flat where the fold is', () => {
    const ca = helix(20),
        mesh = SS.ribbonMesh(ca, 'H'.repeat(20)),
        tube = SS.ribbonMesh(ca, null);
    sound(mesh, 20);
    sound(tube, 20);
    // How far the skin lies from the middle of the chain, at its widest.
    const width = m => Math.max(...Array.from({ length: m.owner.length }, (_, i) => m.owner[i] === 10 ? Math.hypot(...sub(at(m, i), ca[10])) : 0));
    assert.ok(width(mesh) > 1.2, 'helix ' + width(mesh));
    assert.ok(width(tube) < .8, 'tube ' + width(tube));
    assert.ok(volume(tube) > 0 && volume(mesh) > 0, 'the outside faces out');
    // A putty tube is as thick as each residue says.
    const putty = SS.ribbonMesh(ca, null, ca.map((_, k) => k === 10 ? 2 : .3));
    sound(putty, 20);
    near(width(putty), 2, .01);
    // A hole in the chain is a hole in the ribbon.
    const holed = helix(20);
    holed[10] = null;
    const m = SS.ribbonMesh(holed, 'H'.repeat(20));
    assert.ok(!Array.from(m.owner).some(k => k > 9.01 && k < 10.99))
});

test('the surface of one atom is a ball of its size, facing out', () => {
    const mesh = SS.surfaceMesh([{ x: 5, y: -3, z: 2, r: 1.7, k: 0 }], .35);
    sound(mesh, 1);
    for (let i = 0; i < mesh.owner.length; i++) {
        const out = sub(at(mesh, i), [5, -3, 2]);
        near(Math.hypot(...out), 1.7, .12);
        assert.ok(dot(out, Array.from(mesh.normal.slice(3 * i, 3 * i + 3))) > 1.5)
    }
    near(volume(mesh), 4 / 3 * Math.PI * 1.7 ** 3, 1.6)
});

test('every place on the surface belongs to the residue below it, and hollows inside are left out', () => {
    // A shell of atoms around an empty middle.
    const shell = Array.from({ length: 400 }, (_, i) => {
            const y = 1 - (2 * i + 1) / 400,
                r = Math.sqrt(1 - y * y),
                a = i * Math.PI * (3 - Math.sqrt(5));
            return { x: 9 * r * Math.cos(a), y: 9 * y, z: 9 * r * Math.sin(a), r: 1.7, k: y > 0 ? 1 : 0 }
        }),
        mesh = SS.surfaceMesh(shell);
    sound(mesh, 2);
    for (let i = 0; i < mesh.owner.length; i++) {
        const p = at(mesh, i);
        assert.ok(Math.hypot(...p) > 9, 'no wall inside');
        if (Math.abs(p[1]) > 1.5) assert.equal(mesh.owner[i], p[1] > 0 ? 1 : 0)
    }
    assert.ok(volume(mesh) > 4 / 3 * Math.PI * 9 ** 3)
});

test('a large molecule gets a coarser surface and not a slower one', () => {
    const atoms = Array.from({ length: 6000 }, (_, i) => ({ x: 7 * (i % 20), y: 7 * (Math.floor(i / 20) % 20), z: 7 * Math.floor(i / 400), r: 1.7, k: 0 })),
        began = performance.now(),
        mesh = SS.surfaceMesh(atoms);
    assert.ok(mesh.step > .8);
    assert.ok(performance.now() - began < 5000)
});

test('the walk over the surface rests on it, and says where a residue is buried', () => {
    // A ball of residues: number 0 in the middle, the others around it.
    const balls = [{ x: 0, y: 0, z: 0, r: 2, k: 0 }, ...Array.from({ length: 200 }, (_, i) => {
            const y = 1 - (2 * i + 1) / 200,
                r = Math.sqrt(1 - y * y),
                a = i * Math.PI * (3 - Math.sqrt(5));
            return { x: 3.6 * r * Math.cos(a), y: 3.6 * y, z: 3.6 * r * Math.sin(a), r: 2, k: 1 + i }
        })],
        ca = balls.map(b => [b.x, b.y, b.z]),
        spots = SS.surfaceSpots(SS.surfaceMesh(balls), ca);
    assert.equal(spots.length, 201);
    assert.equal(spots[0].buried, true);
    assert.equal(spots[50].buried, false);
    for (const s of spots) {
        near(Math.hypot(...s.p), 6.3, .9);
        assert.ok(dot(s.p, s.n) > 0)
    }
    assert.equal(SS.surfaceSpots(SS.surfaceMesh(balls), [null])[0], null)
});

test('balls and sticks join only atoms that are bonded', () => {
    const atoms = [{ x: 0, y: 0, z: 0, r: 1.7, k: 0 }, { x: 1.5, y: 0, z: 0, r: 1.7, k: 0 }, { x: 6, y: 0, z: 0, r: 1.7, k: 1 }],
        mesh = SS.ballMesh(atoms, .25, true);
    sound(mesh, 2);
    const middle = x => Array.from({ length: mesh.owner.length }, (_, i) => at(mesh, i)[0]).some(v => Math.abs(v - x) < .5);
    assert.ok(middle(.75));
    assert.ok(!middle(3.7));
    sound(SS.ballMesh(atoms, 1, false), 2)
});

test('the atoms of a chain are kept in little room and come back where they were', () => {
    const ca = [[10, 20, 30], [13.8, 20, 30], null],
        lists = [[{ el: 'N', x: 9, y: 20.5, z: 30 }, { el: 'C', x: 10, y: 20, z: 30 }], [{ el: 'C', x: 13.8, y: 20, z: 30 }, { el: 'O', x: 14.4, y: 21.1, z: 29.3 }, { el: 'S', x: 15, y: 22, z: 30 }], []],
        text = SS.packAtoms(lists, ca),
        back = SS.unpackAtoms(text, ca);
    assert.match(text, /^[A-Za-z0-9+/]+=*$/);
    assert.deepEqual(back.map(a => a.k), [0, 0, 1, 1, 1]);
    lists.flat().forEach((a, i) => ['x', 'y', 'z'].forEach(v => near(back[i][v], a[v], .051)));
    assert.deepEqual(back.map(a => a.r), [1.55, 1.7, 1.7, 1.52, 1.8]);
    // What is broken or missing gives one ball for each residue, never an error.
    for (const bad of ['', undefined, 'AAAA', '!!', text + 'AAAA', text.slice(0, 8)]) assert.deepEqual(SS.unpackAtoms(bad, ca).map(a => [a.k, a.x]), [[0, 10], [1, 13.8]], String(bad))
});

test('residues at one place, as in a file with placeholders, have no fold and break nothing', () => {
    const chain = helix(16);
    for (const i of [5, 6, 7, 8]) chain[i] = [0, 0, 0];
    assert.match(SS.foldOf(chain), /^[HEC]{16}$/);
    assert.equal(SS.foldOf(Array.from({ length: 8 }, () => [0, 0, 0])), 'CCCCCCCC')
});
