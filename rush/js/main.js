// main.js: เชื่อมทุกอย่าง (เลื่อนหน้า -> บทเรียน -> ฟิสิกส์ -> มุมกล้อง -> วาดภาพ)

const $ = function (id) { return document.getElementById(id); };
const NAMES = { 1: "แดง", 2: "เหลือง", 3: "เขียว", 4: "น้ำตาล", 5: "น้ำเงิน", 6: "ชมพู", 7: "ดำ" };
const STEP = 1 / 600;

let view = null;
try {
    view = createView($("table"));
} catch (error) {
    // เครื่องที่ไม่มี WebGL ยังอ่านเนื้อหาได้ครบ
    document.body.classList.add("no-3d");
}

let balls = rackBalls();
let stage = "", stageTime = 0;
let shot = { angle: 0, speed: 20, tipX: 0, tipY: 0 };   // ไม้ที่กำลังจะแทง
let forecast = null;            // เส้นทางที่คำนวณไว้ล่วงหน้า
let phase = "aim";              // aim = เล็ง, strike = กำลังออกไม้, run = ลูกวิ่ง, done = หยุดแล้ว
let phaseTime = 0;
let first = null, potted = [], pocketCam = null;
let slow = 1, slowLeft = 0;     // ความเร็วเวลา: 1 = ปกติ
let wait = 0, demoOn = 1;
let camera = "auto";

function setPhase(name) {
    phase = name;
    phaseTime = 0;
}

function reset(newBalls) {
    balls = newBalls;
    first = pocketCam = null;
    potted = [];
    slow = 1;
    slowLeft = 0;
    setPhase("aim");
    if (view) {
        view.setBalls(balls);
        view.hideCue();
        view.clearPaths();
    }
}

function slowMotion(rate, seconds) {
    if (calm) return;
    slow = rate;
    slowLeft = seconds;
}

function strikeNow() {
    first = null;
    potted = [];
    setPhase("strike");
}

function aimAt(found) {
    shot = { angle: Math.atan2(found.dz, found.dx), speed: found.speed, tipX: 0, tipY: 0 };
}

function respot(b) {
    const cue = b.points === 0;
    const want = cue ? [BAULK - 1.2, 1.2] : SPOTS[b.points];
    const p = freeSpot(balls, b, want[0], want[1], cue ? -0.1 : 0.1);
    Object.assign(b, newBall(b.points, p[0], p[1]), { lift: 3 });
}

// ==================== บทเรียน ====================
const chosen = { tip: 0, cut: 2, side: 1 };   // ตัวเลือกที่เปิดอยู่ของแต่ละบท

function startLesson(name) {
    const lesson = LESSONS[name];
    const preset = lesson.presets[chosen[name]];
    const scene = lesson.setup(preset);
    shot = { angle: scene.angle, speed: scene.speed, tipX: preset.tipX || 0, tipY: preset.tipY || 0 };
    reset(scene.balls);
    wait = 2.2;

    // เส้นจางของตัวเลือกอื่น ไว้เทียบว่าต่างกันแค่ไหน
    if (view && name !== "cut") {
        lesson.presets.forEach(function (p, i) {
            if (i === chosen[name]) return;
            const other = predict(balls, Object.assign({}, shot, { tipX: p.tipX, tipY: p.tipY }), STEP);
            view.showPath("other" + i, other.cue, "#ffffff", 0.16, 0.12);
        });
    }
    drawForecast();
    drawDial(name);
    document.querySelectorAll('[data-lesson="' + name + '"] button').forEach(function (b, i) {
        b.setAttribute("aria-pressed", i === chosen[name]);
    });
    $(name + "-text").textContent = preset.text;
}

