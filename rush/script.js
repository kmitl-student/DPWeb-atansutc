// ---------- 1. โหมดมืด/สว่าง ----------
const themeButton = document.getElementById("theme-btn");

themeButton.addEventListener("click", function () {
    // toggle: ถ้าไม่มีคลาส dark ก็ใส่ ถ้ามีก็เอาออก แล้วบอกว่าตอนนี้มีหรือไม่
    const isDark = document.body.classList.toggle("dark");
    themeButton.textContent = isDark ? "โหมดสว่าง" : "โหมดมืด";
});

// ---------- 2. ลูกและแต้ม ----------
const balls = [
    { name: "แดง", points: 1, color: "#c41e25", text: "มี 15 ลูก วางเป็นสามเหลี่ยมหลังลูกชมพู ต้องตบแดงก่อนถึงจะเล่นลูกสีได้" },
    { name: "เหลือง", points: 2, color: "#f4cf2a", text: "อยู่บนเส้นเมือง ด้านขวาของตัว D เมื่อมองจากฝั่งเปิดเกม เป็นสีแรกที่ต้องเก็บหลังแดงหมด" },
    { name: "เขียว", points: 3, color: "#0a7f3d", text: "อยู่บนเส้นเมือง ด้านซ้ายของตัว D เมื่อมองจากฝั่งเปิดเกม" },
    { name: "น้ำตาล", points: 4, color: "#7a4420", text: "อยู่กลางเส้นเมือง ระหว่างลูกเขียวกับลูกเหลือง" },
    { name: "น้ำเงิน", points: 5, color: "#1d5fd0", text: "อยู่จุดกึ่งกลางโต๊ะพอดี" },
    { name: "ชมพู", points: 6, color: "#f29ab8", text: "อยู่หน้ากองลูกแดง ระหว่างกลางโต๊ะกับขอบโต๊ะด้านบน" },
    { name: "ดำ", points: 7, color: "#151515", text: "แต้มสูงที่สุด อยู่หลังกองลูกแดงใกล้ขอบโต๊ะด้านบน" }
];

const ballList = document.getElementById("ball-list");
const ballInfo = document.getElementById("ball-info");

function showBall(ball, button) {
    // เอากรอบออกจากลูกเดิม แล้วใส่ให้ลูกที่เพิ่งกด
    const old = document.querySelector(".ball.selected");
    if (old) {
        old.classList.remove("selected");
    }
    button.classList.add("selected");

    ballInfo.innerHTML =
        "<h3>ลูก" + ball.name + " " + ball.points + " แต้ม</h3>" +
        "<p>" + ball.text + "</p>";
}

balls.forEach(function (ball) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "ball";
    button.textContent = ball.points;
    button.style.backgroundColor = ball.color;
    button.setAttribute("aria-label", "ลูก" + ball.name);

    // ลูกสีอ่อนใช้ตัวเลขสีเข้ม จะได้อ่านออก
    if (ball.name === "เหลือง" || ball.name === "ชมพู") {
        button.style.color = "#1d1d1d";
    }

    button.addEventListener("click", function () {
        showBall(ball, button);
    });
    ballList.appendChild(button);
});

// เปิดหน้ามาให้แสดงลูกแดงก่อน
showBall(balls[0], ballList.children[0]);

// ---------- 3. ควิซ ----------
// answer คือลำดับของตัวเลือกที่ถูก เริ่มนับจาก 0
const quiz = [
    { question: "ลูกสีไหนมีแต้มสูงที่สุด", choices: ["ชมพู", "ดำ", "น้ำเงิน"], answer: 1, why: "ลูกดำมีค่า 7 แต้ม" },
    { question: "เริ่มเกมมีลูกแดงกี่ลูก", choices: ["10 ลูก", "12 ลูก", "15 ลูก"], answer: 2, why: "ลูกแดงมี 15 ลูก วางเป็นสามเหลี่ยม" },
    { question: "ตบลูกแดงลงแล้ว ต้องเล่นลูกอะไรต่อ", choices: ["ลูกสี", "ลูกแดงอีกลูก", "ลูกดำเท่านั้น"], answer: 0, why: "เลือกลูกสีลูกไหนก็ได้ 1 ลูก" },
    { question: "แดงหมดโต๊ะแล้ว ต้องเก็บลูกสีไหนก่อน", choices: ["ดำ", "เขียว", "เหลือง"], answer: 2, why: "เก็บตามแต้มจากน้อยไปมาก เริ่มที่เหลือง 2 แต้ม" },
    { question: "ทำฟาวล์ คู่ต่อสู้ได้แต้มอย่างน้อยเท่าไร", choices: ["1 แต้ม", "4 แต้ม", "7 แต้ม"], answer: 1, why: "ขั้นต่ำ 4 แต้ม และสูงสุด 7 แต้ม" }
];

const quizForm = document.getElementById("quiz-form");
const questions = document.getElementById("questions");
const result = document.getElementById("result");

function showQuiz() {
    let html = "";
    quiz.forEach(function (item, i) {
        html += "<fieldset><legend>" + (i + 1) + ". " + item.question + "</legend>";
        item.choices.forEach(function (choice, j) {
            // name เหมือนกันในข้อเดียวกัน จึงเลือกได้แค่คำตอบเดียว
            html += '<label><input type="radio" name="q' + i + '" value="' + j + '"> ' + choice + "</label>";
        });
        html += '<p class="feedback" id="feedback' + i + '"></p></fieldset>';
    });
    questions.innerHTML = html;
    result.textContent = "";
}

quizForm.addEventListener("submit", function (event) {
    event.preventDefault(); // ไม่ให้หน้าเว็บโหลดใหม่ตอนกดส่ง

    const answers = quiz.map(function (item, i) {
        return document.querySelector('input[name="q' + i + '"]:checked');
    });

    if (answers.includes(null)) {
        result.textContent = "ยังตอบไม่ครบ ลองดูอีกทีนะ";
        return;
    }

    let score = 0;
    quiz.forEach(function (item, i) {
        const feedback = document.getElementById("feedback" + i);
        const isRight = Number(answers[i].value) === item.answer;
        if (isRight) {
            score++;
        }
        feedback.textContent = (isRight ? "ถูกต้อง: " : "ยังไม่ถูก: ") + item.why;
        feedback.className = "feedback " + (isRight ? "right" : "wrong");
    });
    result.textContent = "ได้ " + score + " จาก " + quiz.length + " คะแนน";
});

document.getElementById("reset-btn").addEventListener("click", showQuiz);

showQuiz();
