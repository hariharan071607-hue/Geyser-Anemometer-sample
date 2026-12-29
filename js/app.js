(() => {
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const fpsDisplay = document.getElementById("fps-display");

  const state = {
    width: 0,
    height: 0,
    dpr: 1,
    lastTime: 0,
    elapsed: 0,
    fpsTimer: 0,
    frameCount: 0,
    running: false,
    rafId: null,
  };

  function resizeCanvas() {
    const parent = canvas.parentElement;
    if (!parent) return;

    const rect = parent.getBoundingClientRect();
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.width = Math.max(1, Math.floor(rect.width));
    state.height = Math.max(1, Math.floor(rect.height));

    canvas.width = Math.floor(state.width * state.dpr);
    canvas.height = Math.floor(state.height * state.dpr);

    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  }

  function update(dt) {
    state.elapsed += dt;
    state.fpsTimer += dt;
    state.frameCount += 1;

    if (state.fpsTimer >= 0.5) {
      const fps = Math.round(state.frameCount / state.fpsTimer);
      if (fpsDisplay) {
        fpsDisplay.textContent = `FPS: ${fps}`;
      }
      state.fpsTimer = 0;
      state.frameCount = 0;
    }
  }

  function render() {
    const { width, height, elapsed } = state;

    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, width, height);

    // Subtle background grid
    ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
    ctx.lineWidth = 1;
    const gridSize = 40;
    ctx.beginPath();
    for (let x = 0; x <= width; x += gridSize) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = 0; y <= height; y += gridSize) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();

    // Smoothly orbiting indicator confirming the loop is active
    const cx = width / 2;
    const cy = height / 2;
    const radius = Math.min(width, height) * 0.12;
    const angle = elapsed * 2;
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;

    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.fillStyle = "#38bdf8";
    ctx.fill();
  }

  function loop(timestamp) {
    if (!state.running) return;

    if (state.lastTime === 0) {
      state.lastTime = timestamp;
    }

    // Clamp delta time to avoid huge jumps when switching tabs
    const dt = Math.min((timestamp - state.lastTime) / 1000, 0.05);
    state.lastTime = timestamp;

    update(dt);
    render();

    state.rafId = window.requestAnimationFrame(loop);
  }

  function start() {
    if (state.running) return;
    resizeCanvas();
    state.running = true;
    state.lastTime = 0;
    state.rafId = window.requestAnimationFrame(loop);
  }

  window.addEventListener("resize", resizeCanvas);
  document.addEventListener("DOMContentLoaded", start);
})();