// สร้างปุ่มตัวเลือกจากข้อมูลใน lessons.js
document.querySelectorAll("[data-lesson]").forEach(function (box) {
    const name = box.dataset.lesson;
    LESSONS[name].presets.forEach(function (preset, i) {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = preset.name;
        b.addEventListener("click", function () {
            chosen[name] = i;
            startLesson(name);
        });
        box.appendChild(b);
    });
});
document.querySelectorAll("[data-again]").forEach(function (b) {
    b.addEventListener("click", function () {
        startLesson(b.dataset.again);
        wait = 0.2;
    });
});

// คำนวณเส้นทางแล้ววาด: ขาว = ลูกขาว, เหลือง = ลูกเป้าหมาย
function drawForecast() {
    forecast = predict(balls, shot, STEP);
    if (!view) return;
    view.showPath("cue", forecast.cue, "#ffffff", 0.85, 0.13);
    view.showPath("object", forecast.object, "#ffcf33", 0.95, 0.13);
    view.showRing("ghost", forecast.hit);
    view.showRing("stop", forecast.cuePotted ? null : forecast.cue[forecast.cue.length - 1]);
}

// จุดแดงบนรูปลูกขาว บอกว่าหัวไม้แตะตรงไหน
function drawDial(name) {
    const dot = document.querySelector("#" + name + "-dial i");
    if (!dot) return;
    dot.style.left = 50 + shot.tipX * 50 + "%";
    dot.style.top = 50 - shot.tipY * 50 + "%";
}

// ==================== โต๊ะฝึก ====================
let drill = Object.keys(DRILLS)[0];
let saved = null;       // ตำแหน่งลูกก่อนแทง ใช้ตอนกดย้อนกลับ

function startLab() {
    const d = DRILLS[drill];
    reset([newBall(0, d[0][0], d[0][1]), newBall(d[2], d[1][0], d[1][1])]);
    helpAim();
    document.querySelectorAll("#drills button").forEach(function (b) {
        b.setAttribute("aria-pressed", b.textContent === drill);
    });
}

function helpAim() {
    if (phase !== "aim") return;
    const found = findShot(balls, balls.slice(1));
    if (found) {
        const tipX = shot.tipX, tipY = shot.tipY;
        aimAt(found);
        shot.tipX = tipX;
        shot.tipY = tipY;
        $("power").value = Math.round(shot.speed);
    }
    updateLab();
    if (!found) $("lab-text").textContent = "ตำแหน่งนี้ไม่มีมุมตบตรงๆ ลองย้ายลูก หรือเล็งชิ่งดู";
}

function updateLab() {
    shot.speed = Number($("power").value);
    drawForecast();
    drawDial("lab");
    $("lab-text").textContent = describe();
    $("lab-fire").disabled = $("lab-help").disabled = phase !== "aim";
}

// แปลงผลคำนวณเป็นคำอธิบายภาษาคน
function describe() {
    const f = forecast;
    if (!f.ball) return "ไม้นี้ไม่โดนลูกเป้าหมาย" + (f.cuePotted ? " และลูกขาวลงหลุม" : "");
    const thick = 1 - Math.sin(f.cut * Math.PI / 180);
    const size = thick > 0.92 ? "เกือบเต็มลูก" : thick > 0.62 ? "ราว ¾ ลูก" : thick > 0.37 ? "ราวครึ่งลูก" : thick > 0.15 ? "ราว ¼ ลูก" : "บางเฉียบ";
    const end = f.cue[f.cue.length - 1];
    const along = (end[0] - f.hit[0]) * Math.cos(shot.angle) + (end[1] - f.hit[1]) * Math.sin(shot.angle);
    const move = f.cuePotted ? "ระวัง ลูกขาวลงหลุม" : along < -0.8 && f.cut < 12 ? "ลูกขาวถอยกลับ" : Math.hypot(end[0] - f.hit[0], end[1] - f.hit[1]) < 1 ? "ลูกขาวหยุดแถวจุดชน" : "ลูกขาววิ่งต่อไปที่วงกลม";
    return "โดน" + size + " แยก " + Math.round(f.cut) + "° " + (f.objectPotted ? "ลูกลงหลุม " : "ลูกไม่ลง ") + move;
}

