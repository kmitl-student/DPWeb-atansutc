// sound.js: สร้างเสียงลูกกระทบด้วย Web Audio ไม่ต้องใช้ไฟล์เสียง

const sound = { on: true, ctx: null };

// เบราว์เซอร์ให้เปิดเสียงได้หลังผู้ใช้กดอะไรสักอย่างเท่านั้น
addEventListener("pointerdown", function () {
    if (!sound.ctx && window.AudioContext) sound.ctx = new AudioContext();
});

function playTone(freq, length, volume, type) {
    if (!sound.on || !sound.ctx || volume < 0.01) return;
    const t = sound.ctx.currentTime;
    const osc = sound.ctx.createOscillator(), gain = sound.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.5, t + length);
    gain.gain.setValueAtTime(Math.min(0.4, volume), t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(gain).connect(sound.ctx.destination);
    osc.start(t);
    osc.stop(t + length);
}

function playEvent(e) {
    if (e.type === "hit") playTone(2100, 0.05, e.speed / 60, "triangle");
    if (e.type === "cushion") playTone(150, 0.12, e.speed / 90, "sine");
    if (e.type === "pot") {
        playTone(240, 0.16, 0.3, "sine");
        setTimeout(function () { playTone(120, 0.25, 0.25, "sine"); }, 90);
    }
}
