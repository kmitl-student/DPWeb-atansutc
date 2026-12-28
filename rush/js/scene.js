// scene.js: สร้างฉาก 3 มิติด้วย Three.js (โต๊ะ ลูก ไม้คิว ไฟ กล้อง)

const COLORS = {
    0: "#fff8e6", 1: "#b80f18", 2: "#f0bd12", 3: "#06663a",
    4: "#5e2c10", 5: "#0c47b5", 6: "#ee7f9f", 7: "#0a0a0a"
};

const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

function createView(canvas) {
    const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#0b0807");
    scene.fog = new THREE.Fog("#0b0807", 95, 190);
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);

    scene.environment = makeReflections(renderer);
    const lamp = addLights(scene);
    addTable(scene);
    const dust = addDust(scene);
    const cue = addCue(scene);
    const aim = addAim(scene);

    // ---------- ลูก ----------
    const ballGeometry = new THREE.SphereGeometry(R, 48, 32);
    let meshes = [];

    function setBalls(balls) {
        meshes.forEach(function (m) { scene.remove(m); m.material.dispose(); });
        meshes = balls.map(function (b) {
            const material = new THREE.MeshPhysicalMaterial({
                color: b.points === 0 ? "#ffffff" : COLORS[b.points],
                map: b.points === 0 ? cueBallTexture() : null,
                roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 0.75
            });
            const mesh = new THREE.Mesh(ballGeometry, material);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.position.set(b.x, R, b.z);
            scene.add(mesh);
            return mesh;
        });
    }

    const axis = new THREE.Vector3(), spin = new THREE.Quaternion();

    // ย้ายลูกในฉากให้ตรงกับฟิสิกส์ พร้อมหมุนตามระยะที่กลิ้ง
    function syncBalls(balls, dt) {
        balls.forEach(function (b, i) {
            const mesh = meshes[i];
            if (b.potted) {
                mesh.position.y = Math.max(-3, mesh.position.y - 9 * dt);
                mesh.visible = mesh.position.y > -2.5;
                return;
            }
            mesh.visible = true;
            // ลูกที่เพิ่งถูกตั้งคืนจะหล่นลงมาจากด้านบน
            b.lift = Math.max(0, (b.lift || 0) - 9 * dt);
            // หมุนตามการกลิ้ง (sx, sz) และไซด์ (side) จึงเห็นลูกดึงหมุนถอยหลังจริงๆ
            const turn = Math.hypot(b.sx, b.sz, b.side);
            if (turn > 0.01 && dt > 0) {
                axis.set(b.sz / turn, b.side / turn, -b.sx / turn);
                mesh.quaternion.premultiply(spin.setFromAxisAngle(axis, turn * dt / R));
            }
            mesh.position.set(b.x, R + b.lift, b.z);
        });
    }

    // ---------- กล้อง ----------
    // shot คือมุมกล้อง: pos = ตำแหน่ง, look = จุดที่มอง, sx/sy = เลื่อนภาพหลบตัวหนังสือ
    const now = { pos: new THREE.Vector3(-34, 24, 26), look: new THREE.Vector3(), sx: 0, sy: 0 };
    const goal = new THREE.Vector3();
    let width = 1, height = 1, maxRatio = 1.75;

    function moveCamera(shot, dt, speed) {
        const k = calm ? 1 : 1 - Math.exp(-(speed || 2.4) * dt);
        // จอแนวตั้งต้องถอยกล้องออก ไม่งั้นเห็นโต๊ะไม่ครบ
        const back = camera.aspect < 1 ? (shot.tall || 1.5) : 1;
        goal.set(
            shot.look[0] + (shot.pos[0] - shot.look[0]) * back,
            shot.look[1] + (shot.pos[1] - shot.look[1]) * back,
            shot.look[2] + (shot.pos[2] - shot.look[2]) * back
        );
        now.pos.lerp(goal, k);
        now.look.lerp(goal.set(shot.look[0], shot.look[1], shot.look[2]), k);
        now.sx += ((camera.aspect < 1 ? 0 : shot.sx || 0) - now.sx) * k;
        now.sy += ((camera.aspect < 1 ? shot.syTall || 0 : shot.sy || 0) - now.sy) * k;
        camera.position.copy(now.pos);
        camera.position.y = Math.max(0.5, camera.position.y);
        camera.lookAt(now.look);
        camera.setViewOffset(width, height, -now.sx * width, now.sy * height, width, height);
        lamp.visible = camera.position.y < 13;   // มุมบนต้องไม่โดนโคมไฟบัง
    }

    function topShot() {
        const t = 2 * Math.tan(19 * Math.PI / 180);
        if (camera.aspect < 1) {
            const h = Math.max((TABLE.L + 16) / t, (TABLE.W + 5) / t / camera.aspect);
            return { pos: [-4, h, 0], look: [0, 0, 0], tall: 1, syTall: 0.06 };
        }
        const h = Math.max((TABLE.W + 11) / t, (TABLE.L + 6) / t / camera.aspect);
        return { pos: [0, h, 4], look: [0, 0, 0], sy: 0.08 };
    }

    // ---------- ไม้คิวและเส้นเล็ง ----------
    // tipX, tipY = จุดที่หัวไม้แตะลูก (ขวาของคนแทงคือทิศ -dz, dx)
    function showCue(ball, dx, dz, pull, tipX, tipY) {
        const depth = R * Math.sqrt(1 - tipX * tipX - tipY * tipY) + 0.02 + pull;
        cue.visible = true;
        cue.position.set(ball.x - dx * depth - dz * tipX * R, R + tipY * R, ball.z - dz * depth + dx * tipX * R);
        cue.rotation.set(0, -Math.atan2(dz, dx), 0);
    }

    function showAim(balls, dx, dz) {
        const hit = castAim(balls, dx, dz);
        aim.group.visible = true;
        aim.setLine(aim.main, balls[0].x, balls[0].z, hit.x, hit.z);
        aim.ghost.position.set(hit.x, 0.03, hit.z);
        aim.object.visible = Boolean(hit.ball);
        if (hit.ball) {
            const nx = (hit.ball.x - hit.x) / (2 * R), nz = (hit.ball.z - hit.z) / (2 * R);
            aim.setLine(aim.object, hit.ball.x, hit.ball.z, hit.ball.x + nx * 4, hit.ball.z + nz * 4);
        }
        return hit;
    }

    function hideCue() {
        cue.visible = false;
        aim.group.visible = false;
    }

    // ---------- เส้นทางลูก ----------
    // วาดเป็นแถบบางๆ บนผ้า แต่ละชื่อมี 1 เส้น เรียกซ้ำจะวาดทับเส้นเดิม
    const paths = {};
    function showPath(name, points, color, opacity, wide) {
        if (!paths[name]) {
            paths[name] = new THREE.Mesh(new THREE.BufferGeometry(),
                new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }));
            paths[name].frustumCulled = false;
            scene.add(paths[name]);
        }
        const mesh = paths[name];
        mesh.visible = points.length > 1;
        if (!mesh.visible) return;
        const spots = [], faces = [];
        points.forEach(function (p, i) {
            const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
            const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
            const nx = -(b[1] - a[1]) / d * wide / 2, nz = (b[0] - a[0]) / d * wide / 2;
            spots.push(p[0] + nx, 0.02, p[1] + nz, p[0] - nx, 0.02, p[1] - nz);
            if (i) faces.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
        });
        mesh.geometry.dispose();
        mesh.geometry = new THREE.BufferGeometry();
        mesh.geometry.setAttribute("position", new THREE.Float32BufferAttribute(spots, 3));
        mesh.geometry.setIndex(faces);
        mesh.material.color.set(color);
        mesh.material.opacity = opacity;
    }

    // วงกลมบอกตำแหน่ง: ghost = จุดที่ลูกขาวชน, stop = จุดที่ลูกขาวหยุด
    const rings = {};
    ["ghost", "stop"].forEach(function (name) {
        const m = new THREE.Mesh(new THREE.RingGeometry(name === "stop" ? R * 0.65 : R - 0.05, R, 40),
            new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.9, depthWrite: false }));
        m.rotation.x = -Math.PI / 2;
        m.visible = false;
        scene.add(m);
        rings[name] = m;
    });
    function showRing(name, point) {
        rings[name].visible = Boolean(point);
        if (point) rings[name].position.set(point[0], 0.03, point[1]);
    }

    function clearPaths() {
        Object.keys(paths).forEach(function (k) { paths[k].visible = false; });
        showRing("ghost", null);
        showRing("stop", null);
    }

    // แปลงจุดที่แตะบนจอเป็นตำแหน่งบนโต๊ะ
    const ray = new THREE.Raycaster();
    const cloth = new THREE.Plane(new THREE.Vector3(0, 1, 0), -R);
    function pointOnTable(px, py) {
        ray.setFromCamera(new THREE.Vector2(px / width * 2 - 1, 1 - py / height * 2), camera);
        return ray.ray.intersectPlane(cloth, new THREE.Vector3());
    }

    function resize() {
        width = innerWidth;
        height = innerHeight;
        renderer.setPixelRatio(Math.min(devicePixelRatio, maxRatio));
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
    }
    addEventListener("resize", resize);
    resize();

    // เครื่องที่วาดไม่ทัน ให้ลดความละเอียดลงเพื่อความลื่น
    function lowerQuality() {
        renderer.setPixelRatio(1);
        renderer.shadowMap.type = THREE.PCFShadowMap;
        maxRatio = 1;
    }

    return {
        lowerQuality,
        setBalls, syncBalls, moveCamera, topShot, showCue, showAim, hideCue, showPath, showRing, clearPaths, pointOnTable,
        render: function (time) {
            if (!calm) dust.rotation.y = time * 0.01;
            renderer.render(scene, camera);
        }
    };
}