function restoreLab() {
    if (!saved) return startLab();
    reset(saved.map(function (b) { return Object.assign({}, b); }));
    updateLab();
}

Object.keys(DRILLS).forEach(function (name) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = name;
    b.addEventListener("click", function () {
        drill = name;
        startLab();
    });
    $("drills").appendChild(b);
});
$("power").addEventListener("input", function () { if (phase === "aim") updateLab(); });
$("lab-help").addEventListener("click", helpAim);
$("lab-back").addEventListener("click", restoreLab);
$("lab-fire").addEventListener("click", function () {
    if (phase !== "aim") return;
    saved = balls.map(function (b) { return Object.assign({}, b); });
    strikeNow();
    $("lab-fire").disabled = $("lab-help").disabled = true;
});
[["left", -1], ["right", 1]].forEach(function (pair) {
    $(pair[0]).addEventListener("click", function () { turnCue(pair[1] * 0.005); });
});

function turnCue(amount) {
    if (phase !== "aim") return;
    shot.angle += amount;
    updateLab();
}

// เลือกจุดแทงบนรูปลูกขาวด้วยการแตะหรือลาก
const dial = $("lab-dial");
function pickTip(e) {
    if (phase !== "aim") return;
    const box = dial.getBoundingClientRect();
    let x = (e.clientX - box.left) / box.width * 2 - 1;
    let y = 1 - (e.clientY - box.top) / box.height * 2;
    const far = Math.hypot(x, y);
    if (far > MAX_TIP) {
        x *= MAX_TIP / far;
        y *= MAX_TIP / far;
    }
    shot.tipX = x;
    shot.tipY = y;
    updateLab();
}
dial.addEventListener("pointerdown", function (e) {
    dial.setPointerCapture(e.pointerId);
    pickTip(e);
});
dial.addEventListener("pointermove", function (e) { if (e.buttons) pickTip(e); });
dial.addEventListener("keydown", function (e) {
    const move = { ArrowLeft: [-0.05, 0], ArrowRight: [0.05, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] }[e.key];
    if (!move || phase !== "aim") return;
    e.preventDefault();
    const x = shot.tipX + move[0], y = shot.tipY + move[1];
    if (Math.hypot(x, y) > MAX_TIP) return;
    shot.tipX = x;
    shot.tipY = y;
    updateLab();
});

// ลากลูกเพื่อย้าย ลากที่ว่างเพื่อหมุนไม้
const pad = $("pad");
let drag = null;

function ballUnder(x, y) {
    const p = view && view.pointOnTable(x, y);
    if (!p) return null;
    return balls.find(function (b) { return !b.potted && Math.hypot(b.x - p.x, b.z - p.z) < 0.9; }) || null;
}
// บนมือถือ: ถ้านิ้วอยู่บนลูกให้ย้ายลูก ไม่ใช่เลื่อนหน้า
pad.addEventListener("touchstart", function (e) {
    if (phase === "aim" && ballUnder(e.touches[0].clientX, e.touches[0].clientY)) e.preventDefault();
}, { passive: false });
pad.addEventListener("pointerdown", function (e) {
    if (phase !== "aim") return;
    drag = { x: e.clientX, ball: ballUnder(e.clientX, e.clientY) };
    pad.setPointerCapture(e.pointerId);
});
pad.addEventListener("pointermove", function (e) {
    if (!drag) {
        pad.style.cursor = phase === "aim" && ballUnder(e.clientX, e.clientY) ? "move" : "grab";
        return;
    }
    if (phase !== "aim") return;
    if (!drag.ball) {
        turnCue((e.clientX - drag.x) * 0.0022);
        drag.x = e.clientX;
        return;
    }
    const p = view.pointOnTable(e.clientX, e.clientY);
    if (!p) return;
    const x = Math.max(-X + R, Math.min(X - R, p.x)), z = Math.max(-Z + R, Math.min(Z - R, p.z));
    const free = balls.every(function (b) { return b === drag.ball || b.potted || Math.hypot(b.x - x, b.z - z) > 2 * R + 0.02; });
    if (!free) return;
    drag.ball.x = x;
    drag.ball.z = z;
    drag.moved = true;
    updateLab();
});
["pointerup", "pointercancel"].forEach(function (type) {
    pad.addEventListener(type, function () {
        // ย้ายลูกเสร็จ เล็งให้ใหม่เลย จะได้เห็นมุมของตำแหน่งนั้นทันที
        const moved = drag && drag.moved;
        drag = null;
        if (moved) helpAim();
    });
});

