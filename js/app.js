(() => {
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const fpsDisplay = document.getElementById("fps-display");
  const levelDisplay = document.getElementById("level-display");
  const selectedDisplay = document.getElementById("selected-display");
  const angleDisplay = document.getElementById("angle-display");
  const dashDisplay = document.getElementById("dash-display");
  const windDisplay = document.getElementById("wind-display");
  const windGaugeFill = document.getElementById("wind-gauge-fill");
  const windTargetZone = document.getElementById("wind-target-zone");
  const batteryFill = document.getElementById("battery-fill");
  const batteryDisplay = document.getElementById("battery-display");
  const battery2Fill = document.getElementById("battery2-fill");
  const battery2Display = document.getElementById("battery2-display");
  const warningBanner = document.getElementById("warning-banner");
  const targetDisplay = document.getElementById("target-display");
  const syncDisplay = document.getElementById("sync-display");
  const statusMessage = document.getElementById("status-message");
  const mainMenu = document.getElementById("main-menu");
  const btnStart = document.getElementById("btn-start");
  const btnLevel1 = document.getElementById("btn-level-1");
  const btnLevel2 = document.getElementById("btn-level-2");
  const btnPause = document.getElementById("btn-pause");
  const btnRestart = document.getElementById("btn-restart");
  const btnMenu = document.getElementById("btn-menu");
  const btnMute = document.getElementById("btn-mute");

  // Procedural Web Audio sound effects (no external assets required)
  const SFX = {
    ctx: null,
    muted: false,
    ensure() {
      if (this.muted) return null;
      if (!this.ctx && (window.AudioContext || window.webkitAudioContext)) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    },
    tone(freqStart, freqEnd, duration, type = "sine", gainVal = 0.08) {
      const ac = this.ensure();
      if (!ac) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + duration);
    },
    jump() {
      this.tone(240, 520, 0.14, "sine", 0.07);
    },
    dash() {
      this.tone(480, 120, 0.16, "triangle", 0.09);
    },
    select() {
      this.tone(620, 740, 0.06, "square", 0.03);
    },
    hazard() {
      this.tone(180, 90, 0.2, "sawtooth", 0.06);
    },
    complete() {
      this.tone(523, 523, 0.12, "triangle", 0.08);
      setTimeout(() => this.tone(659, 659, 0.12, "triangle", 0.08), 110);
      setTimeout(() => this.tone(784, 1046, 0.26, "triangle", 0.09), 220);
    },
  };

  function syncMenuVisibility() {
    if (mainMenu) {
      mainMenu.classList.toggle("hidden", state.mode !== "title");
    }
    if (btnPause) {
      btnPause.textContent = state.mode === "paused" ? "Resume" : "Pause";
    }
  }

  const LEVELS = [
    {
      name: "Calm Basin",
      targetMin: 4.8,
      targetMax: 5.8,
      holdSeconds: 2.0,
      initialRotorDeg: 45,
      tutorial: [
        "Move: A/D or Arrows  •  Jump: W/Space  •  Dash: Shift",
        "Select Tower: Click or 1/2/3/Tab  •  Adjust Rotor: Q/E or Drag",
        "Calibrate all 3 towers to hold Avg Wind in the green Target zone!",
      ],
      towers: [
        { xRatio: 0.12, mastHeight: 112, baseWind: 5.2, gustOffset: 0.3, label: "T1" },
        { xRatio: 0.32, mastHeight: 96, baseWind: 5.8, gustOffset: 1.4, label: "T2" },
        { xRatio: 0.86, mastHeight: 126, baseWind: 6.1, gustOffset: 2.1, label: "T3" },
      ],
    },
    {
      name: "High-Pressure Ridge",
      targetMin: 5.6,
      targetMax: 6.6,
      maxSpread: 1.8,
      holdSeconds: 2.5,
      initialRotorDeg: -45,
      splitLane: true,
      towers: [
        { xRatio: 0.11, mastHeight: 118, baseWind: 7.4, gustOffset: 0.6, label: "T1" },
        { xRatio: 0.28, mastHeight: 158, baseWind: 8.1, gustOffset: 1.7, label: "T2" },
        { xRatio: 0.72, mastHeight: 158, baseWind: 7.9, gustOffset: 2.6, label: "T3" },
        { xRatio: 0.89, mastHeight: 126, baseWind: 6.8, gustOffset: 3.4, label: "T4" },
      ],
    },
  ];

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
    steamTimer: 0,
    steamParticles: [],
    eruptionCycle: 0,
    eruptionPhase: "calm", // "calm" | "rumble" | "erupt"
    shakeIntensity: 0,
    hazardText: "",
    hazardTimer: 0,
    clouds: [
      { x: 0.15, y: 0.16, scale: 1.0, speed: 0.008 },
      { x: 0.52, y: 0.11, scale: 1.3, speed: 0.006 },
      { x: 0.84, y: 0.21, scale: 0.85, speed: 0.01 },
    ],
    keys: {
      left: false,
      right: false,
      jump: false,
      rotateLeft: false,
      rotateRight: false,
    },
    rotorAngleDeg: 45,
    selectedTowerIndex: 0,
    mouseDragging: false,
    levelIndex: 0,
    mode: "title", // "title" | "playing" | "paused" | "level_complete" | "victory"
    syncProgress: 0,
    battery: 100,
    battery2: 100,
    allComplete: false,
    levelComplete: false,
    objectives: {
      selectedTower: false,
      adjustedRotor: false,
      calibrated: false,
    },
    player: {
      x: 180,
      y: 0,
      vx: 0,
      vy: 0,
      width: 26,
      height: 46,
      speed: 220,
      jumpForce: 430,
      facing: 1,
      grounded: false,
      walkPhase: 0,
      initialized: false,
      dashTimer: 0,
      dashCooldown: 0,
      dashDir: 1,
      dashTrail: [],
    },
    towers: [],
  };

  function calculateWindSpeed({ baseWind, elapsed, gustOffset, rotorAngleDeg }) {
    // Deterministic multi-harmonic gust model
    const primaryGust = Math.sin(elapsed * 1.1 + gustOffset) * 2.2;
    const secondaryGust = Math.sin(elapsed * 2.7 + gustOffset * 1.7) * 0.9;
    const rawSpeed = Math.max(0.5, baseWind + primaryGust + secondaryGust);

    // Effective wind speed responds deterministically to rotor angle alignment
    const alignment = Math.max(0.25, Math.abs(Math.cos((rotorAngleDeg * Math.PI) / 180)));
    return Number((rawSpeed * alignment).toFixed(2));
  }

  class AnemometerTower {
    constructor({ xRatio, mastHeight = 110, baseWind = 6, gustOffset = 0, label = "A", initialAngle = 0 }) {
      this.xRatio = xRatio;
      this.mastHeight = mastHeight;
      this.baseWind = baseWind;
      this.gustOffset = gustOffset;
      this.label = label;
      this.windSpeed = baseWind;
      this.rotorAngleDeg = initialAngle;
      this.angle = gustOffset;
    }

    update(dt, elapsed) {
      this.windSpeed = calculateWindSpeed({
        baseWind: this.baseWind,
        elapsed,
        gustOffset: this.gustOffset,
        rotorAngleDeg: this.rotorAngleDeg,
      });
      // Spin cups proportionally to deterministic effective wind speed
      this.angle += this.windSpeed * 0.95 * dt;
    }

    draw(ctx, width, groundY, isSelected = false) {
      const x = width * this.xRatio;
      const topY = groundY - this.mastHeight;

      // Selection highlight ring
      if (isSelected) {
        ctx.strokeStyle = "rgba(56, 189, 248, 0.85)";
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(x, topY + 2, 34, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Ground concrete pad
      ctx.fillStyle = "#64748b";
      ctx.fillRect(x - 16, groundY - 4, 32, 6);

      // Steel lattice mast
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x - 7, groundY - 4);
      ctx.lineTo(x - 2, topY);
      ctx.moveTo(x + 7, groundY - 4);
      ctx.lineTo(x + 2, topY);
      ctx.stroke();

      // Cross-bracing rungs
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "#94a3b8";
      const rungs = 5;
      for (let i = 1; i < rungs; i += 1) {
        const t = i / rungs;
        const y = groundY - 4 - t * (this.mastHeight - 4);
        const halfW = 7 - t * 5;
        ctx.beginPath();
        ctx.moveTo(x - halfW, y);
        ctx.lineTo(x + halfW, y);
        ctx.stroke();
      }

      // Cross-arm & vane (tilts with this tower's rotor angle)
      ctx.save();
      ctx.translate(x, topY + 6);
      ctx.rotate((this.rotorAngleDeg * Math.PI) / 180);

      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.lineTo(18, 0);
      ctx.stroke();

      // Wind vane tail fin
      ctx.fillStyle = "#f97316";
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(24, -5);
      ctx.lineTo(24, 5);
      ctx.closePath();
      ctx.fill();

      // Spinning 3-cup rotor head
      const rotorX = 0;
      const rotorY = -10;
      const armLen = 15;

      for (let i = 0; i < 3; i += 1) {
        const a = this.angle + (i * Math.PI * 2) / 3;
        const cx = rotorX + Math.cos(a) * armLen;
        const cy = rotorY + Math.sin(a) * 5;
        const depth = Math.sin(a); // pseudo-3D depth for cup size

        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(rotorX, rotorY);
        ctx.lineTo(cx, cy);
        ctx.stroke();

        ctx.fillStyle = depth >= 0 ? "#38bdf8" : "#0284c7";
        ctx.beginPath();
        ctx.arc(cx, cy, 4.2 + depth * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }

      // Center hub
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.arc(rotorX, rotorY, 3.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // Readout badge
      const badgeW = 62;
      const badgeH = 18;
      const badgeX = x - badgeW / 2;
      const badgeY = topY + 20;
      ctx.fillStyle = isSelected ? "rgba(14, 116, 144, 0.92)" : "rgba(15, 23, 42, 0.8)";
      ctx.beginPath();
      ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 4);
      ctx.fill();
      if (isSelected) {
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }

      ctx.fillStyle = "#e2e8f0";
      ctx.font = "10px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`${this.label}: ${this.windSpeed.toFixed(1)} m/s`, x, badgeY + badgeH / 2 + 0.5);
    }
  }

  function loadLevel(index) {
    state.levelIndex = index;
    state.syncProgress = 0;
    state.battery = 100;
    state.battery2 = 100;
    state.allComplete = false;
    state.levelComplete = false;
    state.objectives = {
      selectedTower: false,
      adjustedRotor: false,
      calibrated: false,
    };
    const level = LEVELS[state.levelIndex];
    state.selectedTowerIndex = 0;
    state.rotorAngleDeg = level.initialRotorDeg;
    state.towers = level.towers.map(
      (cfg) => new AnemometerTower({ ...cfg, initialAngle: level.initialRotorDeg })
    );

    if (selectedDisplay && state.towers[0]) {
      selectedDisplay.textContent = `Tower: ${state.towers[0].label}`;
    }

    if (levelDisplay) {
      levelDisplay.textContent = `Level: ${state.levelIndex + 1}/${LEVELS.length} (${level.name})`;
    }
    if (targetDisplay) {
      targetDisplay.textContent = `Target: ${level.targetMin.toFixed(1)}–${level.targetMax.toFixed(1)} m/s`;
    }
    if (windTargetZone) {
      const maxWind = 10;
      windTargetZone.style.left = `${(level.targetMin / maxWind) * 100}%`;
      windTargetZone.style.width = `${((level.targetMax - level.targetMin) / maxWind) * 100}%`;
    }
    if (statusMessage) {
      statusMessage.textContent = "Q/E or Drag: Rotor | R: Reset";
      statusMessage.classList.remove("target-met");
    }
  }

  function initTowers() {
    loadLevel(0);
  }

  const GRAVITY = 1050;

  function getGroundY() {
    return state.height * 0.72 + 10;
  }

  function getConeBounds() {
    const cx = state.width * 0.5;
    const baseY = getGroundY();
    return {
      left: cx - 50,
      right: cx + 50,
      top: baseY - 28,
      baseY,
    };
  }

  function getPlatforms() {
    const w = state.width;
    const groundY = getGroundY();
    const level = LEVELS[state.levelIndex];

    if (level && level.splitLane) {
      // Split-lane environment: lower stepping ledges + upper left/right ridge lanes
      return [
        { x: w * 0.16, y: groundY - 64, width: 88, height: 14 },
        { x: w * 0.76, y: groundY - 64, width: 88, height: 14 },
        { x: w * 0.18, y: groundY - 126, width: w * 0.22, height: 16 },
        { x: w * 0.60, y: groundY - 126, width: w * 0.22, height: 16 },
      ];
    }

    return [
      { x: w * 0.24, y: groundY - 76, width: 110, height: 14 },
      { x: w * 0.68, y: groundY - 88, width: 116, height: 14 },
    ];
  }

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

    const groundY = getGroundY();
    if (!state.player.initialized) {
      state.player.x = state.width * 0.22;
      state.player.y = groundY;
      state.player.initialized = true;
    } else {
      state.player.x = Math.min(
        Math.max(state.player.x, state.player.width / 2),
        state.width - state.player.width / 2
      );
      if (state.player.y > groundY) {
        state.player.y = groundY;
        state.player.vy = 0;
        state.player.grounded = true;
      }
    }
  }

  function handleKeyDown(e) {
    if (e.code === "KeyP" || e.code === "Escape") {
      if (state.mode === "playing") {
        state.mode = "paused";
        if (statusMessage) statusMessage.textContent = "Paused — Press P or Esc to resume";
      } else if (state.mode === "paused") {
        state.mode = "playing";
        state.lastTime = 0;
        if (statusMessage) statusMessage.textContent = "Q/E or Drag: Rotor | P: Pause | R: Reset";
      }
      return;
    }

    if (e.code === "Enter") {
      if (state.mode === "title") {
        state.mode = "playing";
        state.lastTime = 0;
        return;
      }
      if (state.mode === "level_complete") {
        loadLevel(state.levelIndex + 1);
        state.mode = "playing";
        return;
      }
      if (state.mode === "victory" || state.mode === "failed") {
        loadLevel(state.mode === "victory" ? 0 : state.levelIndex);
        state.mode = "playing";
        return;
      }
    }

    if (e.code === "ArrowLeft" || e.code === "KeyA") {
      state.keys.left = true;
    } else if (e.code === "ArrowRight" || e.code === "KeyD") {
      state.keys.right = true;
    } else if (e.code === "ArrowUp" || e.code === "KeyW" || e.code === "Space") {
      state.keys.jump = true;
      if (e.code === "Space" || e.code === "ArrowUp") {
        e.preventDefault();
      }
    } else if (e.code === "KeyQ") {
      state.keys.rotateLeft = true;
    } else if (e.code === "KeyE") {
      state.keys.rotateRight = true;
    } else if (e.code === "KeyR") {
      loadLevel(state.allComplete ? 0 : state.levelIndex);
      state.mode = "playing";
    } else if (e.code === "Enter" && state.levelComplete && !state.allComplete) {
      loadLevel(state.levelIndex + 1);
      state.mode = "playing";
    } else if (e.code === "ShiftLeft" || e.code === "ShiftRight") {
      const p = state.player;
      if (p.dashCooldown <= 0 && p.dashTimer <= 0 && state.battery2 >= 35) {
        p.dashTimer = 0.16;
        p.dashCooldown = 1.2;
        state.battery2 = Math.max(0, state.battery2 - 35);
        p.dashDir = state.keys.left ? -1 : state.keys.right ? 1 : p.facing;
        p.facing = p.dashDir;
        p.vy = 0;
        SFX.dash();
      }
    } else if (e.code === "Tab") {
      e.preventDefault();
      if (state.towers.length > 0) {
        state.selectedTowerIndex = (state.selectedTowerIndex + 1) % state.towers.length;
        state.objectives.selectedTower = true;
        if (selectedDisplay) {
          selectedDisplay.textContent = `Tower: ${state.towers[state.selectedTowerIndex].label}`;
        }
      }
    } else if (
      e.code === "Digit1" ||
      e.code === "Digit2" ||
      e.code === "Digit3" ||
      e.code === "Digit4"
    ) {
      const idx = Number(e.code.slice(-1)) - 1;
      if (idx < state.towers.length) {
        state.selectedTowerIndex = idx;
        state.objectives.selectedTower = true;
        if (selectedDisplay) {
          selectedDisplay.textContent = `Tower: ${state.towers[idx].label}`;
        }
      }
    }
  }

  function handleKeyUp(e) {
    if (e.code === "KeyP" || e.code === "Escape") {
      if (state.mode === "playing") {
        state.mode = "paused";
        if (statusMessage) statusMessage.textContent = "Paused — Press P or Esc to resume";
      } else if (state.mode === "paused") {
        state.mode = "playing";
        state.lastTime = 0;
        if (statusMessage) statusMessage.textContent = "Q/E or Drag: Rotor | P: Pause | R: Reset";
      }
      return;
    }

    if (e.code === "Enter") {
      if (state.mode === "title") {
        state.mode = "playing";
        state.lastTime = 0;
        return;
      }
      if (state.mode === "level_complete") {
        loadLevel(state.levelIndex + 1);
        state.mode = "playing";
        return;
      }
      if (state.mode === "victory" || state.mode === "failed") {
        loadLevel(state.mode === "victory" ? 0 : state.levelIndex);
        state.mode = "playing";
        return;
      }
    }

    if (e.code === "ArrowLeft" || e.code === "KeyA") {
      state.keys.left = false;
    } else if (e.code === "ArrowRight" || e.code === "KeyD") {
      state.keys.right = false;
    } else if (e.code === "ArrowUp" || e.code === "KeyW" || e.code === "Space") {
      state.keys.jump = false;
    } else if (e.code === "KeyQ") {
      state.keys.rotateLeft = false;
    } else if (e.code === "KeyE") {
      state.keys.rotateRight = false;
    }
  }

  function updateRotorFromPointer(clientX, clientY) {
    const tower = state.towers[state.selectedTowerIndex];
    if (!tower) return;
    const rect = canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const centerX = state.width * tower.xRatio;
    const centerY = getGroundY() - tower.mastHeight + 6;
    const deg = (Math.atan2(py - centerY, px - centerX) * 180) / Math.PI;
    tower.rotorAngleDeg = Math.max(-60, Math.min(60, deg));
    state.rotorAngleDeg = tower.rotorAngleDeg;
  }

  function handlePointerDown(e) {
    if (state.mode === "title") {
      state.mode = "playing";
      state.lastTime = 0;
      return;
    }
    if (state.mode === "paused") {
      state.mode = "playing";
      state.lastTime = 0;
      return;
    }
    if (state.mode === "level_complete" || (state.levelComplete && !state.allComplete)) {
      loadLevel(state.levelIndex + 1);
      state.mode = "playing";
      return;
    }
    if (state.mode === "victory" || state.mode === "failed") {
      loadLevel(state.mode === "victory" ? 0 : state.levelIndex);
      state.mode = "playing";
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const groundY = getGroundY();

    // Check if the user clicked directly on a tower to select it
    for (let i = 0; i < state.towers.length; i += 1) {
      const t = state.towers[i];
      const tx = state.width * t.xRatio;
      const topY = groundY - t.mastHeight - 24;
      if (Math.abs(px - tx) <= 38 && py >= topY && py <= groundY + 10) {
        state.selectedTowerIndex = i;
        state.objectives.selectedTower = true;
        if (selectedDisplay) {
          selectedDisplay.textContent = `Tower: ${t.label}`;
        }
        break;
      }
    }

    state.mouseDragging = true;
    state.objectives.adjustedRotor = true;
    updateRotorFromPointer(e.clientX, e.clientY);
  }

  function handlePointerMove(e) {
    if (!state.mouseDragging) return;
    updateRotorFromPointer(e.clientX, e.clientY);
  }

  function handlePointerUp() {
    state.mouseDragging = false;
  }

  function spawnSteam(phase = "calm") {
    const { width, height } = state;
    const ventX = width * 0.5;
    const ventY = height * 0.72;

    if (phase === "erupt") {
      // Dense high-velocity geyser plume + water spray
      state.steamParticles.push({
        x: ventX + (Math.random() - 0.5) * 20,
        y: ventY - 12,
        vx: (Math.random() - 0.5) * 55,
        vy: -(240 + Math.random() * 140),
        radius: 12 + Math.random() * 14,
        alpha: 0.55 + Math.random() * 0.25,
        life: 0,
        maxLife: 1.6 + Math.random() * 0.9,
        color: Math.random() < 0.28 ? "45, 212, 191" : "241, 245, 249",
      });
      return;
    }

    if (phase === "rumble") {
      state.steamParticles.push({
        x: ventX + (Math.random() - 0.5) * 28,
        y: ventY - 6,
        vx: (Math.random() - 0.5) * 32,
        vy: -(75 + Math.random() * 45),
        radius: 11 + Math.random() * 10,
        alpha: 0.38 + Math.random() * 0.18,
        life: 0,
        maxLife: 2.0 + Math.random() * 1.0,
        color: "226, 232, 240",
      });
      return;
    }

    state.steamParticles.push({
      x: ventX + (Math.random() - 0.5) * 26,
      y: ventY - 4,
      vx: (Math.random() - 0.5) * 18 + 8,
      vy: -(28 + Math.random() * 26),
      radius: 10 + Math.random() * 10,
      alpha: 0.28 + Math.random() * 0.18,
      life: 0,
      maxLife: 2.8 + Math.random() * 1.8,
      color: "241, 245, 249",
    });
  }

  function updatePlayer(dt) {
    const p = state.player;
    const groundY = getGroundY();
    const cone = getConeBounds();

    // Horizontal input & dash mechanic
    if (p.dashCooldown > 0) {
      p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    }

    if (p.dashTimer > 0) {
      p.dashTimer = Math.max(0, p.dashTimer - dt);
      p.vx = p.dashDir * 620;
      p.vy = 0;
      p.dashTrail.push({ x: p.x, y: p.y, facing: p.facing, alpha: 0.45 });
    } else {
      let moveDir = 0;
      if (state.keys.left) moveDir -= 1;
      if (state.keys.right) moveDir += 1;

      p.vx = moveDir * p.speed;
      if (moveDir !== 0) {
        p.facing = moveDir;
      }

      // Jump
      if (state.keys.jump && p.grounded) {
        p.vy = -p.jumpForce;
        p.grounded = false;
        SFX.jump();
      }

      // Gravity
      p.vy += GRAVITY * dt;
    }

    // Fade dash afterimages
    for (let i = p.dashTrail.length - 1; i >= 0; i -= 1) {
      p.dashTrail[i].alpha -= dt * 2.4;
      if (p.dashTrail[i].alpha <= 0) {
        p.dashTrail.splice(i, 1);
      }
    }

    if (dashDisplay) {
      dashDisplay.textContent = p.dashCooldown > 0
        ? `Dash: ${p.dashCooldown.toFixed(1)}s`
        : "Dash: Ready";
    }

    // Horizontal movement & geyser cone side collision
    const prevX = p.x;
    p.x += p.vx * dt;

    const halfW = p.width / 2;
    const overlapsConeX = p.x + halfW > cone.left && p.x - halfW < cone.right;
    const belowConeTop = p.y > cone.top + 6;
    if (overlapsConeX && belowConeTop) {
      if (prevX < cone.left) {
        p.x = cone.left - halfW;
      } else if (prevX > cone.right) {
        p.x = cone.right + halfW;
      }
      p.vx = 0;
    }

    // Canvas edge collision
    if (p.x - halfW < 0) {
      p.x = halfW;
    } else if (p.x + halfW > state.width) {
      p.x = state.width - halfW;
    }

    // Vertical movement & landing collision (cone, platforms, ground)
    const prevY = p.y;
    p.y += p.vy * dt;
    p.grounded = false;

    const onConeX = p.x + halfW > cone.left + 4 && p.x - halfW < cone.right - 4;
    if (onConeX && prevY <= cone.top + 6 && p.y >= cone.top && p.vy >= 0) {
      p.y = cone.top;
      p.vy = 0;
      p.grounded = true;
    } else {
      let landedOnPlatform = false;
      for (const plat of getPlatforms()) {
        const onPlatX = p.x + halfW > plat.x && p.x - halfW < plat.x + plat.width;
        if (onPlatX && prevY <= plat.y + 6 && p.y >= plat.y && p.vy >= 0) {
          p.y = plat.y;
          p.vy = 0;
          p.grounded = true;
          landedOnPlatform = true;
          break;
        }
      }
      if (!landedOnPlatform && p.y >= groundY) {
        p.y = groundY;
        p.vy = 0;
        p.grounded = true;
      }
    }

    // Environmental hazards
    if (state.hazardTimer > 0) {
      state.hazardTimer = Math.max(0, state.hazardTimer - dt);
      if (state.hazardTimer === 0) state.hazardText = "";
    }

    // 1. Erupting geyser steam column knockback
    if (state.eruptionPhase === "erupt") {
      const ventX = state.width * 0.5;
      if (Math.abs(p.x - ventX) < 34 && p.y <= cone.top + 10) {
        p.vy = -380;
        p.vx = p.x < ventX ? -240 : 240;
        p.grounded = false;
        state.battery = Math.max(0, state.battery - 18 * dt);
        state.hazardText = "Steam Blast!";
        state.hazardTimer = 1.0;
        SFX.hazard();
      }
    }

    // 2. Boiling turquoise hot pool edge hazard
    const poolCx = state.width * 0.5;
    const poolRx = Math.min(state.width * 0.22, 180) - 18;
    if (p.grounded && p.y >= groundY - 2 && Math.abs(p.x - poolCx) < poolRx && Math.abs(p.x - poolCx) > 48) {
      p.vy = -210;
      p.grounded = false;
      state.battery = Math.max(0, state.battery - 12 * dt);
      state.hazardText = "Boiling Pool!";
      state.hazardTimer = 0.8;
    }

    // Animation phase
    if (p.grounded && Math.abs(p.vx) > 1) {
      p.walkPhase += dt * 11;
    } else if (p.grounded) {
      p.walkPhase = 0;
    }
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

    // Drift clouds horizontally across the sky
    for (const cloud of state.clouds) {
      cloud.x += cloud.speed * dt;
      if (cloud.x > 1.15) {
        cloud.x = -0.15;
      }
    }

    // Timed geyser eruption cycle: calm (7s) -> rumble (2s) -> erupt (3s)
    const CYCLE_DURATION = 12;
    state.eruptionCycle = (state.eruptionCycle + dt) % CYCLE_DURATION;
    if (state.eruptionCycle < 7) {
      state.eruptionPhase = "calm";
      state.shakeIntensity = Math.max(0, state.shakeIntensity - dt * 8);
    } else if (state.eruptionCycle < 9) {
      state.eruptionPhase = "rumble";
      state.shakeIntensity = 1.5;
    } else {
      state.eruptionPhase = "erupt";
      state.shakeIntensity = 3.5;
    }

    // Emit steam according to eruption phase
    state.steamTimer += dt;
    const emitInterval =
      state.eruptionPhase === "erupt" ? 0.03 :
      state.eruptionPhase === "rumble" ? 0.09 : 0.16;

    if (state.steamTimer >= emitInterval) {
      state.steamTimer = 0;
      spawnSteam(state.eruptionPhase);
      if (state.eruptionPhase === "erupt") {
        spawnSteam("erupt");
      }
    }

    for (let i = state.steamParticles.length - 1; i >= 0; i -= 1) {
      const p = state.steamParticles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        state.steamParticles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.radius += 14 * dt;
    }

    // Manual rotor angle keyboard control for the selected tower
    const activeTower = state.towers[state.selectedTowerIndex];
    const rotateSpeed = 90;
    if (activeTower) {
      if (state.keys.rotateLeft) {
        activeTower.rotorAngleDeg = Math.max(-60, activeTower.rotorAngleDeg - rotateSpeed * dt);
        state.objectives.adjustedRotor = true;
      }
      if (state.keys.rotateRight) {
        activeTower.rotorAngleDeg = Math.min(60, activeTower.rotorAngleDeg + rotateSpeed * dt);
        state.objectives.adjustedRotor = true;
      }
      state.rotorAngleDeg = activeTower.rotorAngleDeg;
    }
    if (angleDisplay) {
      angleDisplay.textContent = `Rotor: ${Math.round(state.rotorAngleDeg)}°`;
    }

    let totalWind = 0;
    let minWind = Infinity;
    let maxWind = -Infinity;
    for (const tower of state.towers) {
      tower.update(dt, state.elapsed);
      totalWind += tower.windSpeed;
      if (tower.windSpeed < minWind) minWind = tower.windSpeed;
      if (tower.windSpeed > maxWind) maxWind = tower.windSpeed;
    }
    const avgWind = state.towers.length > 0 ? totalWind / state.towers.length : 0;
    const windSpread = state.towers.length > 1 ? maxWind - minWind : 0;
    state.windSpread = windSpread;

    if (windDisplay) {
      windDisplay.textContent = `${avgWind.toFixed(2)} m/s`;
    }
    if (windGaugeFill) {
      windGaugeFill.style.width = `${Math.min(100, (avgWind / 10) * 100)}%`;
    }

    // Dual-battery energy & recharge system
    // B1 (Core/Rotor): drains while adjusting rotors, recharges gently when idle
    // B2 (Mobility/Dash): consumed on dash, steadily recharges over time
    const rotating = state.keys.rotateLeft || state.keys.rotateRight || state.mouseDragging;
    if (!state.allComplete) {
      if (rotating) {
        state.battery = Math.max(0, state.battery - 3.2 * dt);
      } else {
        state.battery = Math.min(100, state.battery + 1.4 * dt);
      }
      state.battery2 = Math.min(100, state.battery2 + 12 * dt);
    }

    const updateBatteryUI = (value, fillEl, textEl) => {
      if (textEl) textEl.textContent = `${Math.round(value)}%`;
      if (fillEl) {
        fillEl.style.width = `${value}%`;
        if (value < 25) {
          fillEl.style.backgroundColor = "#f87171";
        } else if (value < 50) {
          fillEl.style.backgroundColor = "#facc15";
        } else {
          fillEl.style.backgroundColor = "#4ade80";
        }
      }
    };

    updateBatteryUI(state.battery, batteryFill, batteryDisplay);
    updateBatteryUI(state.battery2, battery2Fill, battery2Display);

    // Warnings indicator
    const level = LEVELS[state.levelIndex];
    const spreadOk = !level || !level.maxSpread || windSpread <= level.maxSpread;
    const inRange = level
      ? avgWind >= level.targetMin && avgWind <= level.targetMax && spreadOk
      : false;
    if (warningBanner) {
      warningBanner.classList.remove("warn", "danger");
      if (state.hazardText) {
        warningBanner.textContent = state.hazardText;
        warningBanner.classList.add("danger");
      } else if (state.battery <= 0) {
        warningBanner.textContent = "Battery Depleted";
        warningBanner.classList.add("danger");
      } else if (state.eruptionPhase === "erupt") {
        warningBanner.textContent = "Geyser Erupting!";
        warningBanner.classList.add("danger");
      } else if (state.eruptionPhase === "rumble") {
        warningBanner.textContent = "Vent Rumbling";
        warningBanner.classList.add("warn");
      } else if (state.battery < 25) {
        warningBanner.textContent = "Low Battery";
        warningBanner.classList.add("danger");
      } else if (avgWind > 7.2) {
        warningBanner.textContent = "High Wind";
        warningBanner.classList.add("danger");
      } else if (!spreadOk && !state.allComplete) {
        warningBanner.textContent = `Imbalanced (${windSpread.toFixed(1)}>${level.maxSpread.toFixed(1)})`;
        warningBanner.classList.add("warn");
      } else if (!inRange && !state.allComplete) {
        warningBanner.textContent = "Out of Range";
        warningBanner.classList.add("warn");
      } else {
        warningBanner.textContent = "Nominal";
      }
    }

    // Failure condition: core battery depleted
    if (state.mode === "playing" && state.battery <= 0) {
      state.mode = "failed";
      if (statusMessage) {
        statusMessage.textContent = "Core battery depleted! Press R or Enter to restart.";
        statusMessage.classList.remove("target-met");
      }
      return;
    }

    // Configuration puzzle check
    if (!state.allComplete && !state.levelComplete && level) {
      if (inRange) {
        state.syncProgress = Math.min(1, state.syncProgress + dt / level.holdSeconds);
        if (windDisplay) windDisplay.classList.add("target-met");
        if (state.syncProgress >= 1) {
          state.objectives.calibrated = true;
          SFX.complete();
          if (state.levelIndex + 1 < LEVELS.length) {
            state.levelComplete = true;
            state.mode = "level_complete";
            if (statusMessage) {
              statusMessage.textContent = "Level complete! Press Enter or Click to continue.";
              statusMessage.classList.add("target-met");
            }
          } else {
            state.allComplete = true;
            state.mode = "victory";
            if (statusMessage) {
              statusMessage.textContent = "All levels calibrated! Press R or Click to replay.";
              statusMessage.classList.add("target-met");
            }
          }
        }
      } else {
        state.syncProgress = Math.max(0, state.syncProgress - dt * 0.6);
        if (windDisplay) windDisplay.classList.remove("target-met");
      }
    }

    if (syncDisplay) {
      syncDisplay.textContent = `Lock: ${Math.round(state.syncProgress * 100)}%`;
    }

    updatePlayer(dt);
  }

  function drawSky(width, height) {
    const sky = ctx.createLinearGradient(0, 0, 0, height * 0.7);
    sky.addColorStop(0, "#1e3a5f");
    sky.addColorStop(0.55, "#4b7fa3");
    sky.addColorStop(1, "#e8c89e");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    // Low warm sun glow
    const sunX = width * 0.76;
    const sunY = height * 0.28;
    const sunGlow = ctx.createRadialGradient(
      sunX,
      sunY,
      8,
      sunX,
      sunY,
      Math.min(width, height) * 0.26
    );
    sunGlow.addColorStop(0, "rgba(255, 244, 214, 0.95)");
    sunGlow.addColorStop(0.2, "rgba(255, 224, 150, 0.45)");
    sunGlow.addColorStop(1, "rgba(255, 224, 150, 0)");
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, Math.min(width, height) * 0.26, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawClouds(width, height) {
    ctx.fillStyle = "rgba(255, 248, 236, 0.45)";
    for (const cloud of state.clouds) {
      const cx = cloud.x * width;
      const cy = cloud.y * height;
      const r = 24 * cloud.scale;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.arc(cx + r * 0.9, cy - r * 0.25, r * 0.85, 0, Math.PI * 2);
      ctx.arc(cx + r * 1.8, cy + r * 0.05, r * 0.72, 0, Math.PI * 2);
      ctx.arc(cx - r * 0.85, cy + r * 0.1, r * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawMountains(width, height) {
    ctx.fillStyle = "#3f586e";
    ctx.beginPath();
    ctx.moveTo(0, height * 0.68);
    ctx.lineTo(width * 0.14, height * 0.44);
    ctx.lineTo(width * 0.29, height * 0.56);
    ctx.lineTo(width * 0.46, height * 0.39);
    ctx.lineTo(width * 0.63, height * 0.54);
    ctx.lineTo(width * 0.81, height * 0.42);
    ctx.lineTo(width, height * 0.57);
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#4b5563";
    ctx.beginPath();
    ctx.moveTo(0, height * 0.72);
    ctx.lineTo(width * 0.18, height * 0.55);
    ctx.lineTo(width * 0.36, height * 0.64);
    ctx.lineTo(width * 0.58, height * 0.53);
    ctx.lineTo(width * 0.78, height * 0.62);
    ctx.lineTo(width, height * 0.58);
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();
  }

  function drawGroundAndGeyser(width, height) {
    const groundTop = height * 0.72;

    const ground = ctx.createLinearGradient(0, groundTop - 20, 0, height);
    ground.addColorStop(0, "#8c7355");
    ground.addColorStop(0.4, "#6e5a45");
    ground.addColorStop(1, "#3b3026");
    ctx.fillStyle = ground;
    ctx.beginPath();
    ctx.moveTo(0, groundTop + 8);
    ctx.quadraticCurveTo(width * 0.25, groundTop - 22, width * 0.5, groundTop);
    ctx.quadraticCurveTo(width * 0.75, groundTop - 18, width, groundTop + 12);
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();

    const cx = width * 0.5;
    const cy = groundTop + 10;
    const poolRx = Math.min(width * 0.22, 180);
    const poolRy = 22;

    ctx.fillStyle = "#d9c29c";
    ctx.beginPath();
    ctx.ellipse(cx, cy + 4, poolRx + 16, poolRy + 9, 0, 0, Math.PI * 2);
    ctx.fill();

    const pool = ctx.createRadialGradient(cx, cy, 8, cx, cy, poolRx);
    pool.addColorStop(0, "#2dd4bf");
    pool.addColorStop(0.6, "#0d9488");
    pool.addColorStop(1, "#b4976a");
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.ellipse(cx, cy, poolRx, poolRy, 0, 0, Math.PI * 2);
    ctx.fill();

    // Geyser cone / vent mound
    ctx.fillStyle = "#5c4d3e";
    ctx.beginPath();
    ctx.moveTo(cx - 58, groundTop + 10);
    ctx.quadraticCurveTo(cx - 34, groundTop - 26, cx - 20, groundTop - 18);
    ctx.lineTo(cx + 20, groundTop - 18);
    ctx.quadraticCurveTo(cx + 34, groundTop - 26, cx + 58, groundTop + 10);
    ctx.closePath();
    ctx.fill();

    // Dark vent opening
    ctx.fillStyle = "#1c1917";
    ctx.beginPath();
    ctx.ellipse(cx, groundTop - 16, 18, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Elevated geothermal rock platforms
    for (const plat of getPlatforms()) {
      ctx.fillStyle = "#5c4d3e";
      ctx.beginPath();
      ctx.roundRect(plat.x, plat.y, plat.width, plat.height, 6);
      ctx.fill();
      ctx.fillStyle = "#b4976a";
      ctx.fillRect(plat.x + 6, plat.y, plat.width - 12, 4);
    }

    const rocks = [
      { x: 0.14, y: 0.82, rx: 22, ry: 12 },
      { x: 0.24, y: 0.78, rx: 14, ry: 8 },
      { x: 0.77, y: 0.8, rx: 26, ry: 13 },
      { x: 0.87, y: 0.86, rx: 18, ry: 10 },
    ];
    ctx.fillStyle = "#4f4236";
    for (const r of rocks) {
      ctx.beginPath();
      ctx.ellipse(width * r.x, height * r.y, r.rx, r.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSteam() {
    for (const p of state.steamParticles) {
      const progress = p.life / p.maxLife;
      const fade = (1 - progress) * p.alpha;
      ctx.fillStyle = `rgba(${p.color || "241, 245, 249"}, ${fade.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlayer() {
    const p = state.player;
    const isMoving = p.grounded && Math.abs(p.vx) > 1;
    const swing = isMoving ? Math.sin(p.walkPhase) * 8 : 0;
    const idleBob = p.grounded && !isMoving ? Math.sin(state.elapsed * 3) * 1.5 : 0;

    // Dash afterimage trail
    for (const ghost of p.dashTrail) {
      ctx.save();
      ctx.globalAlpha = ghost.alpha;
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath();
      ctx.roundRect(ghost.x - 10, ghost.y - 34, 20, 26, 6);
      ctx.fill();
      ctx.restore();
    }

    // Ground shadow
    const shadowScale = Math.max(0.45, 1 - (getGroundY() - p.y) / 140);
    ctx.fillStyle = "rgba(15, 23, 42, 0.3)";
    ctx.beginPath();
    ctx.ellipse(p.x, getGroundY() + 2, 13 * shadowScale, 4 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(p.x, p.y + idleBob);
    ctx.scale(p.facing, 1);

    // Legs
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";

    ctx.beginPath();
    ctx.moveTo(-4, -14);
    ctx.lineTo(-4 + swing, -2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(4, -14);
    ctx.lineTo(4 - swing, -2);
    ctx.stroke();

    // Torso (explorer jacket)
    ctx.fillStyle = "#f97316";
    ctx.beginPath();
    ctx.roundRect(-10, -32, 20, 20, 6);
    ctx.fill();

    // Arm swinging
    ctx.strokeStyle = "#fb923c";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, -28);
    ctx.lineTo(-swing * 0.9 + 2, -16);
    ctx.stroke();

    // Head
    ctx.fillStyle = "#fde68a";
    ctx.beginPath();
    ctx.arc(0, -39, 9, 0, Math.PI * 2);
    ctx.fill();

    // Safety helmet / cap
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.arc(0, -41, 9.5, Math.PI, 0);
    ctx.closePath();
    ctx.fill();

    // Eye
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.arc(3.5, -39, 1.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawTutorialOverlay(width) {
    const level = LEVELS[state.levelIndex];
    if (!level) return;

    if (
      state.mode === "title" ||
      state.mode === "paused" ||
      state.mode === "victory" ||
      state.mode === "failed"
    ) {
      const boxW = Math.min(400, width - 32);
      const boxH = 96;
      const boxX = (width - boxW) / 2;
      const boxY = state.height * 0.34;

      const heading =
        state.mode === "title" ? "Geyser Anemometer" :
        state.mode === "paused" ? "Paused" :
        state.mode === "failed" ? "System Failure" : "Mission Complete!";
      const sub =
        state.mode === "title" ? "Press Enter or Click to Start" :
        state.mode === "paused" ? "Press P / Esc / Click to Resume" :
        state.mode === "failed" ? "Core battery depleted — Press Enter, R, or Click to Restart" :
        "Press Enter, R, or Click to Replay";

      ctx.save();
      ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
      ctx.strokeStyle =
        state.mode === "victory" ? "#4ade80" :
        state.mode === "failed" ? "#f87171" : "#38bdf8";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxW, boxH, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle =
        state.mode === "victory" ? "#4ade80" :
        state.mode === "failed" ? "#f87171" : "#e2e8f0";
      ctx.font = "bold 20px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(heading, width / 2, boxY + 34);

      ctx.fillStyle = "#cbd5e1";
      ctx.font = "13px system-ui, sans-serif";
      ctx.fillText(sub, width / 2, boxY + 64);
      ctx.restore();
      return;
    }

    if (state.levelComplete && !state.allComplete) {
      const boxW = Math.min(380, width - 32);
      const boxH = 88;
      const boxX = (width - boxW) / 2;
      const boxY = state.height * 0.32;

      ctx.save();
      ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
      ctx.strokeStyle = "#4ade80";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxW, boxH, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#4ade80";
      ctx.font = "bold 18px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`Level ${state.levelIndex + 1} Complete!`, width / 2, boxY + 32);

      ctx.fillStyle = "#e2e8f0";
      ctx.font = "13px system-ui, sans-serif";
      ctx.fillText("Press Enter or Click to start Level 2 →", width / 2, boxY + 60);
      ctx.restore();
      return;
    }

    if (!level.tutorial || state.allComplete) return;

    const lines = [
      ...level.tutorial,
      `${state.objectives.selectedTower ? "✓" : "○"} Select a tower   ${state.objectives.adjustedRotor ? "✓" : "○"} Adjust rotor   ${state.objectives.calibrated ? "✓" : "○"} Lock wind target`,
    ];
    const boxW = Math.min(500, width - 32);
    const lineH = 18;
    const boxH = lines.length * lineH + 18;
    const boxX = (width - boxW) / 2;
    const boxY = 74;

    ctx.save();
    ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
    ctx.strokeStyle = "rgba(56, 189, 248, 0.45)";
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.font = "12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < lines.length; i += 1) {
      ctx.fillStyle = i === lines.length - 1 ? "#7dd3fc" : "#e2e8f0";
      ctx.fillText(lines[i], width / 2, boxY + 14 + i * lineH + 4);
    }
    ctx.restore();
  }

  function render() {
    const { width, height } = state;

    ctx.save();
    if (state.mode === "playing" && state.shakeIntensity > 0) {
      const sx = (Math.random() - 0.5) * state.shakeIntensity * 2;
      const sy = (Math.random() - 0.5) * state.shakeIntensity * 2;
      ctx.translate(sx, sy);
    }

    drawSky(width, height);
    drawClouds(width, height);
    drawMountains(width, height);
    drawSteam();
    drawGroundAndGeyser(width, height);
    for (let i = 0; i < state.towers.length; i += 1) {
      state.towers[i].draw(ctx, width, getGroundY(), i === state.selectedTowerIndex);
    }
    drawPlayer();
    ctx.restore();

    drawTutorialOverlay(width);
  }

  function loop(timestamp) {
    if (!state.running) return;

    if (state.lastTime === 0) {
      state.lastTime = timestamp;
    }

    // Clamp delta time to avoid huge jumps when switching tabs
    const dt = Math.min((timestamp - state.lastTime) / 1000, 0.05);
    state.lastTime = timestamp;

    if (state.mode === "playing") {
      update(dt);
    }
    syncMenuVisibility();
    render();

    state.rafId = window.requestAnimationFrame(loop);
  }

  function start() {
    if (state.running) return;
    initTowers();
    resizeCanvas();
    state.running = true;
    state.lastTime = 0;
    syncMenuVisibility();

    if (btnStart) {
      btnStart.addEventListener("click", () => {
        loadLevel(0);
        state.mode = "playing";
        state.lastTime = 0;
        syncMenuVisibility();
      });
    }
    if (btnLevel1) {
      btnLevel1.addEventListener("click", () => {
        loadLevel(0);
        state.mode = "playing";
        state.lastTime = 0;
        syncMenuVisibility();
      });
    }
    if (btnLevel2) {
      btnLevel2.addEventListener("click", () => {
        loadLevel(1);
        state.mode = "playing";
        state.lastTime = 0;
        syncMenuVisibility();
      });
    }
    if (btnPause) {
      btnPause.addEventListener("click", () => {
        if (state.mode === "playing") {
          state.mode = "paused";
        } else if (state.mode === "paused") {
          state.mode = "playing";
          state.lastTime = 0;
        }
        syncMenuVisibility();
      });
    }
    if (btnRestart) {
      btnRestart.addEventListener("click", () => {
        loadLevel(state.allComplete ? 0 : state.levelIndex);
        state.mode = "playing";
        state.lastTime = 0;
        syncMenuVisibility();
      });
    }
    if (btnMenu) {
      btnMenu.addEventListener("click", () => {
        state.mode = "title";
        syncMenuVisibility();
      });
    }
    if (btnMute) {
      btnMute.addEventListener("click", () => {
        SFX.muted = !SFX.muted;
        btnMute.textContent = SFX.muted ? "Sound: Off" : "Sound: On";
      });
    }

    state.rafId = window.requestAnimationFrame(loop);
  }

  window.addEventListener("resize", resizeCanvas);
  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("keyup", handleKeyUp);
  canvas.addEventListener("pointerdown", handlePointerDown);
  window.addEventListener("pointermove", handlePointerMove);
  window.addEventListener("pointerup", handlePointerUp);
  document.addEventListener("DOMContentLoaded", start);
})();