// ---------- วัสดุที่วาดด้วย canvas ----------
function paint(w, h, draw) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
}

// ลูกขาวมีจุดแดงแบบลูกถ่ายทอดสด จะได้เห็นว่ากำลังหมุน
function cueBallTexture() {
    return paint(256, 128, function (g) {
        g.fillStyle = COLORS[0];
        g.fillRect(0, 0, 256, 128);
        g.fillStyle = "#c3131c";
        [32, 96, 160, 224].forEach(function (x) {
            g.beginPath();
            g.arc(x, 64, 7, 0, 7);
            g.fill();
        });
        g.fillRect(0, 0, 256, 5);
        g.fillRect(0, 123, 256, 5);
    });
}

function clothTexture() {
    return paint(2048, 1024, function (g, w, h) {
        g.fillStyle = "#0b6b3a";
        g.fillRect(0, 0, w, h);
        const img = g.getImageData(0, 0, w, h);
        for (let i = 0; i < img.data.length; i += 4) {
            const n = (Math.random() - 0.5) * 16;
            img.data[i] += n;
            img.data[i + 1] += n;
            img.data[i + 2] += n;
        }
        g.putImageData(img, 0, 0);
        const s = w / (TABLE.L + 1.2), sz = h / (TABLE.W + 1.2);
        const bx = (BAULK + TABLE.L / 2 + 0.6) * s;
        g.strokeStyle = "rgba(240,250,240,.75)";
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(bx, 0);
        g.lineTo(bx, h);
        g.stroke();
        g.beginPath();
        g.ellipse(bx, h / 2, 2.92 * s, 2.92 * sz, 0, Math.PI / 2, Math.PI * 1.5);
        g.stroke();
        g.fillStyle = "rgba(10,20,12,.7)";
        for (let p = 2; p <= 7; p++) {
            g.beginPath();
            g.arc((SPOTS[p][0] + TABLE.L / 2 + 0.6) * s, (SPOTS[p][1] + TABLE.W / 2 + 0.6) * sz, 5, 0, 7);
            g.fill();
        }
    });
}

