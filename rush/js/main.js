// main.js: เชื่อมทุกอย่างเข้าด้วยกัน (เลื่อนหน้า -> มุมกล้อง -> ฟิสิกส์ -> วาดภาพ)

const $ = function (id) { return document.getElementById(id); };

let view = null;
try {
    view = createView($("table"));
} catch (error) {
    // เครื่องที่ไม่มี WebGL ยังอ่านเนื้อหาได้ครบ
    document.body.classList.add("no-3d");
}

let balls = rackBalls();
let stage = "";            // ส่วนของหน้าที่กำลังดูอยู่
let stageTime = 0;         // อยู่ส่วนนี้มานานกี่วินาที
let slow = 1, slowLeft = 0;   // ความเร็วเวลา: 1 = ปกติ, 0.12 = สโลว์
let strike = null;         // ไม้ที่กำลังออก
let pocketCam = null;      // กล้องซูมหลุมตอนลูกลง
let first = null, potted = [];
let wait = 0;              // เวลาพักก่อนช็อตถัดไปของช่วงสาธิต
let demoOn = 1;

function reset(newBalls) {
    balls = newBalls;
    strike = pocketCam = first = null;
    potted = [];
    slow = 1;
    slowLeft = 0;
    if (view) {
        view.setBalls(balls);
        view.hideCue();
    }
}

function slowMotion(rate, seconds) {
    if (calm) return;
    slow = rate;
    slowLeft = seconds;
}

function shoot(dx, dz, speed) {
    first = null;
    potted = [];
    strike = { dx: dx, dz: dz, speed: speed, t: 0 };
}

function respot(b) {
    const cue = b.points === 0;
    const want = cue ? [BAULK - 1.2, 1.2] : SPOTS[b.points];
    const p = freeSpot(balls, b, want[0], want[1], cue ? -0.1 : 0.1);
    b.x = p[0];
    b.z = p[1];
    b.vx = b.vz = 0;
    b.potted = false;
    b.lift = 3;
}

// ---------- ช่วงสาธิต: คอมพิวเตอร์เล่นให้ดูตามหัวข้อ ----------
const demos = {
    hero: function () {
        reset(rackBalls());
        demoOn = 1;
        wait = 1.6;
    },
    balls: function () {
        reset(rackBalls());
    },
    map: function () {
        reset(rackBalls());
    },
    red: function () {
        reset([newBall(0, 4, 0.2), newBall(1, 12, -5), newBall(1, 10.6, 1.6), newBall(1, 13, 2.4)].concat(colors()));
        wait = 1.2;
    },
    color: function () {
        reset([newBall(0, 12.5, -4.5), newBall(1, 11.4, 3)].concat(colors()));
        wait = 1.2;
    },
    order: function () {
        reset([newBall(0, -5, -1)].concat(colors()));
        demoOn = 2;
        wait = 1.2;
    },
    foul: function () {
        reset([newBall(0, 9, 4.6), newBall(1, 3, 2), newBall(1, 5, -4)].concat(colors()));
        wait = 1.2;
    },
    play: function () {
        startMatch();
    }
};

function colors() {
    return [2, 3, 4, 5, 6, 7].map(function (p) { return newBall(p, SPOTS[p][0], SPOTS[p][1]); });
}

function playDemo() {
    const alive = function (p) { return balls.filter(function (b) { return !b.potted && b.points === p; }); };
    if (stage === "hero") {
        if (first === null && !potted.length && balls.length === 22 && !balls.broken) {
            balls.broken = true;
            shoot(Math.cos(0.17), -Math.sin(0.17), 60);
            return;
        }
        const reds = alive(1);
        if (demoOn === 1 && !reds.length) return demos.hero();
        const targets = demoOn === 1 ? reds : balls.filter(function (b) { return !b.potted && b.points > 1; });
        const shot = findShot(balls, targets);
        if (!shot) return demos.hero();
        shoot(shot.dx, shot.dz, shot.speed);
    } else if (stage === "red" || stage === "color") {
        if (potted.length) return demos[stage]();
        const target = stage === "red" ? balls[1] : balls.find(function (b) { return b.points === 7; });
        const shot = findShot(balls, [target]);
        shoot(shot.dx, shot.dz, shot.speed);
    } else if (stage === "order") {
        if (demoOn > 7) return demos.order();
        const shot = findShot(balls, alive(demoOn));
        if (!shot) return demos.order();
        shoot(shot.dx, shot.dz, shot.speed);
    } else if (stage === "foul") {
        if (potted.length) return demos.foul();
        const p = POCKETS[5], dx = p.x - balls[0].x, dz = p.z - balls[0].z, d = Math.hypot(dx, dz);
        shoot(dx / d, dz / d, 15);
    }
}