// ==================== ฉากสาธิต (หน้าแรกและกติกา) ====================
function colors() {
    return [2, 3, 4, 5, 6, 7].map(function (p) { return newBall(p, SPOTS[p][0], SPOTS[p][1]); });
}

const demos = {
    hero: function () { reset(rackBalls()); demoOn = 0; wait = 1.6; },
    balls: function () { reset(rackBalls()); },
    map: function () { reset(rackBalls()); },
    red: function () { reset([newBall(0, 4, 0.2), newBall(1, 12, -5), newBall(1, 10.6, 1.6), newBall(1, 13, 2.4)].concat(colors())); wait = 1.2; },
    color: function () { reset([newBall(0, 12.5, -4.5), newBall(1, 11.4, 3)].concat(colors())); wait = 1.2; },
    order: function () { reset([newBall(0, -5, -1)].concat(colors())); demoOn = 2; wait = 1.2; },
    foul: function () { reset([newBall(0, 9, 4.6), newBall(1, 3, 2), newBall(1, 5, -4)].concat(colors())); wait = 1.2; },
    tip: function () { startLesson("tip"); },
    cut: function () { startLesson("cut"); },
    side: function () { startLesson("side"); },
    lab: function () {
        shot.tipX = shot.tipY = 0;
        startLab();
    }
};

// เลือกไม้ถัดไปของฉากสาธิต ถ้าไม่มีให้เล่นแล้วก็ตั้งลูกใหม่
function playDemo() {
    const alive = function (p) { return balls.filter(function (b) { return !b.potted && b.points === p; }); };
    let targets = [];
    if (stage === "hero") {
        if (demoOn === 0) {
            demoOn = 1;
            shot = { angle: -0.17, speed: 60, tipX: 0, tipY: 0.1 };
            return strikeNow();
        }
        targets = demoOn === 1 ? alive(1) : balls.filter(function (b) { return !b.potted && b.points > 1; });
    }
    if (stage === "red" && !potted.length) targets = [balls[1]];
    if (stage === "color" && !potted.length) targets = alive(7);
    if (stage === "order") targets = alive(demoOn);
    if (stage === "foul" && !potted.length) {
        const p = POCKETS[5];
        shot = { angle: Math.atan2(p.z - balls[0].z, p.x - balls[0].x), speed: 16, tipX: 0, tipY: 0 };
        return strikeNow();
    }
    const found = findShot(balls, targets);
    if (!found) return demos[stage]();
    aimAt(found);
    strikeNow();
}

function demoFinished() {
    wait = 1;
    setPhase("aim");
    if (stage === "hero") {
        demoOn = demoOn === 1 && potted.some(function (b) { return b.points > 0; }) ? 2 : 1;
        potted.filter(function (b) { return b.points !== 1; }).forEach(respot);
    }
    if (stage === "color") {
        potted.filter(function (b) { return b.points > 1; }).forEach(respot);
        wait = 2.2;
    }
    if (stage === "order") {
        if (potted.some(function (b) { return b.points === demoOn; })) demoOn++;
        potted.filter(function (b) { return b.points === 0 || b.points > demoOn; }).forEach(respot);
    }
}

// ==================== มุมกล้อง ====================
const CAMERAS = { auto: "อัตโนมัติ", back: "หลังไม้", close: "ติดลูกขาว", side: "ด้านข้าง", top: "มุมบน" };
let picked = 7;

