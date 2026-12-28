// rules.js: กติกาของเกมในโหมดเล่นเอง (คิดแต้ม ฟาวล์ ลูกถัดไป)

const NAMES = { 1: "แดง", 2: "เหลือง", 3: "เขียว", 4: "น้ำตาล", 5: "น้ำเงิน", 6: "ชมพู", 7: "ดำ" };
const LIVES = 5;

function newMatch() {
    // on = ลูกที่ต้องเล่น: 1 = แดง, "color" = สีอะไรก็ได้, 2-7 = เก็บสีตามลำดับ
    return { on: 1, score: 0, streak: 0, lives: LIVES, over: false, message: "ตบแดงก่อน" };
}

function legalBalls(match, balls) {
    return balls.filter(function (b) {
        if (b.potted || b.points === 0) return false;
        return match.on === "color" ? b.points > 1 : b.points === match.on;
    });
}

// เรียกเมื่อลูกหยุดครบทุกลูก
// first = ลูกแรกที่ลูกขาวโดน, potted = ลูกที่ลงในไม้นี้ คืนรายการลูกที่ต้องตั้งกลับ
function scoreShot(match, balls, first, potted) {
    const on = match.on;
    function isOn(points) {
        return on === "color" ? points > 1 : points === on;
    }
    const cueDown = potted.some(function (b) { return b.points === 0; });
    // เล่นสี: ลูกที่ลงต้องเป็นลูกเดียวกับที่โดนก่อน
    const wrongPot = potted.some(function (b) {
        return b.points !== 0 && (!isOn(b.points) || (on === "color" && b !== first));
    });
    const foul = !first || !isOn(first.points) || cueDown || wrongPot;
    const good = foul ? [] : potted;
    const redsLeft = balls.some(function (b) { return b.points === 1 && !b.potted; });

    // ลูกสีกลับมาตั้งเสมอ ยกเว้นตอนเก็บตามลำดับแล้วลงถูกต้อง
    const respot = potted.filter(function (b) {
        return b.points === 0 || (b.points > 1 && (foul || on === "color"));
    });

    if (good.length) {
        const gained = good.reduce(function (sum, b) { return sum + b.points; }, 0);
        match.score += gained;
        match.streak += gained;
        match.message = "+" + gained + " " + NAMES[good[0].points] + "ลง!";
    } else {
        match.lives--;
        match.streak = 0;
        match.message = foul ? foulText(first, cueDown) : "ไม่ลง";
    }

    // ลูกถัดไป
    if (on === 1 && good.length) {
        match.on = "color";
    } else if (redsLeft) {
        match.on = 1;
    } else {
        const back = respot.map(function (b) { return b.points; });
        const left = [2, 3, 4, 5, 6, 7].filter(function (p) {
            return back.includes(p) || balls.some(function (b) { return b.points === p && !b.potted; });
        });
        match.on = left[0];
        if (!left.length) {
            match.over = true;
            match.message = "เคลียร์โต๊ะ! ได้ " + match.score + " แต้ม";
        }
    }
    if (match.lives <= 0) {
        match.over = true;
        match.message = "หมดโอกาสแล้ว ได้ " + match.score + " แต้ม";
    }
    return respot;
}

function foulText(first, cueDown) {
    if (cueDown) return "ฟาวล์: ลูกขาวลงหลุม";
    if (!first) return "ฟาวล์: ไม่โดนลูกไหนเลย";
    return "ฟาวล์: ผิดลูก";
}

if (typeof module !== "undefined") {
    module.exports = { newMatch, legalBalls, scoreShot, LIVES };
}