function demoFinished() {
    wait = 1;
    if (stage === "hero") {
        const ok = potted.some(function (b) { return b.points > 0; });
        demoOn = demoOn === 1 && ok ? "color" : 1;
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

// ---------- โหมดเล่นเอง ----------
let match = newMatch();
let angle = 0;
let camMode = 0;
const CAMERAS = ["หลังไม้คิว", "มุมบน", "ทีวี", "ตามลูกขาว"];

function startMatch() {
    match = newMatch();
    $("power").value = 96;
    angle = -0.17;
    reset(rackBalls());
    updateHud();
}

function canAim() {
    return stage === "play" && !match.over && !strike && !isMoving(balls);
}

function fire() {
    if (!canAim()) return;
    shoot(Math.cos(angle), Math.sin(angle), 6 + 0.56 * $("power").value);
    match.message = "";
    updateHud();
}

function assist() {
    if (!canAim()) return;
    const shot = findShot(balls, legalBalls(match, balls));
    if (shot) {
        angle = Math.atan2(shot.dz, shot.dx);
        $("power").value = Math.round((shot.speed - 6) / 0.56);
        match.message = "เล็ง" + NAMES[shot.ball.points] + "ให้แล้ว กดแทงได้เลย";
    } else {
        match.message = "ไม่มีช็อตตรงๆ ลองชิ่งดู";
    }
    updateHud();
}

function matchFinished() {
    scoreShot(match, balls, first, potted).forEach(respot);
    if (match.over) saveBest(match.score);
    potted = [];
    first = null;
    $("power").value = 45;
    // หันไม้ไปหาลูกเป้าหมายที่ใกล้ที่สุด จะได้ไม่ต้องหมุนหาเอง
    const cue = balls[0];
    const near = legalBalls(match, balls).sort(function (a, b) {
        return Math.hypot(a.x - cue.x, a.z - cue.z) - Math.hypot(b.x - cue.x, b.z - cue.z);
    })[0];
    if (near) angle = Math.atan2(near.z - cue.z, near.x - cue.x);
    updateHud();
}

function readBest() {
    try { return Number(localStorage.getItem("snooker-best")) || 0; } catch (e) { return 0; }
}

function saveBest(score) {
    try { if (score > readBest()) localStorage.setItem("snooker-best", score); } catch (e) { /* เล่นต่อได้แม้บันทึกไม่ได้ */ }
}

function updateHud() {
    $("score").textContent = match.score;
    $("streak").textContent = match.streak;
    $("best").textContent = Math.max(readBest(), match.score);
    $("lives").textContent = match.lives;
    $("message").textContent = match.message;
    $("on-ball").textContent = match.over ? "จบเกม" : match.on === "color" ? "สีอะไรก็ได้" : NAMES[match.on];
    $("on-dot").style.background = match.on === "color"
        ? "conic-gradient(#f0bd12, #06663a, #5e2c10, #0c47b5, #ee7f9f, #0a0a0a, #f0bd12)"
        : COLORS[match.on] || "#444";
    const busy = !canAim();
    $("fire").disabled = $("assist").disabled = busy;
}

// ---------- มุมกล้องของแต่ละส่วน ----------
let picked = 7;

function cameraShot(time) {
    const drift = calm ? 0 : Math.sin(time * 0.35);
    if (pocketCam && !(stage === "play" && camMode === 1)) {
        const p = pocketCam.pocket, sx = p.x ? -Math.sign(p.x) : 0.25, sz = -Math.sign(p.z);
        return { pos: [p.x + sx * 5, 3.4, p.z + sz * 5], look: [p.x, 0, p.z], sx: stage === "play" ? 0 : 0.18, syTall: 0.15, tall: 1.2, speed: 6 };
    }
    if (stage === "hero") {
        const a = calm ? 2.6 : 2.6 + time * 0.07;
        return { pos: [Math.cos(a) * 27, 8.5 + drift * 2, Math.sin(a) * 21], look: [3, 0, 0], sx: 0.17, syTall: 0.2, tall: 1.55 };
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

    // โหมดเล่นเอง
    const cue = balls[0], aiming = !isMoving(balls);
    if (camMode === 1) return view.topShot();
    if (camMode === 2) return { pos: [-30, 14, 0], look: [1, 0, 0], sy: 0.06, syTall: 0.12, tall: 1.35 };
    if (camMode === 3 || aiming) {
        const dx = Math.cos(angle), dz = Math.sin(angle), close = camMode === 3 ? 0.6 : 1;
        return {
            pos: [cue.x - dx * 9 * close, 3.9 * close, cue.z - dz * 9 * close],
            look: [cue.x + dx * 5, 0, cue.z + dz * 5], sy: 0.1, syTall: 0.12, tall: 1.15, speed: 5
        };
    }
    return { pos: [cue.x * 0.5 - 14, 11, 13], look: [cue.x * 0.6 + 3, 0, 0], sy: 0.05, syTall: 0.12, tall: 1.5, speed: 1.8 };
}

// ---------- ลูปหลัก: ทำงานทุกเฟรม ----------
const STEP = 1 / 600;
let last = 0, left = 0;
let frames = 0, slowFrames = 0;

function simulate(dt) {
    if (strike) {
        strike.t += dt;
        if (strike.t < 0.55) return;
        balls[0].vx = strike.dx * strike.speed;
        balls[0].vz = strike.dz * strike.speed;
        playTone(900, 0.05, strike.speed / 90, "triangle");
        strike = null;
    }
    if (!isMoving(balls)) return;
    left += dt;
    while (left >= STEP) {
        left -= STEP;
        stepPhysics(balls, STEP).forEach(onPhysics);
    }
    if (!isMoving(balls)) {
        left = 0;
        if (stage === "play") matchFinished(); else demoFinished();
    }
}

function onPhysics(e) {
    playEvent(e);
    if (e.type === "hit" && !first) {
        first = e.a.points === 0 ? e.b : e.a;
        if (e.speed > 45) slowMotion(0.1, 1.5);   // ช็อตเปิดเกมแรงๆ ให้สโลว์
    }
    if (e.type === "pot") {
        potted.push(e.ball);
        slowMotion(0.35, 0.7);
        pocketCam = { pocket: e.pocket, left: 1.3 };
    }
}

function frame(ms) {
    const time = ms / 1000;
    const dt = Math.min(0.05, time - last);
    last = time;
    stageTime += dt;

    // เช็กความลื่นทุก 90 เฟรม ถ้าเกินครึ่งช้ากว่า 35 fps ให้ลดคุณภาพภาพ
    if (dt > 0.028) slowFrames++;
    if (++frames === 90) {
        if (slowFrames > 45) view.lowerQuality();
        frames = slowFrames = 0;
    }

    slowLeft -= dt;
    slow += ((slowLeft > 0 ? slow : 1) - slow) * Math.min(1, dt * 5);
    if (pocketCam && (pocketCam.left -= dt) < 0) pocketCam = null;

    if (stage && stage !== "play" && stage !== "balls" && stage !== "map" && !strike && !isMoving(balls)) {
        wait -= dt;
        if (wait < 0) {
            playDemo();
        }
    }
    simulate(dt * slow);

    // ไม้คิว: ดึงถอยแล้วพุ่งเข้าหาลูก
    if (strike) {
        const t = strike.t / 0.55;
        const pull = t < 0.75 ? Math.sin(t / 0.75 * Math.PI / 2) * (0.5 + strike.speed / 28) : (1 - t) * 4 * (0.5 + strike.speed / 28);
        view.showCue(balls[0], strike.dx, strike.dz, pull);
        view.showAim(balls, strike.dx, strike.dz);
    } else if (canAim()) {
        view.showCue(balls[0], Math.cos(angle), Math.sin(angle), 0.1 + $("power").value / 90);
        view.showAim(balls, Math.cos(angle), Math.sin(angle));
    } else {
        view.hideCue();
    }

    view.syncBalls(balls, dt * slow);
    const shot = cameraShot(time);
    view.moveCamera(shot, dt, shot.speed);
    view.render(time);
    requestAnimationFrame(frame);
}

// ---------- เลื่อนหน้าแล้วเปลี่ยนฉาก ----------
const stages = document.querySelectorAll("[data-stage]");

const watcher = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        stages.forEach(function (s) { s.classList.toggle("active", s === entry.target); });
        document.querySelectorAll(".nav-links a").forEach(function (a) {
            a.classList.toggle("here", a.hash === "#" + (entry.target.dataset.nav || ""));
        });
        const next = entry.target.dataset.stage;
        if (next === stage) return;
        stage = next;
        stageTime = 0;
        demos[stage]();
    });
}, { rootMargin: "-50% 0px -50% 0px" });   // นับเฉพาะส่วนที่อยู่กลางจอ