function isLesson() {
    return stage in LESSONS || stage === "lab";
}

function lessonCamera() {
    const cue = balls[0], dx = Math.cos(shot.angle), dz = Math.sin(shot.angle);
    const lab = stage === "lab";
    const place = { sx: lab ? 0 : 0.18, syTall: lab ? 0.1 : 0.2, sy: lab ? 0.08 : 0 };
    const hit = forecast && forecast.hit || [0, -Z + 2];

    // อัตโนมัติ: เล็งจากหลังไม้ ตามติดลูกตอนวิ่ง แล้วถอยขึ้นไปดูผลลัพธ์จากด้านบน
    let mode = camera;
    if (mode === "auto") {
        if (phase === "aim") mode = !lab && phaseTime > 1.1 && stage !== "cut" ? "close" : "back";
        else if (phase === "strike" || (phase === "run" && !first && stage !== "side")) mode = stage === "cut" ? "back" : "close";
        else mode = "high";
    }
    let s;
    if (mode === "back") {
        s = { pos: [cue.x - dx * 6.5, 2.3, cue.z - dz * 6.5], look: [cue.x + dx * 4, 0.2, cue.z + dz * 4], tall: 1.2, speed: 4 };
    } else if (mode === "close") {
        // มองจากข้างหลังเยื้องขวา เห็นจุดที่หัวไม้แตะและทิศที่ลูกหมุน
        s = { pos: [cue.x - dx * 1.7 - dz * 1.9, 0.95, cue.z - dz * 1.7 + dx * 1.9], look: [cue.x + dx * 0.3, 0.3, cue.z + dz * 0.3], tall: 1.3, speed: 7 };
        if (!lab) place.sx = 0.25;
    } else if (mode === "side") {
        s = { pos: [hit[0] - dz * 13, 4.5, hit[1] + dx * 13], look: [hit[0], 0, hit[1]], tall: 1.3, speed: 3 };
    } else if (mode === "top" && lab) {
        s = view.topShot();
        s.pos[1] *= 1.15;
    } else {
        const h = mode === "top" ? 27 : 21;
        s = { pos: [hit[0] - dx * (mode === "top" ? 2 : 9), h, hit[1] - dz * (mode === "top" ? 2 : 9)], look: [hit[0], 0, hit[1]], tall: 1.35, speed: 2.6 };
    }
    return Object.assign(s, place, mode === "top" && lab ? { sy: 0.08 } : {});
}

function cameraShot(time) {
    if (isLesson()) return lessonCamera();
    const drift = calm ? 0 : Math.sin(time * 0.35);
    if (pocketCam) {
        const p = pocketCam.pocket, sx = p.x ? -Math.sign(p.x) : 0.25, sz = -Math.sign(p.z);
        return { pos: [p.x + sx * 5, 3.4, p.z + sz * 5], look: [p.x, 0, p.z], sx: 0.18, syTall: 0.15, tall: 1.2, speed: 6 };
    }
    if (stage === "balls") {
        const b = balls.find(function (x) { return x.points === picked; });
        const a = (picked === 1 ? 2.75 : picked === 7 ? 0.5 : 2.3) + (calm ? 0 : stageTime * 0.12);
        const far = picked === 1 ? 5 : 2.6;
        return { pos: [b.x + Math.cos(a) * far, far * 0.33, b.z + Math.sin(a) * far], look: [b.x, 0.24, b.z], sx: 0.2, syTall: 0.2, tall: 1.35, speed: 3 };
    }
    if (stage === "map") {
        const top = view.topShot();
        top.pos[1] *= 1.5;
        return Object.assign(top, { sx: 0.2, sy: 0, syTall: 0.2 });
    }
    if (stage === "red") return { pos: [-1 + drift, 5, 8], look: [12, 0, -4], sx: 0.14, syTall: 0.18, tall: 1.3 };
    if (stage === "color") return { pos: [6, 5.5 + drift * 0.6, -11], look: [15, 0, 2], sx: 0.16, syTall: 0.18, tall: 1.3 };
    if (stage === "order") return { pos: [-27, 13, 5 + drift * 4], look: [0, 0, 0], sx: 0.16, syTall: 0.2, tall: 1.4 };
    if (stage === "foul") return { pos: [6, 3, -3 + drift], look: [16, 0, 7.5], sx: 0.18, syTall: 0.18, tall: 1.2 };
    const a = calm ? 2.6 : 2.6 + time * 0.07;
    return { pos: [Math.cos(a) * 27, 8.5 + drift * 2, Math.sin(a) * 21], look: [3, 0, 0], sx: 0.17, syTall: 0.2, tall: 1.55 };
}

