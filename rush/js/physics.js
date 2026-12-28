// physics.js: ฟิสิกส์ของลูกบนโต๊ะ (ไม่ยุ่งกับกราฟิกเลย)
// หน่วยความยาว 1 = 10 ซม. แกน x ตามยาวโต๊ะ แกน z ตามขวาง

const TABLE = { L: 35.7, W: 17.8 };   // พื้นที่เล่น
const R = 0.2625;                     // รัศมีลูก
const FRICTION = 2.6;                 // ความหน่วงของผ้า
const BAULK = -TABLE.L / 2 + 7.37;    // เส้นเมือง

// ค่า points ใช้เป็นตัวแทนสีด้วย: 0 = ขาว, 1 = แดง, 2-7 = ลูกสี
const SPOTS = {
    2: [BAULK, 2.92],
    3: [BAULK, -2.92],
    4: [BAULK, 0],
    5: [0, 0],
    6: [TABLE.L / 4, 0],
    7: [TABLE.L / 2 - 3.24, 0]
};

const X = TABLE.L / 2, Z = TABLE.W / 2;

// หลุม 6 หลุม: x, z คือจุดกลางหลุม, r คือระยะที่ถือว่าลูกลง
const POCKETS = [];
[-1, 1].forEach(function (sz) {
    POCKETS.push({ x: -X - 0.3, z: sz * (Z + 0.3), r: 0.64 });
    POCKETS.push({ x: 0, z: sz * (Z + 0.45), r: 0.58 });
    POCKETS.push({ x: X + 0.3, z: sz * (Z + 0.3), r: 0.64 });
});

// ขอบชิ่ง 6 ชิ้น เก็บเป็นจุดเรียงกัน 4 จุด (ปากหลุม - ขอบใน - ขอบใน - ปากหลุม)
const CORNER = 0.85, MIDDLE = 0.62, DEPTH = 0.6;
const CUSHIONS = [];
[-1, 1].forEach(function (s) {
    [-1, 1].forEach(function (side) {
        CUSHIONS.push([
            [side * (MIDDLE - 0.12), s * (Z + DEPTH)],
            [side * MIDDLE, s * Z],
            [side * (X - CORNER), s * Z],
            [side * (X - CORNER + 0.45), s * (Z + DEPTH)]
        ]);
    });
    CUSHIONS.push([
        [s * (X + DEPTH), -(Z - CORNER + 0.45)],
        [s * X, -(Z - CORNER)],
        [s * X, Z - CORNER],
        [s * (X + DEPTH), Z - CORNER + 0.45]
    ]);
});

function newBall(points, x, z) {
    return { points: points, x: x, z: z, vx: 0, vz: 0, potted: false };
}

// ตั้งลูกครบชุดแบบเริ่มเกม: ลูกขาวอยู่ตัวแรกเสมอ
function rackBalls() {
    const balls = [newBall(0, BAULK - 1.2, 1.2)];
    for (let p = 2; p <= 7; p++) {
        balls.push(newBall(p, SPOTS[p][0], SPOTS[p][1]));
    }
    const apex = SPOTS[6][0] + 2 * R + 0.04;
    for (let row = 0; row < 5; row++) {
        for (let i = 0; i <= row; i++) {
            balls.push(newBall(1, apex + row * (R * 1.75), (i - row / 2) * (2 * R + 0.01)));
        }
    }
    return balls;
}

function speedOf(b) {
    return Math.hypot(b.vx, b.vz);
}

function isMoving(balls) {
    return balls.some(function (b) { return !b.potted && speedOf(b) > 0; });
}

// คำนวณการเคลื่อนที่ 1 ก้าวเล็กๆ แล้วคืนรายการเหตุการณ์ที่เกิดขึ้น
function stepPhysics(balls, dt) {
    const events = [];
    const live = balls.filter(function (b) { return !b.potted; });

    live.forEach(function (b) {
        // 1) เคลื่อนที่ แล้วลดความเร็วจากแรงเสียดทาน
        const speed = speedOf(b);
        if (speed === 0) return;
        b.x += b.vx * dt;
        b.z += b.vz * dt;
        const k = Math.max(0, speed - FRICTION * dt) / speed;
        b.vx *= k;
        b.vz *= k;

        // 2) ลงหลุมหรือยัง (เงื่อนไขหลังกันลูกหลุดออกนอกโต๊ะ)
        const pocket = POCKETS.find(function (p) {
            return Math.hypot(b.x - p.x, b.z - p.z) < p.r;
        });
        if (pocket || Math.abs(b.x) > X + 0.8 || Math.abs(b.z) > Z + 0.8) {
            b.potted = true;
            events.push({ type: "pot", ball: b, pocket: pocket || POCKETS[0], speed: speed });
            return;
        }

        // 3) ชนขอบ: หาจุดบนขอบที่ใกล้ลูกที่สุด ถ้าใกล้กว่ารัศมีก็เด้งกลับ
        if (Math.abs(b.x) < X - R && Math.abs(b.z) < Z - R) return;
        CUSHIONS.forEach(function (points) {
            for (let i = 0; i < 3; i++) {
                bounce(b, points[i], points[i + 1], events);
            }
        });
    });

    // 4) ลูกชนลูก: มวลเท่ากัน จึงแลกความเร็วในแนวที่ชนกัน
    for (let i = 0; i < live.length; i++) {
        for (let j = i + 1; j < live.length; j++) {
            collide(live[i], live[j], events);
        }
    }
    return events;
}