stages.forEach(function (s) { watcher.observe(s); });

// ---------- ส่วนลูกและแต้ม ----------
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

// ---------- ปุ่มและการควบคุม ----------
$("break").addEventListener("click", function () { demos.hero(); wait = 0.3; });
$("fire").addEventListener("click", fire);
$("assist").addEventListener("click", assist);
$("restart").addEventListener("click", startMatch);
$("camera").addEventListener("click", function () {
    camMode = (camMode + 1) % CAMERAS.length;
    $("camera").textContent = "มุมกล้อง: " + CAMERAS[camMode];
});
$("sound").addEventListener("click", function () {
    sound.on = !sound.on;
    $("sound").textContent = sound.on ? "ปิดเสียง" : "เปิดเสียง";
});

// ลากซ้ายขวาเพื่อหมุนไม้ หรือแตะบนโต๊ะเพื่อเล็งไปจุดนั้น
const pad = $("pad");
let drag = null;
pad.addEventListener("pointerdown", function (e) {
    drag = { x: e.clientX, y: e.clientY, moved: false };
    pad.setPointerCapture(e.pointerId);
});
pad.addEventListener("pointermove", function (e) {
    if (!drag || !canAim()) return;
    if (Math.abs(e.clientX - drag.x) > 5) drag.moved = true;
    if (!drag.moved) return;
    angle += (e.clientX - drag.x) * 0.0022;
    drag.x = e.clientX;
});
pad.addEventListener("pointerup", function (e) {
    if (drag && !drag.moved && canAim() && Math.abs(e.clientY - drag.y) < 8) {
        const p = view.pointOnTable(e.clientX, e.clientY);
        if (p) angle = Math.atan2(p.z - balls[0].z, p.x - balls[0].x);
    }
    drag = null;
});
pad.addEventListener("pointercancel", function () { drag = null; });

[["left", -1], ["right", 1]].forEach(function (pair) {
    $(pair[0]).addEventListener("click", function () { if (canAim()) angle += pair[1] * 0.006; });
});

addEventListener("keydown", function (e) {
    if (stage !== "play" || /BUTTON|INPUT|A/.test(e.target.tagName)) return;
    if (e.key === "ArrowLeft" && canAim()) angle -= 0.01;
    else if (e.key === "ArrowRight" && canAim()) angle += 0.01;
    else if (e.key === " ") fire();
    else return;
    e.preventDefault();
});

updateHud();
if (view) {
    view.setBalls(balls);
    requestAnimationFrame(frame);
}
