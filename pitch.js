// A tiny 2D soccer simulation: blue passes and attacks, red presses and marks.
// Units are metres on a 105 x 68 pitch.
(() => {
  const canvas = document.getElementById("pitch");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");

  const W = 105, H = 68;
  const COLORS = { line: "#ffffff", blue: "#2B59C3", red: "#D7263D", ink: "#14213D", ball: "#ffffff" };
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const BLUE_SHAPE = [[6, 34], [28, 18], [28, 50], [50, 34], [70, 24], [70, 44]];
  const RED_SHAPE  = [[99, 34], [80, 20], [80, 48], [64, 34], [50, 22], [50, 46]];

  const mk = (shape, team) => shape.map(([x, y], i) => ({ x, y, hx: x, hy: y, team, gk: i === 0 }));
  let blue, red, ball, holder, pass, nextPassIn, lastPass, resetIn;

  function reset() {
    blue = mk(BLUE_SHAPE, "blue");
    red = mk(RED_SHAPE, "red");
    holder = blue[1];
    ball = { x: holder.x + 1.5, y: holder.y };
    pass = null;
    lastPass = null;
    resetIn = 0;
    nextPassIn = 1.2;
  }

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function moveToward(p, tx, ty, speed, dt) {
    const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
    if (d < 0.01) return;
    const step = Math.min(d, speed * dt);
    p.x += (dx / d) * step;
    p.y += (dy / d) * step;
  }

  function choosePass() {
    // Score teammates: further forward is better, nearby defenders are worse.
    let best = null, bestScore = -Infinity;
    for (const m of blue) {
      if (m === holder || m.gk) continue;
      const d = dist(m, holder);
      if (d < 8 || d > 40) continue;
      const pressure = Math.min(...red.map(r => dist(r, m)));
      const score = (m.x - holder.x) * 0.6 + pressure * 1.2 - d * 0.15 + Math.random() * 6;
      if (score > bestScore) { bestScore = score; best = m; }
    }
    return best;
  }

  function startKick(tx, ty, to, speed) {
    pass = { fx: ball.x, fy: ball.y, tx, ty, to, t: 0, dur: Math.hypot(tx - ball.x, ty - ball.y) / speed };
    lastPass = { fx: ball.x, fy: ball.y, tx, ty, age: 0 };
    holder = null;
  }

  function step(dt) {
    if (resetIn > 0) {
      resetIn -= dt;
      if (resetIn <= 0) reset();
      return;
    }
    if (lastPass) lastPass.age += dt;

    // Ball
    if (pass) {
      pass.t += dt;
      const k = clamp(pass.t / pass.dur, 0, 1);
      const e = 1 - Math.pow(1 - k, 2);
      ball.x = pass.fx + (pass.tx - pass.fx) * e;
      ball.y = pass.fy + (pass.ty - pass.fy) * e;
      if (k >= 1) {
        if (pass.to) { holder = pass.to; nextPassIn = 0.9 + Math.random() * 1.2; }
        else { resetIn = 1.6; } // a shot: pause, then kick off again
        pass = null;
      }
    } else if (holder) {
      ball.x = holder.x + 1.4;
      ball.y = holder.y;
      nextPassIn -= dt;
      if (holder.x > 80 && nextPassIn < 0.6) {
        startKick(W, 30 + Math.random() * 8, null, 30);
      } else if (nextPassIn <= 0) {
        const to = choosePass();
        if (to) startKick(to.x - 1.2, to.y, to, 22);
        else nextPassIn = 0.4;
      }
    }

    // Blue: hold shape, shifted toward the ball; the holder dribbles forward.
    const shiftX = (ball.x - 45) * 0.55, shiftY = (ball.y - 34) * 0.25;
    for (const p of blue) {
      if (p === holder) { moveToward(p, Math.min(p.x + 6, 92), p.y + (34 - p.y) * 0.1, 4.5, dt); continue; }
      if (pass && p === pass.to) { moveToward(p, pass.tx + 1.2, pass.ty, 6, dt); continue; }
      const tx = p.gk ? 6 : clamp(p.hx + shiftX, 4, 90);
      const ty = p.gk ? clamp(34 + (ball.y - 34) * 0.15, 28, 40) : clamp(p.hy + shiftY, 4, H - 4);
      moveToward(p, tx, ty, p.gk ? 3 : 5, dt);
    }

    // Red: nearest outfield player presses the ball, the rest mark goal-side.
    const outfield = red.filter(r => !r.gk);
    const presser = outfield.reduce((a, b) => (dist(a, ball) < dist(b, ball) ? a : b));
    const free = blue.filter(b => !b.gk && b !== holder);
    for (const r of red) {
      if (r.gk) { moveToward(r, 99, clamp(34 + (ball.y - 34) * 0.2, 28, 40), 3, dt); continue; }
      if (r === presser) { moveToward(r, ball.x + 1.5, ball.y, 5.6, dt); continue; }
      let mark = null, md = Infinity;
      for (const b of free) { const d = dist(b, r); if (d < md) { md = d; mark = b; } }
      const hx = clamp(r.hx + (ball.x - 60) * 0.35, 40, 100);
      const tx = mark ? (mark.x + 3 + hx) / 2 : hx;
      const ty = mark ? (mark.y * 0.7 + r.hy * 0.3) : r.hy;
      moveToward(r, tx, ty, 4.2, dt);
    }
  }

  // Drawing
  let scale = 1, dpr = 1;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(w * (H / W) * dpr);
    scale = canvas.width / W;
  }

  function drawPitch() {
    const s = scale;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = COLORS.line;
    ctx.lineWidth = Math.max(1.5, 0.35 * s);
    ctx.beginPath();
    ctx.rect(2 * s, 2 * s, (W - 4) * s, (H - 4) * s);
    ctx.moveTo(W / 2 * s, 2 * s); ctx.lineTo(W / 2 * s, (H - 2) * s);
    ctx.moveTo(W / 2 * s + 9.15 * s, H / 2 * s);
    ctx.arc(W / 2 * s, H / 2 * s, 9.15 * s, 0, Math.PI * 2);
    ctx.rect(2 * s, (H / 2 - 20) * s, 16.5 * s, 40 * s);
    ctx.rect((W - 18.5) * s, (H / 2 - 20) * s, 16.5 * s, 40 * s);
    ctx.rect(2 * s, (H / 2 - 9) * s, 5.5 * s, 18 * s);
    ctx.rect((W - 7.5) * s, (H / 2 - 9) * s, 5.5 * s, 18 * s);
    ctx.stroke();
  }

  function drawPlayer(p) {
    const s = scale;
    ctx.beginPath();
    ctx.arc(p.x * s, p.y * s, 1.7 * s, 0, Math.PI * 2);
    ctx.fillStyle = p.team === "blue" ? COLORS.blue : COLORS.red;
    ctx.fill();
    if (p.gk) { ctx.lineWidth = 0.4 * s; ctx.strokeStyle = COLORS.ink; ctx.stroke(); }
  }

  function draw() {
    const s = scale;
    drawPitch();
    if (lastPass && lastPass.age < 1.4) {
      ctx.save();
      ctx.globalAlpha = 1 - lastPass.age / 1.4;
      ctx.setLineDash([1.2 * s, 1.2 * s]);
      ctx.strokeStyle = COLORS.blue;
      ctx.lineWidth = 0.35 * s;
      ctx.beginPath();
      ctx.moveTo(lastPass.fx * s, lastPass.fy * s);
      ctx.lineTo(lastPass.tx * s, lastPass.ty * s);
      ctx.stroke();
      ctx.restore();
    }
    blue.forEach(drawPlayer);
    red.forEach(drawPlayer);
    ctx.beginPath();
    ctx.arc(ball.x * s, ball.y * s, 0.9 * s, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.ball;
    ctx.fill();
    ctx.lineWidth = 0.3 * s;
    ctx.strokeStyle = COLORS.ink;
    ctx.stroke();
  }

  reset();
  resize();

  if (reduceMotion) {
    for (let i = 0; i < 120; i++) step(1 / 30); // settle into a believable still frame
    draw();
    window.addEventListener("resize", () => { resize(); draw(); });
    return;
  }

  let visible = true, last = performance.now();
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(canvas);
  window.addEventListener("resize", resize);

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (visible && !document.hidden) { step(dt); draw(); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