Object.keys(CAMERAS).forEach(function (key) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = CAMERAS[key];
    b.setAttribute("aria-pressed", key === camera);
    b.addEventListener("click", function () {
        camera = key;
        $("cams").querySelectorAll("button").forEach(function (x) { x.setAttribute("aria-pressed", x === b); });
    });
    $("cams").appendChild(b);
});

// ==================== ลูปหลัก: ทำงานทุกเฟรม ====================
let last = 0, left = 0;
let frames = 0, slowFrames = 0;

function simulate(dt) {
    if (phase === "strike" && phaseTime > 0.55) {
        strikeBall(balls[0], Math.cos(shot.angle), Math.sin(shot.angle), shot.speed, shot.tipX, shot.tipY);
        playTone(900, 0.05, shot.speed / 90, "triangle");
        setPhase("run");
        if (isLesson()) slowMotion(0.13, stage === "cut" ? 0.4 : 1.6);   // ให้เห็นลูกหมุนชัดๆ
    }
    if (phase !== "run") return;
    left += dt;
    while (left >= STEP) {
        left -= STEP;
        stepPhysics(balls, STEP).forEach(onPhysics);
    }
    if (!isMoving(balls)) {
        left = 0;
        if (isLesson()) {
            setPhase("done");
            wait = 2.5;
        } else {
            demoFinished();
        }
    }
}

function onPhysics(e) {
    playEvent(e);
    if (e.type === "hit" && !first) {
        first = e.a.points === 0 ? e.b : e.a;
        if (e.speed > 38) slowMotion(0.1, 1.5);
        else if (isLesson()) slowMotion(0.15, 1.1);
    }
    if (e.type === "cushion" && stage === "side" && !first) {
        first = e.ball;
        slowMotion(0.15, 1.1);
    }
    if (e.type === "pot") {
        potted.push(e.ball);
        if (!isLesson()) {
            slowMotion(0.35, 0.7);
            pocketCam = { pocket: e.pocket, left: 1.3 };
        }
    }
}

function frame(ms) {
    const time = ms / 1000;
    const dt = Math.min(0.05, time - last);
    last = time;
    stageTime += dt;
    phaseTime += dt;

    // เช็กความลื่นทุก 90 เฟรม ถ้าเกินครึ่งช้ากว่า 35 fps ให้ลดคุณภาพภาพ
    if (dt > 0.028) slowFrames++;
    if (++frames === 90) {
        if (slowFrames > 45) view.lowerQuality();
        frames = slowFrames = 0;
    }

    slowLeft -= dt;
    if (slowLeft <= 0) slow += (1 - slow) * Math.min(1, dt * 5);
    if (pocketCam && (pocketCam.left -= dt) < 0) pocketCam = null;

    // ถึงเวลาแทงเองหรือเริ่มรอบใหม่ (โต๊ะฝึกรอผู้ใช้กดเอง)
    wait -= dt;
    if (wait < 0) {
        if (stage in LESSONS) {
            if (phase === "aim") strikeNow();
            else if (phase === "done") startLesson(stage);
        } else if (stage === "lab") {
            if (phase === "done") restoreLab();
        } else if (phase === "aim" && stage && stage !== "balls" && stage !== "map") {
            playDemo();
        }
    }
    simulate(dt * slow);

    // ไม้คิว: ดึงถอยแล้วพุ่งเข้าหาลูก
    const dx = Math.cos(shot.angle), dz = Math.sin(shot.angle);
    if (phase === "strike") {
        const t = Math.min(1, phaseTime / 0.55), size = 0.4 + shot.speed / 30;
        const pull = t < 0.75 ? Math.sin(t / 0.75 * Math.PI / 2) * size : (1 - t) * 4 * size;
        view.showCue(balls[0], dx, dz, pull, shot.tipX, shot.tipY);
        if (!isLesson()) view.showAim(balls, dx, dz);
    } else if (phase === "aim" && isLesson()) {
        view.showCue(balls[0], dx, dz, 0.06, shot.tipX, shot.tipY);
    } else {
        view.hideCue();
    }

    view.syncBalls(balls, dt * slow);
    const cam = cameraShot(time);
    view.moveCamera(cam, dt, cam.speed);
    view.render(time);
    requestAnimationFrame(frame);
}