function woodTexture() {
    const t = paint(512, 512, function (g) {
        g.fillStyle = "#4a1d10";
        g.fillRect(0, 0, 512, 512);
        for (let i = 0; i < 260; i++) {
            const y = Math.random() * 512;
            g.strokeStyle = Math.random() < 0.5 ? "rgba(20,5,2,.25)" : "rgba(150,70,35,.16)";
            g.lineWidth = 1 + Math.random() * 3;
            g.beginPath();
            g.moveTo(0, y);
            g.bezierCurveTo(170, y + 14, 340, y - 14, 512, y);
            g.stroke();
        }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(0.09, 0.09);
    return t;
}

// ห้องจำลองที่มีแผงไฟ ใช้เป็นภาพสะท้อนบนลูก
function makeReflections(renderer) {
    const room = new THREE.Scene();
    room.background = new THREE.Color("#120c09");
    function panel(color, power, w, h, x, y, z) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
            new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
        m.position.set(x, y, z);
        m.lookAt(0, 0, 0);
        room.add(m);
    }
    panel("#fff1d6", 14, 9, 2.4, 0, 6, 0);
    panel("#ffb46b", 2.5, 5, 2, 10, 2, 4);
    panel("#7fa8ff", 1.6, 5, 2, -10, 2, -5);
    panel("#0f7a45", 0.7, 30, 30, 0, -6, 0);
    const maker = new THREE.PMREMGenerator(renderer);
    const map = maker.fromScene(room, 0.02).texture;
    maker.dispose();
    return map;
}

function addLights(scene) {
    scene.add(new THREE.HemisphereLight("#ffe9c9", "#1a0d08", 0.22));
    [-11, 0, 11].forEach(function (x, i) {
        const light = new THREE.SpotLight("#ffe7c2", i === 1 ? 330 : 190, 60, 1.05, 0.7, 1.7);
        light.position.set(x, 17, 0);
        light.target.position.set(x * 0.9, 0, 0);
        if (i === 1) {
            light.castShadow = true;
            light.shadow.mapSize.set(2048, 2048);
            light.shadow.bias = -0.0004;
            light.shadow.normalBias = 0.02;
            light.shadow.radius = 5;
            light.shadow.camera.near = 5;
            light.shadow.camera.far = 40;
        }
        scene.add(light, light.target);
    });

    // โคมไฟเหนือโต๊ะ
    const lamp = new THREE.Group();
    const shade = new THREE.Mesh(new THREE.BoxGeometry(28, 1.1, 5),
        new THREE.MeshStandardMaterial({ color: "#17231c", roughness: 0.5, metalness: 0.3 }));
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(27, 4.2),
        new THREE.MeshBasicMaterial({ color: "#ffe2b0" }));
    glow.rotation.x = Math.PI / 2;
    glow.position.y = -0.56;
    lamp.add(shade, glow);
    lamp.position.y = 15;
    scene.add(lamp);
    return lamp;
}

