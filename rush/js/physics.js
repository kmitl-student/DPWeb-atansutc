// physics.js: ฟิสิกส์ของลูกบนโต๊ะ (ไม่ยุ่งกับกราฟิกเลย)
// หน่วยความยาว 1 = 10 ซม. แกน x ตามยาวโต๊ะ แกน z ตามขวาง

const TABLE = { L: 35.7, W: 17.8 };   // พื้นที่เล่น
const R = 0.2625;                     // รัศมีลูก
const FRICTION = 2.6;                 // ความหน่วงตอนลูกกลิ้ง
const SLIDE = 19.6;                   // ความหน่วงตอนลูกไถลบนผ้า (แรงกว่ากลิ้งมาก)
const MAX_TIP = 0.5;                  // แทงห่างจากกลางลูกได้ไม่เกินครึ่งรัศมี ไม่งั้นไม้ลื่น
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
    // vx, vz = ความเร็วของลูก
    // sx, sz = ความเร็วการกลิ้งที่ผิวลูก (กลิ้งพอดี = เท่ากับ vx, vz)
    // side   = การหมุนรอบแกนตั้ง หรือที่เรียกว่าไซด์
    return { points: points, x: x, z: z, vx: 0, vz: 0, sx: 0, sz: 0, side: 0, potted: false };
}

// แทงลูกขาว: tipX = จุดแทงซ้าย(-)/ขวา(+), tipY = ล่าง(-)/บน(+) หน่วยเป็นเท่าของรัศมี
// ค่า 2.5 มาจากโมเมนต์ความเฉื่อยของทรงกลมตัน (2/5 m r^2)
function strikeBall(b, dx, dz, speed, tipX, tipY) {
    b.vx = dx * speed;
    b.vz = dz * speed;
    b.sx = 2.5 * tipY * b.vx;
    b.sz = 2.5 * tipY * b.vz;
    b.side = 2.5 * tipX * speed;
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
    return balls.some(function (b) { return !b.potted && (speedOf(b) > 0 || b.sx !== 0 || b.sz !== 0); });
}

// คำนวณการเคลื่อนที่ 1 ก้าวเล็กๆ แล้วคืนรายการเหตุการณ์ที่เกิดขึ้น
function stepPhysics(balls, dt) {
    const events = [];
    const live = balls.filter(function (b) { return !b.potted; });

    live.forEach(function (b) {
        // 1) เคลื่อนที่ แล้วคิดแรงเสียดทานกับผ้า
        const speed = speedOf(b);
        if (speed === 0 && b.sx === 0 && b.sz === 0) return;
        b.x += b.vx * dt;
        b.z += b.vz * dt;
        rubCloth(b, dt);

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

// ถ้าความเร็วลูกกับความเร็วการกลิ้งไม่เท่ากัน แปลว่าลูกกำลังไถล
// ผ้าจะดึงสองค่านี้เข้าหากัน นี่คือเหตุผลที่ลูกตามวิ่งต่อและลูกดึงถอยกลับ
function rubCloth(b, dt) {
    const ux = b.vx - b.sx, uz = b.vz - b.sz;
    const slip = Math.hypot(ux, uz);
    const change = 3.5 * SLIDE * dt;
    if (slip > change) {
        b.vx -= ux / slip * SLIDE * dt;
        b.vz -= uz / slip * SLIDE * dt;
        b.sx += ux / slip * 2.5 * SLIDE * dt;
        b.sz += uz / slip * 2.5 * SLIDE * dt;
    } else {
        // เลิกไถลแล้ว: กลิ้งตามปกติและค่อยๆ ช้าลง
        b.vx -= ux * 2 / 7;
        b.vz -= uz * 2 / 7;
        const v = speedOf(b);
        const k = v ? Math.max(0, v - FRICTION * dt) / v : 0;
        b.vx *= k;
        b.vz *= k;
        b.sx = b.vx;
        b.sz = b.vz;
    }
    b.side -= Math.sign(b.side) * Math.min(Math.abs(b.side), 4 * dt);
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
        // การกลิ้งเข้าหาขอบกลับทิศบางส่วน
        const sn = b.sx * ux + b.sz * uz;
        if (sn < 0) {
            b.sx -= 1.6 * sn * ux;
            b.sz -= 1.6 * sn * uz;
        }
        // ไซด์: ผิวลูกถูกับขอบ จึงผลักลูกออกข้าง มุมออกเลยเปลี่ยน
        const tx = -uz, tz = ux;
        const slip = b.vx * tx + b.vz * tz + b.side;
        const grip = 0.25 * 1.78 * -vn;
        const push = Math.max(-grip, Math.min(grip, slip * 2 / 7));
        b.vx -= push * tx;
        b.vz -= push * tz;
        b.side -= 2.5 * push;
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
                // ลูกที่เริ่มจากไถลจะเหลือความเร็ว 5/7 เมื่อกลิ้ง จึงคูณ 1.4 เผื่อไว้
                const need = 1.4 * Math.sqrt(2 * FRICTION * pd) + 4;
                const speed = 1.4 * Math.sqrt(Math.pow(need / cut, 2) + 2 * FRICTION * gd);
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

// ลองแทงบนโต๊ะจำลองเพื่อหาเส้นทางล่วงหน้า ใช้วาดเส้นให้ดูก่อนแทงจริง
// shot = { angle, speed, tipX, tipY }
function predict(balls, shot, step) {
    const copy = balls.map(function (b) { return Object.assign({}, b); });
    const cue = copy[0];
    const result = { cue: [[cue.x, cue.z]], object: [], ball: null, hit: null, objectPotted: false, cuePotted: false };
    strikeBall(cue, Math.cos(shot.angle), Math.sin(shot.angle), shot.speed, shot.tipX, shot.tipY);
    let target = null;
    for (let i = 1; i < 9 / step && isMoving(copy); i++) {
        stepPhysics(copy, step).forEach(function (e) {
            if (e.type === "hit" && !target) {
                target = e.a === cue ? e.b : e.a;
                result.ball = balls[copy.indexOf(target)];
                result.hit = [cue.x, cue.z];
                // มุมแยก: ทิศของลูกเป้าหมายเทียบกับแนวแทง
                const d = Math.atan2(target.vz, target.vx) - shot.angle;
                result.cut = Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * 180 / Math.PI;
                result.cue.push([cue.x, cue.z]);
                result.object.push([target.x, target.z]);
            }
        });
        if (i % 12 === 0) {
            if (!cue.potted) result.cue.push([cue.x, cue.z]);
            if (target && !target.potted) result.object.push([target.x, target.z]);
        }
    }
    result.cue.push([cue.x, cue.z]);
    if (target) result.object.push([target.x, target.z]);
    result.cuePotted = cue.potted;
    result.objectPotted = Boolean(target && target.potted);
    return result;
}

if (typeof module !== "undefined") {
    module.exports = { strikeBall, predict, MAX_TIP, TABLE, R, SPOTS, POCKETS, rackBalls, newBall, stepPhysics, isMoving, castAim, findShot, freeSpot, speedOf };
}