function bounce(b, p, q, events) {
    const ex = q[0] - p[0], ez = q[1] - p[1];
    let t = ((b.x - p[0]) * ex + (b.z - p[1]) * ez) / (ex * ex + ez * ez);
    t = Math.max(0, Math.min(1, t));
    const nx = b.x - (p[0] + ex * t), nz = b.z - (p[1] + ez * t);
    const d = Math.hypot(nx, nz);
    if (d >= R || d === 0) return;
    const ux = nx / d, uz = nz / d;
    b.x += ux * (R - d);
    b.z += uz * (R - d);
    const vn = b.vx * ux + b.vz * uz;
    if (vn < 0) {
        b.vx -= 1.78 * vn * ux;
        b.vz -= 1.78 * vn * uz;
        events.push({ type: "cushion", ball: b, speed: -vn });
    }
}

function collide(a, b, events) {
    if (a.potted || b.potted) return;
    const dx = b.x - a.x, dz = b.z - a.z;
    const d = Math.hypot(dx, dz);
    if (d >= 2 * R || d === 0) return;
    const nx = dx / d, nz = dz / d;
    const push = (2 * R - d) / 2;
    a.x -= nx * push; a.z -= nz * push;
    b.x += nx * push; b.z += nz * push;
    const vn = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
    if (vn <= 0) return;
    const j = vn * 0.97;
    a.vx -= j * nx; a.vz -= j * nz;
    b.vx += j * nx; b.vz += j * nz;
    events.push({ type: "hit", a: a, b: b, speed: vn });
}

// ลากเส้นจากลูกขาวไปทางทิศ (dx, dz) ว่าจะเจออะไรก่อน ใช้วาดเส้นเล็ง
function castAim(balls, dx, dz) {
    const cue = balls[0];
    let best = { t: Infinity, ball: null };
    balls.forEach(function (b) {
        if (b === cue || b.potted) return;
        const t = hitDistance(cue.x, cue.z, dx, dz, b);
        if (t < best.t) best = { t: t, ball: b };
    });
    const tx = dx ? ((X - R) * Math.sign(dx) - cue.x) / dx : Infinity;
    const tz = dz ? ((Z - R) * Math.sign(dz) - cue.z) / dz : Infinity;
    const wall = Math.max(0, Math.min(tx, tz));
    if (wall < best.t) best = { t: wall, ball: null };
    best.x = cue.x + dx * best.t;
    best.z = cue.z + dz * best.t;
    return best;
}

// ระยะที่ลูกวิ่งจากจุดหนึ่งตามทิศที่กำหนดก่อนแตะลูก b (ไม่แตะ = Infinity)
function hitDistance(x, z, dx, dz, b) {
    const rx = b.x - x, rz = b.z - z;
    const along = rx * dx + rz * dz;
    const off = rx * rx + rz * rz - along * along;
    const gap = 4 * R * R - off;
    if (along <= 0 || gap <= 0) return Infinity;
    return along - Math.sqrt(gap);
}

// หาช็อตที่ง่ายที่สุดของลูกเป้าหมาย: ลองทุกลูกกับทุกหลุม แล้วเลือกมุมบางน้อยที่สุด
function findShot(balls, targets) {
    const cue = balls[0];
    let best = null;
    targets.forEach(function (b) {
        POCKETS.forEach(function (p) {
            const px = p.x - b.x, pz = p.z - b.z, pd = Math.hypot(px, pz);
            const ux = px / pd, uz = pz / pd;
            // หลุมกลางต้องเข้ามุมไม่เฉียงเกินไป
            if (p.x === 0 && Math.abs(uz) < 0.62) return;
            // ลูกผี: ตำแหน่งที่ลูกขาวต้องไปอยู่ตอนชน
            const gx = b.x - ux * 2 * R - cue.x, gz = b.z - uz * 2 * R - cue.z;
            const gd = Math.hypot(gx, gz);
            const dx = gx / gd, dz = gz / gd;
            const cut = dx * ux + dz * uz;           // cos ของมุมบาง
            if (cut < 0.35) return;
            const blocked = balls.some(function (o) {
                if (o === cue || o === b || o.potted) return false;
                return hitDistance(cue.x, cue.z, dx, dz, o) < gd ||
                    hitDistance(b.x, b.z, ux, uz, o) < pd - 2 * R;
            });
            if (blocked) return;
            const score = cut * 2 - pd / 40 - gd / 60;
            if (!best || score > best.score) {
                const need = Math.sqrt(2 * FRICTION * pd) + 5;
                const speed = Math.sqrt(Math.pow(need / cut, 2) + 2 * FRICTION * gd);
                best = { score: score, dx: dx, dz: dz, speed: Math.min(60, speed), ball: b, pocket: p };
            }
        });
    });
    return best;
}

// หาที่ว่างสำหรับวางลูกคืน เริ่มจากจุดที่อยากได้แล้วขยับทีละนิด
function freeSpot(balls, self, x, z, stepX) {
    while (balls.some(function (o) {
        return o !== self && !o.potted && Math.hypot(o.x - x, o.z - z) < 2 * R + 0.01;
    })) {
        x += stepX;
    }
    return [x, z];
}

if (typeof module !== "undefined") {
    module.exports = { TABLE, R, SPOTS, POCKETS, rackBalls, newBall, stepPhysics, isMoving, castAim, findShot, freeSpot, speedOf };
}