function addTable(scene) {
    const X = TABLE.L / 2, Z = TABLE.W / 2;
    const clothMap = clothTexture();
    const bed = new THREE.Mesh(new THREE.PlaneGeometry(TABLE.L + 1.2, TABLE.W + 1.2),
        new THREE.MeshStandardMaterial({ map: clothMap, roughness: 0.95, envMapIntensity: 0.25 }));
    bed.rotation.x = -Math.PI / 2;
    bed.receiveShadow = true;
    scene.add(bed);

    // ขอบชิ่ง: ใช้จุดชุดเดียวกับฟิสิกส์ ภาพกับการเด้งจึงตรงกัน
    const green = new THREE.MeshStandardMaterial({ color: "#085a30", roughness: 0.9, envMapIntensity: 0.25 });
    CUSHIONS.forEach(function (points) {
        const shape = new THREE.Shape(points.map(function (p) { return new THREE.Vector2(p[0], -p[1]); }));
        const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.4, bevelEnabled: false }), green);
        mesh.rotation.x = -Math.PI / 2;
        mesh.castShadow = mesh.receiveShadow = true;
        scene.add(mesh);
    });

    // กรอบไม้: สี่เหลี่ยมใหญ่ เจาะช่องตรงกลางและเว้าตามหลุม
    const out = 2.1, hole = 0.74, d = DEPTH;
    const frame = new THREE.Shape();
    const ox = X + out, oz = Z + out, c = 1;
    frame.moveTo(-ox + c, -oz);
    frame.lineTo(ox - c, -oz); frame.quadraticCurveTo(ox, -oz, ox, -oz + c);
    frame.lineTo(ox, oz - c); frame.quadraticCurveTo(ox, oz, ox - c, oz);
    frame.lineTo(-ox + c, oz); frame.quadraticCurveTo(-ox, oz, -ox, oz - c);
    frame.lineTo(-ox, -oz + c); frame.quadraticCurveTo(-ox, -oz, -ox + c, -oz);
    const inner = [];
    // ไล่รอบช่องทวนเข็ม ผ่านหลุมทีละหลุม เก็บจุดบนส่วนโค้งด้านนอก
    const order = [[-1, -1], [0, -1], [1, -1], [1, 1], [0, 1], [-1, 1]];
    order.forEach(function (o) {
        const px = o[0] * (X + 0.3), py = o[1] * (Z + (o[0] ? 0.3 : 0.45));
        const mid = Math.atan2(o[1], o[0]);
        const lift = d - (o[0] ? 0.3 : 0.45);
        const open = o[0] ? Math.PI / 4 + Math.asin(lift / hole) : 0;
        const half = o[0] ? Math.PI - open : Math.PI / 2 - Math.asin(lift / hole);
        const spread = o[0] ? Math.PI * 0.75 - Math.asin(lift / hole) : half;
        for (let i = 0; i <= 16; i++) {
            const a = mid - spread + 2 * spread * i / 16;
            inner.push(new THREE.Vector2(px + Math.cos(a) * hole, py + Math.sin(a) * hole));
        }
    });
    frame.holes.push(new THREE.Path(inner));
    const wood = new THREE.MeshPhysicalMaterial({ map: woodTexture(), roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.2, envMapIntensity: 0.6 });
    const rail = new THREE.Mesh(new THREE.ExtrudeGeometry(frame, { depth: 1.9, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 3 }), wood);
    rail.rotation.x = -Math.PI / 2;
    rail.position.y = -1.46;
    rail.castShadow = rail.receiveShadow = true;
    scene.add(rail);

    // หลุม: แผ่นดำบนผ้า กับขอบทองเหลืองบนกรอบไม้
    const black = new THREE.MeshBasicMaterial({ color: "#020202" });
    const brass = new THREE.MeshStandardMaterial({ color: "#c08a35", metalness: 1, roughness: 0.25 });
    POCKETS.forEach(function (p) {
        const disc = new THREE.Mesh(new THREE.CircleGeometry(hole - 0.02, 40), black);
        disc.rotation.x = -Math.PI / 2;
        disc.position.set(p.x, 0.012, p.z);
        const arc = p.x ? Math.PI * 1.1 : Math.PI * 0.85;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(hole + 0.06, 0.09, 12, 40, arc), brass);
        ring.rotation.x = -Math.PI / 2;
        ring.rotation.z = Math.atan2(-p.z, p.x === 0 ? 0 : Math.sign(p.x) * Math.abs(p.z)) - arc / 2;
        ring.position.set(p.x, 0.5, p.z);
        scene.add(disc, ring);
    });

    // ขาโต๊ะและพื้นห้อง
    const leg = new THREE.CylinderGeometry(0.75, 0.45, 6.5, 24);
    [-1, 0, 1].forEach(function (i) {
        [-1, 1].forEach(function (k) {
            const m = new THREE.Mesh(leg, wood);
            m.position.set(i * (X - 0.5), -4.6, k * (Z - 0.3));
            scene.add(m);
        });
    });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(110, 64),
        new THREE.MeshStandardMaterial({ color: "#3a120f", roughness: 0.9, envMapIntensity: 0.15 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -7.8;
    floor.receiveShadow = true;
    scene.add(floor);
}

function addDust(scene) {
    const spots = [];
    for (let i = 0; i < 260; i++) {
        spots.push((Math.random() - 0.5) * 44, 1 + Math.random() * 13, (Math.random() - 0.5) * 24);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(spots, 3));
    const dust = new THREE.Points(g, new THREE.PointsMaterial({
        color: "#ffe3b8", size: 0.05, transparent: true, opacity: 0.45, depthWrite: false
    }));
    scene.add(dust);
    return dust;
}

function addCue(scene) {
    const stick = new THREE.Group();
    // [ความยาว, รัศมีหัว, รัศมีท้าย, สี] ต่อกันจากหัวคิวไปท้าย
    let at = 0;
    [[0.1, 0.05, 0.05, "#2f6fb0"], [0.22, 0.055, 0.06, "#c9a24a"], [9.6, 0.06, 0.11, "#d9b57c"], [4.4, 0.11, 0.145, "#1c0f0a"]]
        .forEach(function (part) {
            const m = new THREE.Mesh(new THREE.CylinderGeometry(part[1], part[2], part[0], 20),
                new THREE.MeshPhysicalMaterial({ color: part[3], roughness: 0.35, clearcoat: 0.7 }));
            m.rotation.z = -Math.PI / 2;
            m.position.x = -(at + part[0] / 2);
            m.castShadow = true;
            at += part[0];
            stick.add(m);
        });
    stick.rotation.z = -0.13;       // ยกท้ายไม้ให้พ้นขอบโต๊ะ
    const cue = new THREE.Group();
    cue.add(stick);
    cue.visible = false;
    scene.add(cue);
    return cue;
}

function addAim(scene) {
    const group = new THREE.Group();
    const flat = new THREE.PlaneGeometry(1, 0.05);
    flat.rotateX(-Math.PI / 2);
    function strip(color, opacity) {
        const m = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: opacity, depthWrite: false }));
        m.position.y = 0.025;
        group.add(m);
        return m;
    }
    const main = strip("#ffffff", 0.7), object = strip("#ffd24a", 0.95);
    const ghost = new THREE.Mesh(new THREE.RingGeometry(R - 0.04, R, 40),
        new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.85, depthWrite: false }));
    ghost.rotation.x = -Math.PI / 2;
    group.add(ghost);
    group.visible = false;
    scene.add(group);
    return {
        group: group, main: main, object: object, ghost: ghost,
        setLine: function (m, x1, z1, x2, z2) {
            m.position.x = (x1 + x2) / 2;
            m.position.z = (z1 + z2) / 2;
            m.scale.x = Math.max(0.01, Math.hypot(x2 - x1, z2 - z1));
            m.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
        }
    };
}
