'use strict';
// Paints solid shapes with WebGL on a canvas of its own, which the structure picture then copies.
// Colors are worked out per residue and light, depth and the glow behind the walker per point.
const SOLID_POINT = `#version 300 es
in vec3 position, normal, color;
in float owner;
uniform mat4 move;
uniform mat3 turned;
uniform vec3 center;
uniform vec2 size, slide;
uniform float deep, at, trail;
out vec3 side, tint;
out float height, glow;
void main() {
    vec3 p = turned * ((move * vec4(position, 1.)).xyz - center);
    side = turned * (mat3(move) * normal);
    tint = color;
    height = p.z;
    float behind = at - owner;
    glow = behind < -.5 || behind >= trail ? 0. : 1. - max(behind, 0.) / trail;
    float away = deep - p.z, near = .12 * deep, far = 2.6 * deep, w = away / deep;
    gl_Position = vec4(p.xy * size + slide * w, ((far + near) * away - 2. * far * near) / (far - near) / deep, w);
}`,
    SOLID_COLOR = `#version 300 es
precision highp float;
in vec3 side, tint;
in float height, glow;
uniform vec3 back, bright;
uniform float alpha, radius, cut;
out vec4 color;
void main() {
    if (height > cut) discard;
    vec3 n = normalize(side), light = normalize(vec3(-.35, .5, .85));
    if (!gl_FrontFacing) n = -n;
    vec3 c = mix(tint, bright, glow * .8);
    c *= .4 + .55 * max(dot(n, light), 0.) + .14 * max(dot(n, vec3(.7, -.3, .4)), 0.);
    c += .2 * pow(max(dot(reflect(-light, n), vec3(0., 0., 1.)), 0.), 26.);
    c *= mix(.7, 1., smoothstep(0., .4, n.z));
    if (!gl_FrontFacing) c *= .55;
    c = mix(c, back, clamp(.3 - .34 * height / radius, 0., .6) * (1. - glow));
    color = vec4(clamp(c, 0., 1.) * alpha, alpha);
}`;

// null where the browser has no WebGL 2. The chain is then drawn flat.
function solidPainter() {
    if (typeof WebGL2RenderingContext === 'undefined') return null;
    const canvas = document.createElement('canvas'),
        gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true });
    if (!gl) return null;
    const program = gl.createProgram();
    for (const [kind, source] of [[gl.VERTEX_SHADER, SOLID_POINT], [gl.FRAGMENT_SHADER, SOLID_COLOR]]) {
        const shader = gl.createShader(kind);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader)
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const place = Object.fromEntries(['move', 'turned', 'center', 'size', 'slide', 'deep', 'at', 'trail', 'back', 'bright', 'alpha', 'radius', 'cut'].map(n => [n, gl.getUniformLocation(program, n)])),
        held = new Map();

    const fill = (data, usage = gl.STATIC_DRAW, target = gl.ARRAY_BUFFER) => {
            const buffer = gl.createBuffer();
            gl.bindBuffer(target, buffer);
            gl.bufferData(target, data, usage);
            return buffer
        },
        feed = (name, buffer, count, type, whole) => {
            const at = gl.getAttribLocation(program, name);
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
            gl.enableVertexAttribArray(at);
            gl.vertexAttribPointer(at, count, type, whole, 0, 0)
        };
    function hold(mesh) {
        if (held.has(mesh)) return held.get(mesh);
        const list = gl.createVertexArray();
        gl.bindVertexArray(list);
        const buffers = [fill(mesh.position), fill(mesh.normal), fill(mesh.owner), gl.createBuffer(), fill(mesh.index, gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER)];
        feed('position', buffers[0], 3, gl.FLOAT, false);
        feed('normal', buffers[1], 3, gl.FLOAT, false);
        feed('owner', buffers[2], 1, gl.FLOAT, false);
        feed('color', buffers[3], 3, gl.UNSIGNED_BYTE, true);
        const kept = { list, buffers, colors: null };
        held.set(mesh, kept);
        return kept
    }
    // The colors come as one [r, g, b] for each residue. The same list again needs no work.
    function dye(kept, mesh, colors) {
        if (kept.colors === colors) return;
        const bytes = new Uint8Array(3 * mesh.owner.length);
        mesh.owner.forEach((k, i) => bytes.set(colors[Math.min(colors.length - 1, Math.round(k))], 3 * i));
        gl.bindBuffer(gl.ARRAY_BUFFER, kept.buffers[3]);
        gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.DYNAMIC_DRAW);
        kept.colors = colors
    }
    const paint = ({ mesh, colors, move, at, bright, alpha = 1 }) => {
        const kept = hold(mesh);
        gl.bindVertexArray(kept.list);
        dye(kept, mesh, colors);
        gl.uniformMatrix4fv(place.move, false, move);
        gl.uniform1f(place.at, at);
        gl.uniform3fv(place.bright, bright.map(v => v / 255));
        gl.uniform1f(place.alpha, alpha);
        const run = () => gl.drawElements(gl.TRIANGLES, mesh.index.length, gl.UNSIGNED_INT, 0);
        if (alpha === 1) return run();
        // Of a see-through skin only the nearest layer is painted, or its folds would darken each other.
        gl.colorMask(false, false, false, false);
        run();
        gl.colorMask(true, true, true, true);
        gl.enable(gl.BLEND);
        run();
        gl.disable(gl.BLEND)
    };
    return {
        lost: () => gl.isContextLost(),
        // Paints the parts, solid ones first, and gives the canvas they are on.
        paint(parts, { w, h, dots, turned, center, scale, slide, radius, back, cut, trail }) {
            for (const [mesh, kept] of held) if (held.size > 24 && !parts.some(p => p.mesh === mesh)) {
                kept.buffers.forEach(b => gl.deleteBuffer(b));
                gl.deleteVertexArray(kept.list);
                held.delete(mesh)
            }
            const [W, H] = [w, h].map(v => Math.max(1, Math.round(v * dots)));
            if (canvas.width !== W) canvas.width = W;
            if (canvas.height !== H) canvas.height = H;
            gl.viewport(0, 0, W, H);
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            gl.uniformMatrix3fv(place.turned, true, turned.flat());
            gl.uniform3fv(place.center, center);
            gl.uniform2f(place.size, 2 * scale / w, 2 * scale / h);
            gl.uniform2f(place.slide, 2 * slide[0] / w, -2 * slide[1] / h);
            gl.uniform1f(place.deep, 4.5 * radius);
            gl.uniform1f(place.radius, radius);
            gl.uniform1f(place.trail, trail);
            gl.uniform1f(place.cut, cut);
            gl.uniform3fv(place.back, back.map(v => v / 255));
            for (const p of [...parts].sort((a, b) => (b.alpha ?? 1) - (a.alpha ?? 1))) paint(p);
            return canvas
        }
    }
}