// ==================== เลื่อนหน้าแล้วเปลี่ยนฉาก ====================
const stages = document.querySelectorAll("[data-stage]");

const watcher = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        stages.forEach(function (s) { s.classList.toggle("active", s === entry.target); });
        document.querySelectorAll(".nav-links a").forEach(function (a) {
            a.classList.toggle("here", a.hash === "#" + entry.target.dataset.nav);
        });
        const next = entry.target.dataset.stage;
        if (next === stage) return;
        stage = next;
        stageTime = 0;
        document.body.classList.toggle("in-lesson", isLesson());
        demos[stage]();
    });
}, { rootMargin: "-50% 0px -50% 0px" });   // นับเฉพาะส่วนที่อยู่กลางจอ
stages.forEach(function (s) { watcher.observe(s); });

// ==================== ส่วนลูกและแต้ม ====================
const BALL_TEXT = {
    1: "มี 15 ลูก ต้องตบแดงให้ลงก่อน ถึงจะได้สิทธิ์เล่นลูกสี",
    2: "อยู่ฝั่งขวาของตัว D เป็นสีแรกที่ต้องเก็บหลังแดงหมดโต๊ะ",
    3: "อยู่ฝั่งซ้ายของตัว D ตรงข้ามกับลูกเหลือง",
    4: "อยู่กลางเส้นเมือง ระหว่างเขียวกับเหลือง",
    5: "อยู่กลางโต๊ะพอดี ตบเข้าหลุมกลางได้ทั้งสองฝั่ง",
    6: "อยู่หน้ากองแดง ถ้าเปิดทางได้จะลงได้หลายหลุม",
    7: "แต้มสูงสุดในเกม ถ้าตบแดงสลับดำครบ 15 รอบ แล้วเก็บสีที่เหลือครบ จะได้ 147 แต้ม"
};

function pickBall(points) {
    picked = points;
    stageTime = 0;
    document.querySelectorAll("#picker button").forEach(function (b, i) {
        b.setAttribute("aria-pressed", i + 1 === points);
    });
    $("ball-points").textContent = points;
    $("ball-name").textContent = "ลูก" + NAMES[points];
    $("ball-text").textContent = BALL_TEXT[points];
}

[1, 2, 3, 4, 5, 6, 7].forEach(function (points) {
    const b = document.createElement("button");
    b.type = "button";
    b.style.background = "radial-gradient(circle at 35% 28%, #ffffffcc 0 6%, transparent 22%), " + COLORS[points];
    b.setAttribute("aria-label", "ลูก" + NAMES[points] + " " + points + " แต้ม");
    b.addEventListener("click", function () { pickBall(points); });
    $("picker").appendChild(b);
});
pickBall(7);

$("sound").addEventListener("click", function () {
    sound.on = !sound.on;
    $("sound").textContent = sound.on ? "ปิดเสียง" : "เปิดเสียง";
});

if (view) {
    view.setBalls(balls);
    requestAnimationFrame(frame);
}
