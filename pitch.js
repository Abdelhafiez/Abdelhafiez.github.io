// A tiny 2D soccer simulation: yellow passes and attacks, sky presses and marks.
// Marking follows the LeftEagle 2016 team paper: closest-pair matching, with each
// defender standing on the line between their attacker and the centre of the goal.
// Units are metres on a 105 x 68 pitch.
(() => {
  const canvas = document.getElementById("pitch");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");

  const W = 105, H = 68;
  const COLORS = {};
  function readColors() {
    const css = getComputedStyle(document.documentElement);
    const get = name => css.getPropertyValue(name).trim();
    Object.assign(COLORS, {
      line: get("--pitch-line"), attack: get("--pitch-attack"), defence: get("--pitch-defence"),
      pass: get("--green"), ink: get("--pitch-outline"), ball: "#ffffff",
    });
  }
  const GOAL = { x: W - 2, y: H / 2 };
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const ATTACK_SHAPE = [[6, 34], [28, 18], [28, 50], [50, 34], [70, 24], [70, 44]];
  const DEFENCE_SHAPE = [[99, 34], [80, 20], [80, 48], [64, 34], [50, 22], [50, 46]];

  const mk = (shape, team) => shape.map(([x, y], i) => ({ x, y, hx: x, hy: y, team, gk: i === 0 }));
  let attack, defence, ball, holder, pass, nextPassIn, lastPass, resetIn;

  function reset() {
    attack = mk(ATTACK_SHAPE, "attack");
    defence = mk(DEFENCE_SHAPE, "defence");
    holder = attack[1];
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
    if (!holder) return null;
    let best = null, bestScore = -Infinity;
    for (const m of attack) {
      if (m === holder || m.gk) continue;
      const d = dist(m, holder);
      if (d < 8 || d > 40) continue;
      const pressure = Math.min(...defence.map(r => dist(r, m)));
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

    // Attack: hold shape, shifted toward the ball; the holder dribbles forward.
    const shiftX = (ball.x - 45) * 0.55, shiftY = (ball.y - 34) * 0.25;
    for (const p of attack) {
      if (p === holder) { moveToward(p, Math.min(p.x + 6, 92), p.y + (34 - p.y) * 0.1, 4.5, dt); continue; }
      if (pass && p === pass.to) { moveToward(p, pass.tx + 1.2, pass.ty, 6, dt); continue; }
      const tx = p.gk ? 6 : clamp(p.hx + shiftX, 4, 90);
      const ty = p.gk ? clamp(34 + (ball.y - 34) * 0.15, 28, 40) : clamp(p.hy + shiftY, 4, H - 4);
      moveToward(p, tx, ty, p.gk ? 3 : 5, dt);
    }

    // Defence: the nearest outfield player presses the ball, the rest mark.
    const outfield = defence.filter(r => !r.gk);
    const presser = outfield.reduce((a, b) => (dist(a, ball) < dist(b, ball) ? a : b));
    const onBall = holder || (pass && pass.to);
    const markers = new Map();
    const pairs = [];
    for (const r of outfield) {
      if (r === presser) continue;
      for (const b of attack) {
        // Only attackers who have entered the defending half are marked.
        if (b.gk || b === onBall || b.x < W / 2) continue;
        pairs.push({ r, b, d: dist(r, b) });
      }
    }
    pairs.sort((p, q) => p.d - q.d);
    const taken = new Set();
    for (const { r, b } of pairs) {
      if (markers.has(r) || taken.has(b)) continue;
      markers.set(r, b);
      taken.add(b);
    }
    for (const r of defence) {
      r.mark = markers.get(r) || null;
      if (r.gk) { moveToward(r, 99, clamp(34 + (ball.y - 34) * 0.2, 28, 40), 3, dt); continue; }
      if (r === presser) { moveToward(r, ball.x + 3, ball.y, 5.6, dt); continue; }
      if (r.mark) {
        const len = dist(r.mark, GOAL) || 1;
        const k = Math.min(4.5, len * 0.25) / len;
        moveToward(r, r.mark.x + (GOAL.x - r.mark.x) * k, r.mark.y + (GOAL.y - r.mark.y) * k, 5, dt);
        continue;
      }
      moveToward(r, clamp(r.hx + (ball.x - 60) * 0.35, 40, 100), r.hy, 4.2, dt);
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
    ctx.arc(p.x * s, p.y * s, 1.9 * s, 0, Math.PI * 2);
    ctx.fillStyle = p.team === "attack" ? COLORS.attack : COLORS.defence;
    ctx.fill();
    ctx.lineWidth = (p.gk ? 0.6 : 0.25) * s;
    ctx.strokeStyle = COLORS.ink;
    ctx.stroke();
  }

  function draw() {
    const s = scale;
    drawPitch();
    if (lastPass && lastPass.age < 1.4) {
      ctx.save();
      ctx.globalAlpha = 1 - lastPass.age / 1.4;
      ctx.setLineDash([1.2 * s, 1.2 * s]);
      ctx.strokeStyle = COLORS.pass;
      ctx.lineWidth = 0.35 * s;
      ctx.beginPath();
      ctx.moveTo(lastPass.fx * s, lastPass.fy * s);
      ctx.lineTo(lastPass.tx * s, lastPass.ty * s);
      ctx.stroke();
      ctx.restore();
    }
    // Who is marking whom
    ctx.strokeStyle = COLORS.defence;
    ctx.lineWidth = 0.25 * s;
    ctx.beginPath();
    for (const r of defence) {
      if (!r.mark) continue;
      ctx.moveTo(r.x * s, r.y * s);
      ctx.lineTo(r.mark.x * s, r.mark.y * s);
    }
    ctx.stroke();
    attack.forEach(drawPlayer);
    defence.forEach(drawPlayer);
    ctx.beginPath();
    ctx.arc(ball.x * s, ball.y * s, 0.9 * s, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.ball;
    ctx.fill();
    ctx.lineWidth = 0.3 * s;
    ctx.strokeStyle = COLORS.ink;
    ctx.stroke();
  }

  // Passing on request
  function passTo(player) {
    if (!holder || pass || resetIn > 0 || !player) return;
    startKick(player.x - 1.2, player.y, player, 22);
    setRunning(true);
  }
  function playerAt(e) {
    const box = canvas.getBoundingClientRect();
    const at = { x: (e.clientX - box.left) / box.width * W, y: (e.clientY - box.top) / box.height * H };
    const near = attack.filter(p => p !== holder).reduce((a, b) => (dist(a, at) < dist(b, at) ? a : b));
    return dist(near, at) < 6 ? near : null;
  }
  canvas.addEventListener("click", e => passTo(playerAt(e)));
  canvas.addEventListener("pointermove", e => { canvas.style.cursor = playerAt(e) ? "pointer" : ""; });

  const toggle = document.getElementById("pitch-toggle");
  let running = true;
  function setRunning(on) {
    running = on;
    toggle.textContent = on ? "Pause" : "Play";
  }
  toggle.addEventListener("click", () => setRunning(!running));
  document.getElementById("pitch-pass").addEventListener("click", () => passTo(choosePass()));
  document.querySelector(".pitch-controls").hidden = false;

  document.addEventListener("themechange", () => { readColors(); draw(); });

  readColors();
  reset();
  resize();
  for (let i = 0; i < 120; i++) step(1 / 30); // open mid-move, not at kick-off
  setRunning(!reduceMotion);
  draw();

  let visible = true, last = performance.now();
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(canvas);
  window.addEventListener("resize", () => { resize(); draw(); });

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (running && visible && !document.hidden) { step(dt); draw(); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
