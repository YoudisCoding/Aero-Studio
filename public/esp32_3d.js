// AERO Studio — Real-Time 3D WebGL Hardware Workbench (ESP32-WROOM-32 + SG90 Servo + HC-SR04 Sensor + 3D LED + Jumper Wires)
// Zero external dependencies, hardware-accelerated 60 FPS WebGL with Orbit Camera, Zoom, Phong Lighting & Specular Sheen.

window.Aero3DEsp32 = (() => {
    const VS_SRC = `
        attribute vec3 aPos;
        attribute vec3 aNorm;
        uniform mat4 uMvp;
        uniform mat4 uModel;
        uniform mat3 uNormalMat;
        varying vec3 vNorm;
        varying vec3 vWorldPos;
        void main() {
            vec4 wp = uModel * vec4(aPos, 1.0);
            vWorldPos = wp.xyz;
            vNorm = normalize(uNormalMat * aNorm);
            gl_Position = uMvp * vec4(aPos, 1.0);
        }
    `;

    const FS_SRC = `
        precision mediump float;
        varying vec3 vNorm;
        varying vec3 vWorldPos;
        uniform vec3 uColor;
        uniform float uAlpha;
        uniform float uShininess;
        uniform float uEmissive;
        uniform vec3 uCamPos;
        void main() {
            vec3 N = normalize(vNorm);
            vec3 L1 = normalize(vec3(5.0, 9.0, 6.0));
            vec3 L2 = normalize(vec3(-6.0, 4.0, -4.0));
            vec3 V = normalize(uCamPos - vWorldPos);

            float diff1 = max(dot(N, L1), 0.0);
            float diff2 = max(dot(N, L2), 0.0) * 0.32;
            vec3 H1 = normalize(L1 + V);
            float spec = pow(max(dot(N, H1), 0.0), max(uShininess, 4.0)) * 0.45;

            // Subtle rim light for metallic 3D depth
            float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.16;

            vec3 base = uColor * (0.30 + diff1 * 0.72 + diff2) + vec3(spec + rim * 0.7);
            vec3 lit = mix(base, uColor * 1.45, clamp(uEmissive, 0.0, 1.0));
            gl_FragColor = vec4(lit, uAlpha);
        }
    `;

    // ---- Lightweight Matrix Math (Column-Major) ----
    function mat4Identity() {
        return new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
    }
    function mat4Mul(a, b) {
        const o = new Float32Array(16);
        for (let c = 0; c < 4; c++) {
            for (let r = 0; r < 4; r++) {
                o[c*4+r] = a[0*4+r]*b[c*4+0] + a[1*4+r]*b[c*4+1] + a[2*4+r]*b[c*4+2] + a[3*4+r]*b[c*4+3];
            }
        }
        return o;
    }
    function mat4Perspective(fovRad, aspect, near, far) {
        const f = 1.0 / Math.tan(fovRad / 2);
        const nf = 1 / (near - far);
        return new Float32Array([
            f / aspect, 0, 0, 0,
            0, f, 0, 0,
            0, 0, (far + near) * nf, -1,
            0, 0, 2 * far * near * nf, 0
        ]);
    }
    function mat4LookAt(eye, target, up) {
        let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
        let rl = 1 / Math.hypot(zx, zy, zz); zx *= rl; zy *= rl; zz *= rl;
        let xx = up[1]*zz - up[2]*zy, xy = up[2]*zx - up[0]*zz, xz = up[0]*zy - up[1]*zx;
        rl = 1 / Math.hypot(xx, xy, xz); xx *= rl; xy *= rl; xz *= rl;
        let yx = zy*xz - zz*xy, yy = zz*xx - zx*xz, yz = zx*xy - zy*xx;
        return new Float32Array([
            xx, yx, zx, 0,
            xy, yy, zy, 0,
            xz, yz, zz, 0,
            -(xx*eye[0] + xy*eye[1] + xz*eye[2]),
            -(yx*eye[0] + yy*eye[1] + yz*eye[2]),
            -(zx*eye[0] + zy*eye[1] + zz*eye[2]),
            1
        ]);
    }
    function mat4TRS(tx, ty, tz, rx, ry, rz, sx, sy, sz) {
        let m = mat4Identity();
        // Translate
        m[12] = tx; m[13] = ty; m[14] = tz;
        // RotY
        if (ry) {
            const c = Math.cos(ry), s = Math.sin(ry);
            m = mat4Mul(m, new Float32Array([c,0,-s,0, 0,1,0,0, s,0,c,0, 0,0,0,1]));
        }
        // RotX
        if (rx) {
            const c = Math.cos(rx), s = Math.sin(rx);
            m = mat4Mul(m, new Float32Array([1,0,0,0, 0,c,s,0, 0,-s,c,0, 0,0,0,1]));
        }
        // RotZ
        if (rz) {
            const c = Math.cos(rz), s = Math.sin(rz);
            m = mat4Mul(m, new Float32Array([c,s,0,0, -s,c,0,0, 0,0,1,0, 0,0,0,1]));
        }
        // Scale
        m = mat4Mul(m, new Float32Array([sx,0,0,0, 0,sy,0,0, 0,0,sz,0, 0,0,0,1]));
        return m;
    }
    function normalMat3(m) {
        // Inverse-transpose of upper 3x3 (handles non-uniform scale properly!)
        const a00 = m[0], a01 = m[1], a02 = m[2];
        const a10 = m[4], a11 = m[5], a12 = m[6];
        const a20 = m[8], a21 = m[9], a22 = m[10];
        const b01 = a22*a11 - a12*a21;
        const b11 = -a22*a10 + a12*a20;
        const b21 = a21*a10 - a11*a20;
        let det = a00*b01 + a01*b11 + a02*b21;
        if (!det) return new Float32Array([1,0,0, 0,1,0, 0,0,1]);
        det = 1.0 / det;
        return new Float32Array([
            b01 * det, (-a22*a01 + a02*a21) * det, (a12*a01 - a02*a11) * det,
            b11 * det, (a22*a00 - a02*a20) * det, (-a12*a00 + a02*a10) * det,
            b21 * det, (-a21*a00 + a01*a20) * det, (a11*a00 - a01*a10) * det
        ]);
    }

    // ---- Procedural 3D Primitives (Box, Cylinder, Sphere) ----
    function buildBox() {
        const p = [], n = [];
        const faces = [
            { n: [0,0,1],  v: [[-.5,-.5,.5],[.5,-.5,.5],[.5,.5,.5],[-.5,.5,.5]] },
            { n: [0,0,-1], v: [[.5,-.5,-.5],[-.5,-.5,-.5],[-.5,.5,-.5],[.5,.5,-.5]] },
            { n: [0,1,0],  v: [[-.5,.5,.5],[.5,.5,.5],[.5,.5,-.5],[-.5,.5,-.5]] },
            { n: [0,-1,0], v: [[-.5,-.5,-.5],[.5,-.5,-.5],[.5,-.5,.5],[-.5,-.5,.5]] },
            { n: [1,0,0],  v: [[.5,-.5,.5],[.5,-.5,-.5],[.5,.5,-.5],[.5,.5,.5]] },
            { n: [-1,0,0], v: [[-.5,-.5,-.5],[-.5,-.5,.5],[-.5,.5,.5],[-.5,.5,-.5]] }
        ];
        for (const f of faces) {
            const idx = [0,1,2, 0,2,3];
            for (const i of idx) { p.push(...f.v[i]); n.push(...f.n); }
        }
        return { pos: new Float32Array(p), norm: new Float32Array(n), count: p.length / 3 };
    }

    function buildCylinder(segs = 20) {
        const p = [], n = [];
        for (let i = 0; i < segs; i++) {
            const a0 = (i / segs) * Math.PI * 2;
            const a1 = ((i + 1) / segs) * Math.PI * 2;
            const c0 = Math.cos(a0), s0 = Math.sin(a0);
            const c1 = Math.cos(a1), s1 = Math.sin(a1);
            // Side quad
            p.push(c0*.5, -.5, s0*.5,  c1*.5, -.5, s1*.5,  c1*.5, .5, s1*.5);
            n.push(c0, 0, s0,          c1, 0, s1,          c1, 0, s1);
            p.push(c0*.5, -.5, s0*.5,  c1*.5, .5, s1*.5,   c0*.5, .5, s0*.5);
            n.push(c0, 0, s0,          c1, 0, s1,          c0, 0, s0);
            // Top cap
            p.push(0, .5, 0,  c1*.5, .5, s1*.5,  c0*.5, .5, s0*.5);
            n.push(0, 1, 0,   0, 1, 0,           0, 1, 0);
            // Bottom cap
            p.push(0, -.5, 0, c0*.5, -.5, s0*.5, c1*.5, -.5, s1*.5);
            n.push(0, -1, 0,  0, -1, 0,          0, -1, 0);
        }
        return { pos: new Float32Array(p), norm: new Float32Array(n), count: p.length / 3 };
    }

    function buildSphere(lat = 12, lon = 18) {
        const p = [], n = [];
        for (let i = 0; i < lat; i++) {
            const th0 = (i / lat) * Math.PI;
            const th1 = ((i + 1) / lat) * Math.PI;
            for (let j = 0; j < lon; j++) {
                const ph0 = (j / lon) * Math.PI * 2;
                const ph1 = ((j + 1) / lon) * Math.PI * 2;
                const v = (th, ph) => [Math.sin(th)*Math.cos(ph), Math.cos(th), Math.sin(th)*Math.sin(ph)];
                const a = v(th0, ph0), b = v(th1, ph0), c = v(th1, ph1), d = v(th0, ph1);
                for (const pt of [a,b,c, a,c,d]) {
                    p.push(pt[0]*0.5, pt[1]*0.5, pt[2]*0.5);
                    n.push(pt[0], pt[1], pt[2]);
                }
            }
        }
        return { pos: new Float32Array(p), norm: new Float32Array(n), count: p.length / 3 };
    }

    // ---- Instance Controller ----
    function mount(canvas, initialState) {
        const gl = canvas.getContext('webgl', { antialias: true, alpha: false });
        if (!gl) return null;

        function compile(type, src) {
            const sh = gl.createShader(type);
            gl.shaderSource(sh, src);
            gl.compileShader(sh);
            return sh;
        }
        const prog = gl.createProgram();
        gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS_SRC));
        gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS_SRC));
        gl.linkProgram(prog);
        gl.useProgram(prog);

        const loc = {
            aPos: gl.getAttribLocation(prog, 'aPos'),
            aNorm: gl.getAttribLocation(prog, 'aNorm'),
            uMvp: gl.getUniformLocation(prog, 'uMvp'),
            uModel: gl.getUniformLocation(prog, 'uModel'),
            uNormalMat: gl.getUniformLocation(prog, 'uNormalMat'),
            uColor: gl.getUniformLocation(prog, 'uColor'),
            uAlpha: gl.getUniformLocation(prog, 'uAlpha'),
            uShininess: gl.getUniformLocation(prog, 'uShininess'),
            uEmissive: gl.getUniformLocation(prog, 'uEmissive'),
            uCamPos: gl.getUniformLocation(prog, 'uCamPos')
        };

        function uploadMesh(data) {
            const pBuf = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, pBuf);
            gl.bufferData(gl.ARRAY_BUFFER, data.pos, gl.STATIC_DRAW);
            const nBuf = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, nBuf);
            gl.bufferData(gl.ARRAY_BUFFER, data.norm, gl.STATIC_DRAW);
            return { pBuf, nBuf, count: data.count };
        }

        const meshes = {
            box: uploadMesh(buildBox()),
            cyl: uploadMesh(buildCylinder(22)),
            sph: uploadMesh(buildSphere(12, 18))
        };

        const sim = {
            ledOn: !!initialState.ledOn,
            targetAngle: Number(initialState.servoAngle) || 0,
            curAngle: Number(initialState.servoAngle) || 0,
            sensorVal: Number(initialState.sensorVal ?? 35),
            hasServo: !!initialState.hasServo,
            hasSensor: !!initialState.hasSensor,
            hasLed: !!initialState.hasLed,
            activeGpios: new Set(initialState.activeGpios || []),
            yaw: -0.58,
            pitch: 0.56,
            dist: 9.2,
            autoSpin: false,
            dragging: false,
            lastX: 0,
            lastY: 0,
            destroyed: false,
            t: 0
        };

        // Mouse Orbit & Wheel Zoom
        const onDown = e => { sim.dragging = true; sim.autoSpin = false; sim.lastX = e.clientX; sim.lastY = e.clientY; };
        const onMove = e => {
            if (!sim.dragging) return;
            const dx = e.clientX - sim.lastX;
            const dy = e.clientY - sim.lastY;
            sim.lastX = e.clientX; sim.lastY = e.clientY;
            sim.yaw -= dx * 0.011;
            sim.pitch = Math.max(0.14, Math.min(1.42, sim.pitch + dy * 0.011));
        };
        const onUp = () => { sim.dragging = false; };
        const onWheel = e => {
            e.preventDefault();
            sim.dist = Math.max(4.5, Math.min(16.0, sim.dist + e.deltaY * 0.008));
        };
        canvas.addEventListener('mousedown', onDown);
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
        canvas.addEventListener('wheel', onWheel, { passive: false });

        let vpMat = mat4Identity();
        let camPos = [0, 5, 8];

        function draw(mesh, model, color, opts = {}) {
            gl.bindBuffer(gl.ARRAY_BUFFER, mesh.pBuf);
            gl.enableVertexAttribArray(loc.aPos);
            gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, 0, 0);
            gl.bindBuffer(gl.ARRAY_BUFFER, mesh.nBuf);
            gl.enableVertexAttribArray(loc.aNorm);
            gl.vertexAttribPointer(loc.aNorm, 3, gl.FLOAT, false, 0, 0);

            const mvp = mat4Mul(vpMat, model);
            gl.uniformMatrix4fv(loc.uMvp, false, mvp);
            gl.uniformMatrix4fv(loc.uModel, false, model);
            gl.uniformMatrix3fv(loc.uNormalMat, false, normalMat3(model));
            gl.uniform3fv(loc.uColor, color);
            gl.uniform1f(loc.uAlpha, opts.alpha ?? 1.0);
            gl.uniform1f(loc.uShininess, opts.shine ?? 36.0);
            gl.uniform1f(loc.uEmissive, opts.emissive ?? 0.0);
            gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
        }

        // Draw a curved 3D jumper wire between p0 and p1 arching up to height archY
        function drawWire(p0, p1, archY, color, radius = 0.045) {
            const steps = 10;
            const pts = [];
            for (let i = 0; i <= steps; i++) {
                const u = i / steps;
                const x = p0[0] + (p1[0] - p0[0]) * u;
                const z = p0[2] + (p1[2] - p0[2]) * u;
                const baseY = p0[1] + (p1[1] - p0[1]) * u;
                const y = baseY + Math.sin(u * Math.PI) * archY;
                pts.push([x, y, z]);
            }
            for (let i = 0; i < steps; i++) {
                const a = pts[i], b = pts[i + 1];
                const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
                const len = Math.hypot(dx, dy, dz);
                if (len < 0.0001) continue;
                const mx = (a[0] + b[0]) * 0.5, my = (a[1] + b[1]) * 0.5, mz = (a[2] + b[2]) * 0.5;
                // Align cylinder (local +Y) along segment vector (dx,dy,dz)
                const ry = Math.atan2(dx, dz);
                const horiz = Math.hypot(dx, dz);
                const rx = Math.atan2(horiz, dy);
                draw(meshes.cyl, mat4TRS(mx, my, mz, rx, ry, 0, radius * 2, len * 1.06, radius * 2), color, { shine: 18 });
            }
        }

        function renderScene() {
            if (sim.destroyed) return;
            sim.t += 0.016;
            if (sim.autoSpin && !sim.dragging) sim.yaw += 0.006;
            // Smooth real-time servo easing
            sim.curAngle += (sim.targetAngle - sim.curAngle) * 0.14;

            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            const w = Math.max(100, Math.floor(canvas.clientWidth * dpr));
            const h = Math.max(100, Math.floor(canvas.clientHeight * dpr));
            if (canvas.width !== w || canvas.height !== h) {
                canvas.width = w;
                canvas.height = h;
            }
            gl.viewport(0, 0, w, h);
            gl.enable(gl.DEPTH_TEST);
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            gl.clearColor(0.075, 0.082, 0.098, 1.0);
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

            camPos = [
                Math.sin(sim.yaw) * Math.cos(sim.pitch) * sim.dist,
                Math.sin(sim.pitch) * sim.dist,
                Math.cos(sim.yaw) * Math.cos(sim.pitch) * sim.dist
            ];
            const proj = mat4Perspective(0.68, w / h, 0.1, 60.0);
            const view = mat4LookAt(camPos, [0.3, 0.2, 0.0], [0, 1, 0]);
            vpMat = mat4Mul(proj, view);
            gl.uniform3fv(loc.uCamPos, camPos);

            // 1. WORKBENCH MAT & SUBTLE GRID
            draw(meshes.box, mat4TRS(0.3, -0.35, 0, 0, 0, 0, 10.5, 0.16, 7.6), [0.11, 0.13, 0.16], { shine: 10 });
            for (let gx = -4; gx <= 5; gx++) {
                draw(meshes.box, mat4TRS(gx, -0.265, 0, 0, 0, 0, 0.018, 0.005, 7.4), [0.18, 0.22, 0.28], { shine: 4 });
            }
            for (let gz = -3; gz <= 3; gz++) {
                draw(meshes.box, mat4TRS(0.3, -0.265, gz, 0, 0, 0, 10.2, 0.005, 0.018), [0.18, 0.22, 0.28], { shine: 4 });
            }

            // 2. REALISTIC 3D ESP32-WROOM-32 DEVKIT BOARD (centered at x=-1.45, z=0)
            const bx = -1.45;
            // Matte dark charcoal-navy PCB
            draw(meshes.box, mat4TRS(bx, 0.0, 0, 0, 0, 0, 2.35, 0.14, 4.45), [0.09, 0.11, 0.15], { shine: 28 });
            // Gold corner mounting rings
            for (const [mx, mz] of [[-0.95,-2.0],[0.95,-2.0],[-0.95,2.0],[0.95,2.0]]) {
                draw(meshes.cyl, mat4TRS(bx + mx, 0.075, mz, 0, 0, 0, 0.24, 0.02, 0.24), [0.85, 0.68, 0.24], { shine: 72 });
                draw(meshes.cyl, mat4TRS(bx + mx, 0.08, mz, 0, 0, 0, 0.11, 0.03, 0.11), [0.05, 0.06, 0.08], { shine: 4 });
            }
            // ESP-WROOM-32 PCB sub-module + Wi-Fi gold meander antenna at -Z end
            draw(meshes.box, mat4TRS(bx, 0.12, -1.15, 0, 0, 0, 1.56, 0.08, 2.05), [0.06, 0.07, 0.09], { shine: 22 });
            // Brushed aluminum RF shield can
            draw(meshes.box, mat4TRS(bx, 0.27, -0.88, 0, 0, 0, 1.40, 0.24, 1.45), [0.74, 0.77, 0.81], { shine: 96 });
            // Subtle engraved strip on RF can
            draw(meshes.box, mat4TRS(bx, 0.395, -0.88, 0, 0, 0, 0.92, 0.01, 0.26), [0.56, 0.59, 0.64], { shine: 40 });
            // Gold PCB Wi-Fi antenna traces on top edge (-Z)
            for (let ai = -3; ai <= 3; ai++) {
                draw(meshes.box, mat4TRS(bx + ai * 0.16, 0.165, -1.92, 0, 0, 0, 0.055, 0.012, 0.36), [0.88, 0.72, 0.26], { shine: 80 });
            }
            draw(meshes.box, mat4TRS(bx, 0.165, -2.08, 0, 0, 0, 1.05, 0.012, 0.055), [0.88, 0.72, 0.26], { shine: 80 });

            // USB-C / Micro-USB metallic connector (+Z bottom edge)
            draw(meshes.box, mat4TRS(bx, 0.20, 2.05, 0, 0, 0, 0.74, 0.26, 0.56), [0.78, 0.80, 0.84], { shine: 90 });
            draw(meshes.box, mat4TRS(bx, 0.20, 2.33, 0, 0, 0, 0.56, 0.14, 0.04), [0.06, 0.07, 0.09], { shine: 8 });

            // CP2102 USB-UART IC chip + Voltage regulator
            draw(meshes.box, mat4TRS(bx, 0.12, 1.02, 0, 0, 0, 0.48, 0.10, 0.48), [0.14, 0.15, 0.17], { shine: 24 });
            draw(meshes.box, mat4TRS(bx - 0.42, 0.13, 0.42, 0, 0, 0, 0.38, 0.12, 0.52), [0.15, 0.16, 0.18], { shine: 20 });

            // EN & BOOT Tactile Buttons
            for (const bOff of [-0.62, 0.62]) {
                draw(meshes.box, mat4TRS(bx + bOff, 0.13, 1.72, 0, 0, 0, 0.30, 0.10, 0.24), [0.72, 0.75, 0.79], { shine: 70 });
                draw(meshes.cyl, mat4TRS(bx + bOff, 0.21, 1.72, 0, 0, 0, 0.14, 0.08, 0.14), [0.12, 0.12, 0.14], { shine: 18 });
            }

            // Onboard Red PWR LED (always subtly glowing) + GPIO2 Onboard Blue/Green LED
            draw(meshes.box, mat4TRS(bx - 0.44, 0.11, 1.38, 0, 0, 0, 0.14, 0.07, 0.09), [0.95, 0.20, 0.22], { emissive: 0.85 });
            draw(meshes.box, mat4TRS(bx + 0.44, 0.11, 1.38, 0, 0, 0, 0.14, 0.07, 0.09), sim.ledOn ? [0.22, 0.85, 1.0] : [0.16, 0.24, 0.32], { emissive: sim.ledOn ? 1.0 : 0.0 });

            // 30 Real 3D Header Pins (15 left, 15 right)
            const leftGpios = [36, 39, 34, 35, 32, 33, 25, 26, 27, 14, 12, 13, 0, 0, 0];
            const rightGpios = [23, 22, 1, 3, 21, 19, 18, 5, 17, 16, 4, 2, 15, 9, 0];
            // Black plastic header strips
            draw(meshes.box, mat4TRS(bx - 1.00, 0.14, 0.05, 0, 0, 0, 0.20, 0.16, 3.65), [0.10, 0.10, 0.12], { shine: 16 });
            draw(meshes.box, mat4TRS(bx + 1.00, 0.14, 0.05, 0, 0, 0, 0.20, 0.16, 3.65), [0.10, 0.10, 0.12], { shine: 16 });

            const pinPositions = {};
            for (let i = 0; i < 15; i++) {
                const pz = -1.65 + i * 0.24;
                const lg = leftGpios[i];
                const rg = rightGpios[i];
                const lActive = lg && sim.activeGpios.has(lg);
                const rActive = rg && sim.activeGpios.has(rg);
                draw(meshes.box, mat4TRS(bx - 1.00, 0.30, pz, 0, 0, 0, 0.05, 0.28, 0.05), lActive ? [0.28, 0.86, 1.0] : [0.88, 0.72, 0.24], { shine: 90, emissive: lActive ? 0.6 : 0 });
                draw(meshes.box, mat4TRS(bx + 1.00, 0.30, pz, 0, 0, 0, 0.05, 0.28, 0.05), rActive ? [0.28, 0.86, 1.0] : [0.88, 0.72, 0.24], { shine: 90, emissive: rActive ? 0.6 : 0 });
                if (lg) pinPositions[lg] = [bx - 1.00, 0.38, pz];
                if (rg) pinPositions[rg] = [bx + 1.00, 0.38, pz];
            }

            // 3. MINI WHITE BREADBOARD + 3D LED MODULE (at x=1.25, z=-1.35)
            const lx = 1.25, lz = -1.35;
            draw(meshes.box, mat4TRS(lx, 0.06, lz, 0, 0, 0, 1.85, 0.24, 1.45), [0.86, 0.87, 0.85], { shine: 24 });
            // Breadboard red/blue power rails
            draw(meshes.box, mat4TRS(lx, 0.185, lz - 0.56, 0, 0, 0, 1.72, 0.01, 0.04), [0.85, 0.24, 0.24], { shine: 10 });
            draw(meshes.box, mat4TRS(lx, 0.185, lz + 0.56, 0, 0, 0, 1.72, 0.01, 0.04), [0.22, 0.48, 0.88], { shine: 10 });
            // 3D LED (metallic legs + resistor + glossy translucent dome + glow!)
            draw(meshes.cyl, mat4TRS(lx - 0.10, 0.34, lz, 0, 0, 0, 0.04, 0.36, 0.04), [0.78, 0.80, 0.84], { shine: 85 });
            draw(meshes.cyl, mat4TRS(lx + 0.10, 0.34, lz, 0, 0, 0, 0.04, 0.36, 0.04), [0.78, 0.80, 0.84], { shine: 85 });
            // 220-ohm Resistor
            draw(meshes.cyl, mat4TRS(lx - 0.45, 0.28, lz, 0, 0, Math.PI/2, 0.12, 0.42, 0.12), [0.78, 0.65, 0.44], { shine: 24 });
            // LED base rim + cylinder + hemisphere dome
            const ledCol = sim.ledOn ? [0.20, 0.96, 0.52] : [0.16, 0.38, 0.26];
            draw(meshes.cyl, mat4TRS(lx, 0.54, lz, 0, 0, 0, 0.42, 0.06, 0.42), ledCol, { shine: 60, emissive: sim.ledOn ? 0.9 : 0 });
            draw(meshes.cyl, mat4TRS(lx, 0.68, lz, 0, 0, 0, 0.35, 0.26, 0.35), ledCol, { shine: 85, emissive: sim.ledOn ? 0.95 : 0 });
            draw(meshes.sph, mat4TRS(lx, 0.81, lz, 0, 0, 0, 0.35, 0.35, 0.35), ledCol, { shine: 96, emissive: sim.ledOn ? 1.0 : 0 });
            if (sim.ledOn) {
                const pulse = 0.68 + Math.sin(sim.t * 5.0) * 0.06;
                draw(meshes.sph, mat4TRS(lx, 0.76, lz, 0, 0, 0, pulse, pulse, pulse), [0.25, 1.0, 0.58], { alpha: 0.22, emissive: 1.0 });
            }

            // 4. REALISTIC 3D SG90 BLUE MICRO SERVO MOTOR (at x=1.55, z=1.15)
            const sx = 1.55, sz = 1.15;
            const sgBlue = [0.11, 0.42, 0.86];
            // Main SG90 body
            draw(meshes.box, mat4TRS(sx, 0.38, sz, 0, 0, 0, 1.38, 1.05, 0.78), sgBlue, { shine: 64 });
            // Mounting ears (tabs on left & right)
            draw(meshes.box, mat4TRS(sx, 0.62, sz, 0, 0, 0, 1.92, 0.12, 0.76), sgBlue, { shine: 50 });
            // Upper gearbox cap
            draw(meshes.cyl, mat4TRS(sx - 0.28, 0.96, sz, 0, 0, 0, 0.70, 0.22, 0.70), [0.14, 0.48, 0.92], { shine: 72 });
            draw(meshes.cyl, mat4TRS(sx + 0.18, 0.94, sz, 0, 0, 0, 0.34, 0.16, 0.34), [0.14, 0.48, 0.92], { shine: 72 });
            // White output shaft + ROTATING 3D SERVO HORN ARM!
            const hornRad = ((sim.curAngle - 90) * Math.PI) / 180;
            const hx = sx - 0.28, hy = 1.14, hz = sz;
            draw(meshes.cyl, mat4TRS(hx, hy, hz, 0, 0, 0, 0.30, 0.18, 0.30), [0.93, 0.94, 0.96], { shine: 45 });
            // Rotating white arm offset along local +X
            const armLen = 1.18;
            const ax = hx + Math.cos(hornRad) * (armLen * 0.42);
            const az = hz - Math.sin(hornRad) * (armLen * 0.42);
            draw(meshes.box, mat4TRS(ax, hy + 0.08, az, 0, hornRad, 0, armLen, 0.10, 0.22), [0.95, 0.96, 0.98], { shine: 55 });
            // Metal screw in center of horn
            draw(meshes.cyl, mat4TRS(hx, hy + 0.14, hz, 0, 0, 0, 0.12, 0.04, 0.12), [0.76, 0.78, 0.82], { shine: 96 });

            // 5. REALISTIC 3D HC-SR04 ULTRASONIC DISTANCE SENSOR + MOVING TARGET BLOCK (at x=3.25, z=-0.30)
            const ux = 3.25, uz = -0.30;
            // Blue HC-SR04 PCB standing upright facing +X
            draw(meshes.box, mat4TRS(ux, 0.46, uz, 0, 0, 0, 0.12, 1.05, 2.15), [0.09, 0.34, 0.70], { shine: 42 });
            // Two brushed-silver ultrasonic transducer cylinders (T & R)
            for (const uOff of [-0.54, 0.54]) {
                draw(meshes.cyl, mat4TRS(ux + 0.28, 0.48, uz + uOff, 0, 0, Math.PI/2, 0.74, 0.52, 0.74), [0.76, 0.79, 0.84], { shine: 92 });
                draw(meshes.cyl, mat4TRS(ux + 0.55, 0.48, uz + uOff, 0, 0, Math.PI/2, 0.56, 0.04, 0.56), [0.22, 0.25, 0.30], { shine: 20 });
            }
            // Crystal oscillator silver pill on top
            draw(meshes.box, mat4TRS(ux + 0.09, 0.85, uz, 0, 0, 0, 0.12, 0.16, 0.36), [0.80, 0.82, 0.86], { shine: 90 });

            // Virtual Obstacle Block sliding closer/farther based on sensorVal (0..100)!
            if (sim.hasSensor) {
                const obsDist = 0.95 + (Math.min(Math.max(sim.sensorVal, 0), 100) / 100) * 1.95;
                const nearAlert = sim.sensorVal < 25;
                draw(meshes.box, mat4TRS(ux + obsDist, 0.42, uz, 0, 0, 0, 0.32, 1.05, 1.05), nearAlert ? [0.90, 0.35, 0.38] : [0.55, 0.52, 0.88], { shine: 36, emissive: nearAlert ? 0.35 : 0.0 });
                // Subtle ultrasonic pulse ring between sensor and obstacle
                const waveU = (sim.t * 0.85) % 1.0;
                const wx = ux + 0.62 + waveU * (obsDist - 0.80);
                draw(meshes.box, mat4TRS(wx, 0.48, uz, 0, 0, 0, 0.04, 0.65, 1.20), [0.30, 0.78, 1.0], { alpha: (1.0 - waveU) * 0.28, emissive: 0.7 });
            }

            // 6. REAL 3D COLORED JUMPER WIRES FROM ESP32 TO BREADBOARD, SERVO & SENSOR
            const ledPinPos = pinPositions[2] || [bx + 1.0, 0.38, 1.0];
            const servoPinPos = pinPositions[9] || [bx + 1.0, 0.38, 1.47];
            const sensorPinPos = pinPositions[12] || [bx - 1.0, 0.38, 0.75];

            // Wire: ESP32 GPIO2 -> LED Breadboard (Green)
            drawWire(ledPinPos, [lx - 0.68, 0.22, lz], 0.95, [0.24, 0.78, 0.48]);
            // Wire: ESP32 GND -> Breadboard (Dark Gray)
            drawWire([bx + 1.0, 0.38, 1.70], [lx + 0.65, 0.22, lz + 0.45], 0.75, [0.22, 0.24, 0.28]);
            // Wire: ESP32 GPIO9 -> SG90 Servo Signal (Amber/Orange)
            drawWire(servoPinPos, [sx - 0.65, 0.30, sz + 0.25], 0.85, [0.92, 0.62, 0.18]);
            // Wire: ESP32 5V -> SG90 Servo Power (Red)
            drawWire([bx - 1.0, 0.38, 1.70], [sx - 0.65, 0.25, sz + 0.10], 0.65, [0.86, 0.22, 0.24]);
            // Wire: ESP32 GPIO12 -> HC-SR04 Ultrasonic Sensor (Cyan/Blue)
            if (sim.hasSensor) {
                drawWire(sensorPinPos, [ux - 0.08, 0.22, uz + 0.35], 1.55, [0.28, 0.72, 0.96]);
            }

            requestAnimationFrame(renderScene);
        }

        requestAnimationFrame(renderScene);

        return {
            update(next) {
                if (next.ledOn !== undefined) sim.ledOn = !!next.ledOn;
                if (next.servoAngle !== undefined) sim.targetAngle = Number(next.servoAngle) || 0;
                if (next.sensorVal !== undefined) sim.sensorVal = Number(next.sensorVal);
                if (next.hasServo !== undefined) sim.hasServo = !!next.hasServo;
                if (next.hasSensor !== undefined) sim.hasSensor = !!next.hasSensor;
                if (next.hasLed !== undefined) sim.hasLed = !!next.hasLed;
                if (next.activeGpios) sim.activeGpios = new Set(next.activeGpios);
            },
            setView(preset) {
                sim.autoSpin = false;
                if (preset === 'iso') { sim.yaw = -0.58; sim.pitch = 0.56; sim.dist = 9.2; }
                else if (preset === 'top') { sim.yaw = 0.0; sim.pitch = 1.38; sim.dist = 9.6; }
                else if (preset === 'side') { sim.yaw = 0.05; sim.pitch = 0.26; sim.dist = 8.6; }
                else if (preset === 'spin') { sim.autoSpin = !sim.autoSpin; }
            },
            destroy() {
                sim.destroyed = true;
                canvas.removeEventListener('mousedown', onDown);
                window.removeEventListener('mousemove', onMove);
                window.removeEventListener('mouseup', onUp);
                canvas.removeEventListener('wheel', onWheel);
            }
        };
    }

    return { mount };
})();
