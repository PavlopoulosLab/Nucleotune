'use strict';
// Solid shapes for a protein: ribbons, sticks, atoms and the molecular surface. Nothing here touches the page.
// A mesh is { position, normal, owner, index }. The owner of a point is the number of the letter it belongs to.
(() => {
    const SS = globalThis.SS ||= {},
        ELEMENTS = ['C', 'N', 'O', 'S', 'P', 'SE'],
        RADII = [1.7, 1.55, 1.52, 1.8, 1.8, 1.9],
        // An alpha carbon that stands for its whole residue.
        RESIDUE = 3,
        minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
        plus = (a, b, t = 1) => [a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t],
        dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
        cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
        size = a => Math.hypot(a[0], a[1], a[2]),
        unit = a => {
            const d = size(a);
            return d > 1e-9 ? [a[0] / d, a[1] / d, a[2] / d] : null
        },
        apart = (a, b) => size(minus(a, b));

    /* atoms, kept in little room: for each letter a count, then four bytes an atom, in tenths of an angstrom from the alpha carbon */
    SS.packAtoms = (lists, ca) => {
        const bytes = [];
        lists.forEach((atoms, k) => {
            const near = !ca[k] ? [] : atoms.map(a => [...[a.x, a.y, a.z].map((v, i) => Math.round((v - ca[k][i]) * 10) + 128), Math.max(0, ELEMENTS.indexOf(a.el))]).filter(b => b.every(v => v >= 0 && v < 256)).slice(0, 255);
            bytes.push(near.length, ...near.flat())
        });
        let text = '';
        for (const b of bytes) text += String.fromCharCode(b);
        return btoa(text)
    };
    // [{ x, y, z, r, k }]. Without atoms, as in projects saved by earlier versions, each residue is one ball.
    SS.unpackAtoms = (text, ca) => {
        const out = [];
        try {
            const bin = atob(text || '!');
            let at = 0;
            for (let k = 0; k < ca.length; k++) {
                const n = bin.charCodeAt(at++);
                for (let j = 0; j < n; j++, at += 4) {
                    const [x, y, z] = [0, 1, 2].map(i => ca[k][i] + (bin.charCodeAt(at + i) - 128) / 10),
                        r = RADII[bin.charCodeAt(at + 3)];
                    if (!Number.isFinite(x + y + z + r)) throw Error();
                    out.push({ x, y, z, r, k })
                }
            }
            if (at !== bin.length || !out.length) throw Error();
            return out
        } catch {
            return ca.flatMap((p, k) => p ? [{ x: p[0], y: p[1], z: p[2], r: RESIDUE, k }] : [])
        }
    };

    /* helices and strands from alpha carbons, with the limits of P-SEA (Labesse et al. 1997) */
    const angle = (a, b, c) => {
            const u = unit(minus(a, b)),
                v = unit(minus(c, b));
            // Two residues at one place, as in a file with placeholders, make no angle.
            if (!u || !v) return 0;
            return Math.acos(Math.max(-1, Math.min(1, dot(u, v)))) * 180 / Math.PI
        },
        twist = (a, b, c, d) => {
            const u = minus(b, a),
                v = minus(c, b),
                w = minus(d, c),
                m = cross(u, v),
                n = cross(v, w);
            return Math.atan2(dot(cross(m, n), unit(v) ?? [0, 0, 0]), dot(m, n)) * 180 / Math.PI
        },
        within = (x, middle, by) => Math.abs(x - middle) <= by;
    // One sign for each residue: H for helix, E for strand, C for the rest.
    SS.foldOf = ca => {
        const n = ca.length,
            helical = [],
            straight = [],
            out = Array(n).fill('C'),
            joined = (i, j) => {
                for (let k = i; k <= j; k++) if (!ca[k] || k > i && apart(ca[k - 1], ca[k]) > 4.5) return false;
                return i >= 0 && j < n
            };
        for (let i = 0; i < n; i++) {
            if (!joined(i - 1, i + 1)) continue;
            const long = joined(i - 1, i + 2),
                longer = joined(i - 1, i + 3),
                d2 = apart(ca[i - 1], ca[i + 1]),
                d3 = long ? apart(ca[i - 1], ca[i + 2]) : 0,
                d4 = longer ? apart(ca[i - 1], ca[i + 3]) : 0,
                bend = angle(ca[i - 1], ca[i], ca[i + 1]),
                turn = long ? twist(ca[i - 1], ca[i], ca[i + 1], ca[i + 2]) : null;
            helical[i] = within(d3, 5.3, .5) && within(d4, 6.4, .6) || turn !== null && within(bend, 89, 12) && within(turn, 50, 20);
            straight[i] = within(d2, 6.7, .6) && within(d3, 9.9, .9) && within(d4, 12.4, 1.1) || turn !== null && within(bend, 124, 14) && (within(turn, -170, 45) || within(turn, 190, 45))
        }
        const runs = (list, least, sign, ok = () => true) => {
            for (let i = 0; i < n; i++) {
                let j = i;
                while (list[j]) j++;
                if (j - i >= least && ok(i, j)) for (let k = i; k < j; k++) if (out[k] === 'C') out[k] = sign;
                i = Math.max(i, j)
            }
        };
        runs(helical, 5, 'H');
        // A short strand counts only beside another part of the chain, as in a sheet.
        runs(straight, 3, 'E', (i, j) => {
            if (j - i >= 5) return true;
            let beside = 0;
            for (let k = i; k < j; k++) ca.forEach((p, m) => beside += !!p && Math.abs(m - k) > 3 && within(apart(p, ca[k]), 4.7, .5));
            return beside >= 5
        });
        return out.join('')
    };

    const mesh = (position, normal, owner, index) => ({ position: Float32Array.from(position), normal: Float32Array.from(normal), owner: Float32Array.from(owner), index: Uint32Array.from(index) });

    /* ribbons and tubes */
    const ROUND = 12,
        STEPS = 8,
        TUBE = [.5, .5],
        WIDTHS = { H: [1.45, .28], E: [1.25, .28], C: [.32, .32] };
    // How wide and how thick the ribbon is at a place on the chain. The last residue of a strand is an arrowhead.
    const crossSection = (fold, at) => {
        if (!fold) return TUBE;
        const k = Math.min(fold.length - 1, Math.floor(at)),
            t = at - k,
            here = fold[k],
            next = fold[k + 1] ?? here;
        if (here === 'E' && next !== 'E') return [2.1 * (1 - t) + .32 * t, .28];
        if (here === next) return WIDTHS[here];
        const s = t * t * (3 - 2 * t);
        return [0, 1].map(i => WIDTHS[here][i] * (1 - s) + WIDTHS[next][i] * s)
    };
    // Without a fold it is a round tube, as thick at each residue as the list says.
    SS.ribbonMesh = (ca, fold = null, thickness = null) => {
        const position = [],
            normal = [],
            owner = [],
            index = [],
            // Strands zigzag from residue to residue, and a ribbon through every one of them would ripple.
            even = fold ? ca.map((p, k) => p && fold[k] === 'E' && ca[k - 1] && ca[k + 1] && apart(p, ca[k - 1]) < 4.5 && apart(p, ca[k + 1]) < 4.5 ? p.map((v, i) => (ca[k - 1][i] + 2 * v + ca[k + 1][i]) / 4) : p) : ca;
        for (const piece of SS.chainPath(even, STEPS)) {
            if (piece.length < 2) continue;
            // The flat side at each residue, at right angles to the bend of the chain, always turned the way of the one before.
            const from = Math.round(piece[0].at),
                to = Math.round(piece.at(-1).at),
                sides = [];
            for (let k = from; k <= to; k++) {
                const a = k > from ? minus(ca[k], ca[k - 1]) : null,
                    b = k < to ? minus(ca[k + 1], ca[k]) : null,
                    side = a && b ? unit(cross(a, b)) : null,
                    last = sides.at(-1);
                sides.push(!side ? last ?? null : last && dot(side, last) < 0 ? side.map(v => -v) : side)
            }
            const known = sides.find(Boolean) ?? [0, 0, 1];
            for (let k = 0; k < sides.length; k++) sides[k] ??= known;
            const smooth = sides.map((s, k) => unit(plus(plus(s, sides[Math.max(0, k - 1)], .5), sides[Math.min(sides.length - 1, k + 1)], .5)) ?? s),
                start = position.length / 3;
            let before = null;
            piece.forEach(({ p, at }, n) => {
                const ahead = unit(minus((piece[n + 1] ?? piece[n]).p, (piece[n - 1] ?? piece[n]).p)) ?? [0, 0, 1],
                    k = Math.min(sides.length - 1, Math.floor(at - from)),
                    t = at - from - k,
                    raw = plus(smooth[k].map(v => v * (1 - t)), smooth[Math.min(sides.length - 1, k + 1)], t),
                    wide = unit(minus(raw, ahead.map(v => v * dot(raw, ahead)))) ?? before ?? unit(cross(ahead, Math.abs(ahead[0]) < .9 ? [1, 0, 0] : [0, 1, 0])),
                    thick = cross(ahead, wide),
                    lower = Math.floor(at),
                    [w, h] = thickness ? Array(2).fill(thickness[lower] + (at - lower) * ((thickness[lower + 1] ?? thickness[lower]) - thickness[lower])) : crossSection(fold, at);
                before = wide;
                for (let r = 0; r < ROUND; r++) {
                    const c = Math.cos(2 * Math.PI * r / ROUND),
                        s = Math.sin(2 * Math.PI * r / ROUND);
                    position.push(...plus(plus(p, wide, c * w), thick, s * h));
                    normal.push(...unit(plus(wide.map(v => v * c / w), thick, s / h)));
                    owner.push(at)
                }
                if (!n) return;
                const a = start + (n - 1) * ROUND,
                    b = a + ROUND;
                for (let r = 0; r < ROUND; r++) {
                    const q = (r + 1) % ROUND;
                    index.push(a + r, a + q, b + r, a + q, b + q, b + r)
                }
            });
            // Both ends are closed.
            for (const [ring, step] of [[start, -1], [start + (piece.length - 1) * ROUND, 1]]) {
                const { p, at } = step < 0 ? piece[0] : piece.at(-1),
                    out = unit(minus(p, (step < 0 ? piece[1] : piece.at(-2)).p)) ?? [0, 0, 1],
                    middle = position.length / 3;
                position.push(...p);
                normal.push(...out);
                owner.push(at);
                for (let r = 0; r < ROUND; r++) {
                    position.push(...position.slice(3 * (ring + r), 3 * (ring + r) + 3));
                    normal.push(...out);
                    owner.push(at)
                }
                for (let r = 0; r < ROUND; r++) {
                    const a = middle + 1 + r,
                        b = middle + 1 + (r + 1) % ROUND;
                    index.push(middle, ...(step < 0 ? [b, a] : [a, b]))
                }
            }
        }
        return mesh(position, normal, owner, index)
    };

    /* balls and sticks */
    // A ball from an octahedron whose faces are split a few times.
    const ball = times => {
        let points = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]],
            faces = [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]];
        while (times--) {
            const seen = new Map(),
                between = (a, b) => {
                    const key = a < b ? a + ' ' + b : b + ' ' + a;
                    if (!seen.has(key)) seen.set(key, points.push(unit(plus(points[a], points[b]))) - 1);
                    return seen.get(key)
                };
            faces = faces.flatMap(([a, b, c]) => {
                const [x, y, z] = [between(a, b), between(b, c), between(c, a)];
                return [[a, x, z], [x, b, y], [z, y, c], [x, y, z]]
            })
        }
        return { points, faces: faces.flat() }
    };
    // The bonds between atoms, from how close they are.
    const bonds = atoms => {
        const cells = new Map(),
            place = a => [a.x, a.y, a.z].map(v => Math.floor(v / 2.2)),
            out = [];
        atoms.forEach((a, i) => {
            const [x, y, z] = place(a);
            for (let dx = -1; dx < 2; dx++)
                for (let dy = -1; dy < 2; dy++)
                    for (let dz = -1; dz < 2; dz++)
                        for (const j of cells.get((x + dx) + ' ' + (y + dy) + ' ' + (z + dz)) ?? []) {
                            const b = atoms[j],
                                most = a.r + b.r > 3.45 ? 2.2 : 1.95;
                            if (Math.abs(a.k - b.k) <= 1 && Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < most) out.push([j, i])
                        }
            const key = [x, y, z].join(' ');
            cells.has(key) ? cells.get(key).push(i) : cells.set(key, [i])
        });
        return out
    };
    SS.ballMesh = (atoms, scale, sticks) => {
        const { points, faces } = ball(atoms.length > 12000 ? 1 : 2),
            STICK = .16,
            SIDES = 7,
            joins = sticks ? bonds(atoms) : [],
            total = atoms.length * points.length + joins.length * SIDES * 4,
            out = { position: new Float32Array(total * 3), normal: new Float32Array(total * 3), owner: new Float32Array(total), index: new Uint32Array(atoms.length * faces.length + joins.length * SIDES * 12) };
        let v = 0,
            f = 0;
        const point = (x, y, z, n, k) => {
            out.position.set([x, y, z], 3 * v);
            out.normal.set(n, 3 * v);
            out.owner[v++] = k
        };
        for (const a of atoms) {
            const base = v,
                r = a.r * scale;
            for (const p of points) point(a.x + p[0] * r, a.y + p[1] * r, a.z + p[2] * r, p, a.k);
            for (const i of faces) out.index[f++] = base + i
        }
        for (const [i, j] of joins) {
            const [a, b] = [atoms[i], atoms[j]].map(q => [q.x, q.y, q.z]),
                half = plus(a, b).map(q => q / 2),
                along = unit(minus(b, a)) ?? [0, 0, 1],
                u = unit(cross(along, Math.abs(along[0]) < .9 ? [1, 0, 0] : [0, 1, 0])),
                w = cross(along, u);
            // Each half has the color of its own atom.
            for (const [p, q, k] of [[a, half, atoms[i].k], [half, b, atoms[j].k]]) {
                const base = v;
                for (const end of [p, q])
                    for (let s = 0; s < SIDES; s++) {
                        const n = plus(u.map(x => x * Math.cos(2 * Math.PI * s / SIDES)), w, Math.sin(2 * Math.PI * s / SIDES));
                        point(...plus(end, n, STICK), n, k)
                    }
                for (let s = 0; s < SIDES; s++) {
                    const t = (s + 1) % SIDES;
                    for (const x of [s, t, SIDES + s, t, SIDES + t, SIDES + s]) out.index[f++] = base + x
                }
            }
        }
        return out
    };

    /* the surface */
    const FALL = 2.3,
        REACH = 1.8, // in radii: farther out an atom adds nothing worth counting
        MOST = 2.4e6; // cells
    const CORNERS = [0, 1, 2, 3, 4, 5, 6, 7].map(c => [c & 1, c >> 1 & 1, c >> 2 & 1]),
        EDGES = CORNERS.flatMap((_, a) => [1, 2, 4].filter(d => !(a & d)).map(d => [a, a | d]));
    // The skin where the atoms, each a soft ball, add up to one. A single atom gives a ball of its own radius, and the
    // creases between neighbors are filled, much as a rolling water molecule would leave them.
    // Drawn through a grid with one point in each cell that the skin crosses (surface nets).
    SS.surfaceMesh = (atoms, fine = .8) => {
        const low = [0, 1, 2].map(i => Math.min(...['x', 'y', 'z'].slice(i, i + 1).flatMap(v => atoms.reduce((m, a) => Math.min(m, a[v] - REACH * a.r), 1e9)))),
            high = ['x', 'y', 'z'].map(v => atoms.reduce((m, a) => Math.max(m, a[v] + REACH * a.r), -1e9)),
            step = Math.max(fine, Math.cbrt((high[0] - low[0]) * (high[1] - low[1]) * (high[2] - low[2]) / MOST)),
            origin = low.map(v => v - 1.5 * step),
            [nx, ny, nz] = high.map((v, i) => Math.ceil((v - origin[i]) / step) + 3),
            field = new Float32Array(nx * ny * nz),
            most = new Float32Array(field.length),
            whose = new Uint32Array(field.length),
            sides = [1, nx, nx * ny];
        for (const a of atoms) {
            const reach = REACH * a.r,
                c = [a.x, a.y, a.z].map((v, i) => (v - origin[i]) / step),
                [x0, y0, z0] = c.map(v => Math.ceil(v - reach / step)),
                [x1, y1, z1] = c.map(v => Math.floor(v + reach / step)),
                r2 = a.r * a.r;
            for (let z = z0; z <= z1; z++)
                for (let y = y0; y <= y1; y++) {
                    const side = ((z - c[2]) ** 2 + (y - c[1]) ** 2) * step * step;
                    for (let x = x0; x <= x1; x++) {
                        const d2 = side + (x - c[0]) ** 2 * step * step;
                        if (d2 > reach * reach) continue;
                        const v = Math.exp(FALL * (1 - d2 / r2)),
                            at = x + nx * (y + ny * z);
                        field[at] += v;
                        if (v > most[at]) {
                            most[at] = v;
                            whose[at] = a.k
                        }
                    }
                }
        }
        const point = new Int32Array(field.length).fill(-1),
            position = [],
            normal = [],
            owner = [],
            index = [],
            offsets = CORNERS.map(([x, y, z]) => x + nx * (y + ny * z)),
            slope = (at, side) => (field[at - side] ?? 0) - (field[at + side] ?? 0);
        for (let z = 0; z < nz - 1; z++)
            for (let y = 0; y < ny - 1; y++)
                for (let x = 0; x < nx - 1; x++) {
                    const at = x + nx * (y + ny * z);
                    let inside = 0;
                    for (let c = 0; c < 8; c++) if (field[at + offsets[c]] >= 1) inside |= 1 << c;
                    if (!inside || inside === 255) continue;
                    let n = 0,
                        px = 0,
                        py = 0,
                        pz = 0;
                    for (const [a, b] of EDGES) {
                        if ((inside >> a & 1) === (inside >> b & 1)) continue;
                        // Along an edge the logarithm of the sum is closer to a straight line than the sum is.
                        const u = Math.log(Math.max(1e-3, field[at + offsets[a]])),
                            v = Math.log(Math.max(1e-3, field[at + offsets[b]])),
                            t = u / (u - v);
                        px += CORNERS[a][0] + t * (CORNERS[b][0] - CORNERS[a][0]);
                        py += CORNERS[a][1] + t * (CORNERS[b][1] - CORNERS[a][1]);
                        pz += CORNERS[a][2] + t * (CORNERS[b][2] - CORNERS[a][2]);
                        n++
                    }
                    px /= n;
                    py /= n;
                    pz /= n;
                    point[at] = owner.length;
                    position.push(origin[0] + (x + px) * step, origin[1] + (y + py) * step, origin[2] + (z + pz) * step);
                    // The skin faces the way the sum falls.
                    let gx = 0,
                        gy = 0,
                        gz = 0;
                    for (let c = 0; c < 8; c++) {
                        const [cx, cy, cz] = CORNERS[c],
                            share = (cx ? px : 1 - px) * (cy ? py : 1 - py) * (cz ? pz : 1 - pz),
                            q = at + offsets[c],
                            by = share / Math.max(1e-6, field[q]);
                        gx += by * slope(q, sides[0]);
                        gy += by * slope(q, sides[1]);
                        gz += by * slope(q, sides[2])
                    }
                    normal.push(...unit([gx, gy, gz]) ?? [0, 0, 1]);
                    let best = at;
                    for (const o of offsets) if (most[at + o] > most[best]) best = at + o;
                    owner.push(whose[best])
                }
        // Two triangles across every edge of the grid that the skin crosses.
        for (let z = 1; z < nz - 1; z++)
            for (let y = 1; y < ny - 1; y++)
                for (let x = 1; x < nx - 1; x++) {
                    const at = x + nx * (y + ny * z),
                        here = field[at] >= 1;
                    for (let axis = 0; axis < 3; axis++) {
                        if (field[at + sides[axis]] >= 1 === here) continue;
                        const u = sides[(axis + 1) % 3],
                            v = sides[(axis + 2) % 3],
                            four = [point[at - u - v], point[at - v], point[at], point[at - u]];
                        if (four.some(q => q < 0)) continue;
                        const [a, b, c, d] = here ? four : four.reverse();
                        index.push(a, b, c, a, c, d)
                    }
                }
        return { ...withoutHollows(mesh(position, normal, owner, index)), step }
    };
    // Pockets with no way out would show as walls inside. Their skin faces inwards, so their volume is negative.
    function withoutHollows({ position, normal, owner, index }) {
        const top = Int32Array.from(owner, (_, i) => i),
            find = i => {
                while (top[i] !== i) i = top[i] = top[top[i]];
                return i
            },
            room = new Float64Array(owner.length);
        for (let i = 0; i < index.length; i += 3) {
            top[find(index[i + 1])] = find(index[i]);
            top[find(index[i + 2])] = find(index[i])
        }
        for (let i = 0; i < index.length; i += 3) {
            const [a, b, c] = [0, 1, 2].map(k => position.subarray(3 * index[i + k], 3 * index[i + k] + 3));
            room[find(index[i])] += dot(a, cross(b, c))
        }
        const number = new Int32Array(owner.length).fill(-1),
            kept = [];
        for (let i = 0; i < owner.length; i++) if (room[find(i)] > 0) number[i] = kept.push(i) - 1;
        const three = list => {
            const out = new Float32Array(3 * kept.length);
            kept.forEach((i, n) => out.set(list.subarray(3 * i, 3 * i + 3), 3 * n));
            return out
        };
        return { position: three(position), normal: three(normal), owner: Float32Array.from(kept, i => owner[i]), index: index.filter(i => number[i] >= 0).map(i => number[i]) }
    }

    // Where a walker stands on the surface for each residue: { p, n, buried }. Below a buried one it is the nearest place outside.
    SS.surfaceSpots = ({ position, normal, owner }, ca) => {
        const sums = ca.map(() => [0, 0, 0, 0]),
            best = ca.map(() => -1),
            away = ca.map(() => Infinity);
        owner.forEach((k, i) => {
            const s = sums[k];
            if (!s) return;
            for (let j = 0; j < 3; j++) s[j] += position[3 * i + j];
            s[3]++
        });
        const goal = ca.map((p, k) => p && (sums[k][3] ? sums[k].slice(0, 3).map(v => v / sums[k][3]) : p)),
            hidden = goal.flatMap((g, k) => g && !sums[k][3] ? [k] : []),
            look = (k, i) => {
                const g = goal[k],
                    d = (position[3 * i] - g[0]) ** 2 + (position[3 * i + 1] - g[1]) ** 2 + (position[3 * i + 2] - g[2]) ** 2;
                if (d < away[k]) {
                    away[k] = d;
                    best[k] = i
                }
            };
        for (let i = 0; i < owner.length; i++) {
            if (goal[owner[i]]) look(owner[i], i);
            for (const k of hidden) look(k, i)
        }
        return goal.map((g, k) => {
            const i = best[k];
            return g && i >= 0 ? { p: Array.from(position.slice(3 * i, 3 * i + 3)), n: Array.from(normal.slice(3 * i, 3 * i + 3)), buried: !sums[k][3] } : null
        })
    }
})();
