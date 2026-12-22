(() => {
  'use strict';

  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  // UI Elements
  const hudEl = document.getElementById('hud');
  const hudLevel = document.getElementById('hud-level');
  const hudPos = document.getElementById('hud-position');
  const hudDistance = document.getElementById('hud-distance');
  const hudScore = document.getElementById('hud-score');
  const hudCoins = document.getElementById('hud-coins');
  const progressFill = document.getElementById('progress-fill');
  const progressMarkers = document.getElementById('progress-racer-markers');
  const balanceNeedle = document.getElementById('balance-needle');
  const powerupHud = document.getElementById('powerup-hud');
  const muteBtn = document.getElementById('mute-btn');
  const pauseBtn = document.getElementById('pause-btn');

  const startScreen = document.getElementById('start-screen');
  const pauseScreen = document.getElementById('pause-screen');
  const resumeBtn = document.getElementById('resume-btn');
  const pauseRestartBtn = document.getElementById('pause-restart-btn');
  const pauseHomeBtn = document.getElementById('pause-home-btn');
  const finishScreen = document.getElementById('finish-screen');
  const fallScreen = document.getElementById('fall-screen');
  const fallMessage = document.getElementById('fall-message');
  const fallDistance = document.getElementById('fall-distance');
  const fallCoins = document.getElementById('fall-coins');
  const fallScore = document.getElementById('fall-score');
  const fallHighScore = document.getElementById('fall-high-score');
  const fallRestartBtn = document.getElementById('fall-restart-btn');
  const fallHomeBtn = document.getElementById('fall-home-btn');
  const startBtn = document.getElementById('start-btn');
  const startL2Btn = document.getElementById('start-l2-btn');
  const startL3Btn = document.getElementById('start-l3-btn');
  const nextLevelBtn = document.getElementById('next-level-btn');
  const restartBtn = document.getElementById('restart-btn');
  const colorBtns = document.querySelectorAll('.color-btn');
  const homeMuteBtn = document.getElementById('home-mute-btn');
  const instructionsBtn = document.getElementById('instructions-btn');
  const instructionsModal = document.getElementById('instructions-modal');
  const closeInstructionsBtn = document.getElementById('close-instructions-btn');

  const finishMedal = document.getElementById('finish-medal');
  const finishTitle = document.getElementById('finish-title');
  const finishSubtitle = document.getElementById('finish-subtitle');
  const statDistance = document.getElementById('stat-distance');
  const statCoins = document.getElementById('stat-coins');
  const statTricks = document.getElementById('stat-tricks');
  const statScore = document.getElementById('stat-score');

  const touchControls = document.getElementById('touch-controls');

  // World Constants
  const WIDTH = canvas.width;
  const HEIGHT = canvas.height;
  const GROUND_Y = 468;
  const GRAVITY = 1950;
  let currentLevel = 1;
  let RACE_DISTANCE = 9000; // 9000 for Level 1, 13000 for Level 2, 16000 for Level 3
  const completedLevels = new Set(
    JSON.parse(sessionStorage.getItem('skateSprintCompleted') || '[]')
  );

  // Game State
  let gameState = 'menu'; // 'menu' | 'countdown' | 'racing' | 'finished'
  let muted = false;
  let selectedColor = '#ff4757';
  let selectedDeck = '#ffa502';

  let raceTime = 0;
  let countdownTimer = 0;
  let cameraX = 0;
  let lastTimestamp = 0;

  // Input State
  const keys = {
    right: false,
    left: false,
    up: false,
    down: false,
  };
  let jumpPressedThisFrame = false;

  // Audio Context (Web Audio API synth)
  let audioCtx = null;
  function ensureAudio() {
    if (!audioCtx && (window.AudioContext || window.webkitAudioContext)) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
  }

  function playTone(freq, duration, type = 'sine', volume = 0.12, slideTo = null) {
    if (muted || !audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  const sfx = {
    jump: () => playTone(220, 0.14, 'triangle', 0.15, 480),
    trick: () => playTone(440, 0.18, 'sine', 0.14, 880),
    coin: () => {
      playTone(880, 0.08, 'sine', 0.12);
      setTimeout(() => playTone(1175, 0.12, 'sine', 0.12), 60);
    },
    boost: () => playTone(300, 0.28, 'sawtooth', 0.1, 900),
    hit: () => playTone(140, 0.22, 'square', 0.14, 65),
    beep: (high = false) => playTone(high ? 880 : 440, 0.16, 'triangle', 0.15),
    win: () => {
      [523, 659, 784, 1046].forEach((f, i) => {
        setTimeout(() => playTone(f, 0.22, 'triangle', 0.15), i * 110);
      });
    },
  };

  // Entities
  let player = null;
  let racers = [];
  let obstacles = [];
  let ramps = [];
  let boostPads = [];
  let coins = [];
  let powerUps = [];
  let particles = [];
  let floatingTexts = [];
  let clouds = [];

  function initClouds() {
    clouds = [];
    for (let i = 0; i < 12; i++) {
      clouds.push({
        x: Math.random() * WIDTH * 1.5,
        y: 45 + Math.random() * 140,
        scale: 0.6 + Math.random() * 0.7,
        speed: 12 + Math.random() * 18,
      });
    }
  }

  function createRacer({ name, isPlayer, color, deckColor, laneOffset, baseMaxSpeed, accel }) {
    return {
      name,
      isPlayer,
      color,
      deckColor,
      laneOffset,
      x: 120,
      y: GROUND_Y + laneOffset,
      vy: 0,
      vx: 0,
      baseMaxSpeed,
      accel,
      onGround: true,
      crouching: false,
      trickAngle: 0,
      doingTrick: false,
      tricksLanded: 0,
      coins: 0,
      bonusScore: 0,
      combo: 0,
      topSpeed: 0,
      boostTimer: 0,
      shieldTimer: 0,
      magnetTimer: 0,
      stumbleTimer: 0,
      balance: 0,
      balanceDriftDir: 1,
      animTilt: 0,
      landingSquash: 0,
      fallTimer: 0,
      wheelAngle: 0,
      finished: false,
      finishTime: 0,
      aiJumpCooldown: 0,
    };
  }

  function generateTrack() {
    obstacles = [];
    ramps = [];
    boostPads = [];
    coins = [];
    powerUps = [];

    const spacing =
      currentLevel === 1
        ? 520 + Math.random() * 240
        : currentLevel === 2
        ? 360 + Math.random() * 220
        : 310 + Math.random() * 170;
    const startX = currentLevel === 1 ? 900 : 750;

    // Generate ramps, boost pads, obstacles, power-ups, and coin arcs
    for (let x = startX; x < RACE_DISTANCE - 500; x += spacing) {
      // Occasional power-up spawn
      if (Math.random() < 0.25) {
        const pTypes = ['boost', 'shield', 'magnet'];
        const pType = pTypes[Math.floor(Math.random() * pTypes.length)];
        powerUps.push({
          x: x - 160,
          y: GROUND_Y - 52,
          type: pType,
          collected: false,
          bob: Math.random() * Math.PI * 2,
        });
      }
      const roll = Math.random();
      if (roll < 0.36) {
        // Ramp + Coin Arc
        ramps.push({ x, width: 120, height: 50 });
        for (let i = 0; i < 5; i++) {
          const cx = x + 135 + i * 48;
          const cy = GROUND_Y - 85 - Math.sin((i / 4) * Math.PI) * 90;
          coins.push({ x: cx, y: cy, collected: false, bob: Math.random() * Math.PI * 2 });
        }
      } else if (roll < 0.64) {
        // Boost Pad
        boostPads.push({ x, width: 115 });
        coins.push({ x: x + 40, y: GROUND_Y - 36, collected: false, bob: 0 });
        coins.push({ x: x + 90, y: GROUND_Y - 36, collected: false, bob: 1 });
      } else {
        // Level 1: simple obstacles; Level 2: static + moving obstacles
        const types =
          currentLevel === 1
            ? ['cone', 'crate']
            : ['cone', 'crate', 'barrier', 'roller', 'bouncer'];
        const type = types[Math.floor(Math.random() * types.length)];
        const dims = {
          cone: { width: 34, height: 42 },
          crate: { width: 46, height: 44 },
          barrier: { width: 58, height: 46 },
          roller: { width: 38, height: 38 },
          bouncer: { width: 36, height: 36 },
        }[type];
        obstacles.push({
          x,
          baseX: x,
          y: GROUND_Y,
          type,
          width: dims.width,
          height: dims.height,
          speed: type === 'roller' ? -95 : 2.2 + Math.random() * 0.8,
          phase: Math.random() * Math.PI * 2,
          hit: false,
        });
        // Coin above obstacle to reward jumping
        coins.push({ x: x + dims.width / 2, y: GROUND_Y - 108, collected: false, bob: Math.random() * 3 });
      }
    }
  }

  function resetGame(level = currentLevel) {
    currentLevel = level;
    RACE_DISTANCE = currentLevel === 1 ? 9000 : currentLevel === 2 ? 13000 : 16000;
    raceTime = 0;
    countdownTimer = 3.0;
    cameraX = 0;
    particles = [];
    floatingTexts = [];

    player = createRacer({
      name: 'You',
      isPlayer: true,
      color: selectedColor,
      deckColor: selectedDeck,
      laneOffset: 8,
      baseMaxSpeed: currentLevel === 1 ? 640 : currentLevel === 2 ? 695 : 745,
      accel: currentLevel === 1 ? 520 : currentLevel === 2 ? 560 : 610,
    });

    const aiConfigs =
      currentLevel === 1
        ? [
            { name: 'Roxy', color: '#ff6b81', deckColor: '#70a1ff', laneOffset: -18, baseMaxSpeed: 545, accel: 430 },
            { name: 'Kai', color: '#ffa502', deckColor: '#2ed573', laneOffset: -6, baseMaxSpeed: 565, accel: 450 },
            { name: 'Zed', color: '#5352ed', deckColor: '#ff4757', laneOffset: 20, baseMaxSpeed: 530, accel: 420 },
          ]
        : currentLevel === 2
        ? [
            { name: 'Roxy', color: '#ff6b81', deckColor: '#70a1ff', laneOffset: -18, baseMaxSpeed: 635, accel: 500 },
            { name: 'Kai', color: '#ffa502', deckColor: '#2ed573', laneOffset: -6, baseMaxSpeed: 655, accel: 520 },
            { name: 'Zed', color: '#5352ed', deckColor: '#ff4757', laneOffset: 20, baseMaxSpeed: 620, accel: 490 },
          ]
        : [
            { name: 'Roxy', color: '#ff6b81', deckColor: '#70a1ff', laneOffset: -18, baseMaxSpeed: 690, accel: 550 },
            { name: 'Kai', color: '#ffa502', deckColor: '#2ed573', laneOffset: -6, baseMaxSpeed: 710, accel: 570 },
            { name: 'Zed', color: '#5352ed', deckColor: '#ff4757', laneOffset: 20, baseMaxSpeed: 680, accel: 540 },
          ];

    racers = [player, ...aiConfigs.map((cfg) => createRacer({ ...cfg, isPlayer: false }))];

    generateTrack();
    initClouds();
    buildProgressMarkers();

    hudEl.classList.remove('hidden');
    startScreen.classList.add('hidden');
    finishScreen.classList.add('hidden');
    if (fallScreen) fallScreen.classList.add('hidden');
    if (pauseScreen) pauseScreen.classList.add('hidden');
    if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
      touchControls.classList.remove('hidden');
    }

    gameState = 'countdown';
    sfx.beep(false);
  }

  function buildProgressMarkers() {
    progressMarkers.innerHTML = '';
    racers.forEach((r) => {
      const dot = document.createElement('div');
      dot.className = 'racer-dot';
      dot.style.background = r.color;
      dot.style.zIndex = r.isPlayer ? '5' : '2';
      r._markerEl = dot;
      progressMarkers.appendChild(dot);
    });
  }

  // Particles & Floating Text
  function spawnParticles(x, y, color, count = 8, speed = 160) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const mag = (0.3 + Math.random() * 0.7) * speed;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag - 40,
        size: 3 + Math.random() * 5,
        color,
        life: 0.4 + Math.random() * 0.3,
        maxLife: 0.7,
      });
    }
  }

  function spawnFloatingText(x, y, text, color = '#ffd32a') {
    floatingTexts.push({
      x,
      y,
      text,
      color,
      life: 0.9,
      maxLife: 0.9,
    });
  }

  // Update Logic
  let lastCountdownInt = 3;
  function update(dt) {
    // Move clouds
    clouds.forEach((c) => {
      c.x -= c.speed * dt;
      if (c.x < -160) c.x = WIDTH + 120;
    });

    if (gameState === 'countdown') {
      countdownTimer -= dt;
      const currentInt = Math.ceil(countdownTimer);
      if (currentInt !== lastCountdownInt && currentInt > 0) {
        lastCountdownInt = currentInt;
        sfx.beep(false);
      }
      if (countdownTimer <= 0) {
        gameState = 'racing';
        sfx.beep(true);
        spawnFloatingText(player.x + 40, player.y - 90, 'GO!', '#2ed573');
      }
      return;
    }

    if (gameState === 'fallen') {
      player.fallTimer += dt;
      // Update particles during fall
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 400 * dt;
        p.life -= dt;
        if (p.life <= 0) particles.splice(i, 1);
      }
      return;
    }

    if (gameState !== 'racing') return;

    raceTime += dt;

    // Update moving obstacles smoothly & predictably
    obstacles.forEach((obs) => {
      if (obs.type === 'roller') {
        obs.x += obs.speed * dt;
      } else if (obs.type === 'bouncer') {
        obs.x = obs.baseX + Math.sin(raceTime * obs.speed + obs.phase) * 75;
        obs.y = GROUND_Y - Math.abs(Math.sin(raceTime * (obs.speed * 1.4) + obs.phase)) * 68;
      }
    });

    racers.forEach((r) => updateRacer(r, dt));

    // Camera follows player smoothly
    const targetCamX = Math.max(0, player.x - 260);
    cameraX += (targetCamX - cameraX) * Math.min(1, dt * 10);

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 400 * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    // Update floating texts
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const ft = floatingTexts[i];
      ft.y -= 48 * dt;
      ft.life -= dt;
      if (ft.life <= 0) floatingTexts.splice(i, 1);
    }

    updateHUD();
    jumpPressedThisFrame = false;
  }

  function updateRacer(r, dt) {
    const groundLevel = GROUND_Y + r.laneOffset;

    if (r.boostTimer > 0) r.boostTimer -= dt;
    if (r.shieldTimer > 0) r.shieldTimer -= dt;
    if (r.magnetTimer > 0) r.magnetTimer -= dt;
    if (r.stumbleTimer > 0) r.stumbleTimer -= dt;
    if (r.aiJumpCooldown > 0) r.aiJumpCooldown -= dt;

    // Determine controls
    let push = false;
    let brake = false;
    let jump = false;
    let crouch = false;

    if (r.isPlayer) {
      push = keys.right;
      brake = keys.left;
      jump = jumpPressedThisFrame;
      crouch = keys.down && r.onGround;
    } else {
      // AI Logic
      push = true;
      // Check upcoming obstacles
      const aheadObs = obstacles.find((o) => !o.hit && o.x > r.x + 20 && o.x < r.x + 150);
      if (aheadObs && r.onGround && r.aiJumpCooldown <= 0) {
        jump = Math.random() < 0.85;
        r.aiJumpCooldown = 0.6;
      }
      // Occasional AI trick on ramp
      if (!r.onGround && !r.doingTrick && r.vy < -180 && Math.random() < 0.04) {
        jump = true;
      }
    }

    r.crouching = crouch;

    // Balance & Stability System (Player)
    if (r.isPlayer && r.stumbleTimer <= 0) {
      if (r.shieldTimer > 0) {
        // Balance Protection keeps skater steady near center
        r.balance *= Math.max(0, 1 - 6 * dt);
      } else {
        const speedFactor = 0.6 + (r.vx / r.baseMaxSpeed) * 0.7;
        // Subtle natural wobble that shifts direction periodically
        if (Math.random() < 0.015) {
          r.balanceDriftDir *= -1;
        }
        const drift = (Math.sin(raceTime * 2.4) * 24 + r.balanceDriftDir * 16) * speedFactor;
        r.balance += drift * dt;

        // Player corrects balance with Left / Right controls
        if (keys.left) r.balance -= 115 * dt;
        if (keys.right) r.balance += 115 * dt;

        // Gentle centering assist when not actively drifting hard
        if (!keys.left && !keys.right) {
          r.balance *= Math.max(0, 1 - 0.55 * dt);
        }

        // Wipeout if balance hits extreme edge
        if (Math.abs(r.balance) >= 100) {
          triggerPlayerFall('You lost your balance! Keep steady with Left/Right controls.');
          return;
        }
      }
    }

    // Horizontal movement: continuous rolling + smooth acceleration + gradual race progression
    const progress = Math.min(1, r.x / RACE_DISTANCE);
    const progressSpeedBonus = progress * 55;
    const minCruiseSpeed = (r.isPlayer ? 280 : 320) + progress * 35;
    const maxSpd =
      r.baseMaxSpeed +
      progressSpeedBonus +
      (r.boostTimer > 0 ? 240 : 0) +
      (r.crouching ? 45 : 0) -
      (r.stumbleTimer > 0 ? 220 : 0);

    let targetVx = minCruiseSpeed;
    if (push) {
      targetVx = maxSpd;
    } else if (brake) {
      targetVx = 140;
    }

    const accelRate = push ? 3.2 : brake ? 4.5 : 2.0;
    r.vx += (targetVx - r.vx) * Math.min(1, accelRate * dt);
    r.vx = Math.max(120, Math.min(maxSpd, r.vx));
    r.x = Math.max(80, Math.min(RACE_DISTANCE + 160, r.x + r.vx * dt));
    r.wheelAngle += (r.vx * dt) / 10;

    if (r.isPlayer) {
      const kmh = Math.round((r.vx / 640) * 48);
      if (kmh > r.topSpeed) r.topSpeed = kmh;
    }

    if (r.landingSquash > 0) {
      r.landingSquash = Math.max(0, r.landingSquash - dt * 5.5);
    }

    // Jump (only when on the ground — prevents repeated mid-air jumping)
    if (jump && r.onGround) {
      r.vy = -700;
      r.onGround = false;
      r.doingTrick = false;
      r.trickAngle = 0;
      if (r.isPlayer) sfx.jump();
      spawnParticles(r.x, groundLevel, '#ffffff', 7, 120);
    }

    // Gravity & Vertical movement
    if (!r.onGround) {
      r.vy += GRAVITY * dt;
      r.y = Math.max(70, r.y + r.vy * dt);

      if (r.doingTrick) {
        r.trickAngle += dt * 13; // fast 360 flip
      }

      if (r.y >= groundLevel) {
        r.y = groundLevel;
        r.vy = 0;
        r.onGround = true;
        r.landingSquash = 1.0;
        spawnParticles(r.x, groundLevel, '#e2e8f0', 5, 90);

        if (r.isPlayer) {
          r.combo++;
          const mult = 1 + Math.min(4, Math.floor(r.combo / 3));
          const jumpPts = 50 * mult;
          r.bonusScore += jumpPts;
          if (mult > 1) {
            spawnFloatingText(r.x, r.y - 65, `+${jumpPts} (${mult}x COMBO!)`, '#2ed573');
          }
        }

        if (r.doingTrick) {
          r.doingTrick = false;
          r.trickAngle = 0;
          r.tricksLanded++;
          r.boostTimer = Math.max(r.boostTimer, 0.9);
          r.vx = Math.min(r.baseMaxSpeed + 220, r.vx + 130);
          spawnParticles(r.x, groundLevel, '#ffd32a', 12, 180);
          if (r.isPlayer) {
            spawnFloatingText(r.x, r.y - 80, 'KICKFLIP! +BOOST', '#ffd32a');
          }
        }
      }
    } else {
      r.y = groundLevel;
    }

    // Check Ramps
    for (const ramp of ramps) {
      if (r.x > ramp.x && r.x < ramp.x + ramp.width && r.onGround) {
        const t = (r.x - ramp.x) / ramp.width;
        r.y = groundLevel - t * ramp.height;
        if (t > 0.85 && r.vx > 200) {
          r.vy = -760;
          r.onGround = false;
          if (r.isPlayer) sfx.jump();
        }
      }
    }

    // Check Boost Pads
    for (const pad of boostPads) {
      if (r.onGround && r.x > pad.x && r.x < pad.x + pad.width) {
        if (r.boostTimer < 0.8) {
          r.boostTimer = 1.2;
          r.vx = Math.min(r.baseMaxSpeed + 240, r.vx + 180);
          spawnParticles(r.x, groundLevel, '#00d2d3', 10, 200);
          if (r.isPlayer) {
            sfx.boost();
            spawnFloatingText(r.x, r.y - 75, 'TURBO!', '#00d2d3');
          }
        }
      }
    }

    // Accurate AABB Collision Detection with Obstacles (consistent during jump & landing)
    const playerLeft = r.x - 18;
    const playerRight = r.x + 18;
    const playerBottom = r.y;
    const playerTop = r.y - 46;

    for (const obs of obstacles) {
      if (obs.hit) continue;
      const obsLeft = obs.x + 4;
      const obsRight = obs.x + obs.width - 4;
      const obsBottom = obs.y || GROUND_Y;
      const obsTop = obsBottom - obs.height + 4;

      if (
        playerRight > obsLeft &&
        playerLeft < obsRight &&
        playerBottom > obsTop &&
        playerTop < obsBottom
      ) {
        obs.hit = true; // Prevent multiple collision events from one accident
        if (r.isPlayer) {
          triggerPlayerFall('You hit an obstacle! Time your ollie to jump over it.');
          return;
        } else {
          r.stumbleTimer = 0.8;
          r.vx *= 0.45;
          spawnParticles(obs.x, obsBottom - 15, '#ff6b6b', 10, 170);
        }
      }
    }

    // Check Coins & Power-Ups (Player collects)
    if (r.isPlayer) {
      for (const c of coins) {
        if (c.collected) continue;
        const dist = Math.hypot(r.x - c.x, r.y - 32 - c.y);
        if (r.magnetTimer > 0 && dist < 240) {
          c.x += ((r.x - c.x) / Math.max(1, dist)) * 420 * dt;
          c.y += ((r.y - 32 - c.y) / Math.max(1, dist)) * 420 * dt;
        }
        if (dist < 42) {
          c.collected = true;
          r.coins++;
          r.combo++;
          const mult = 1 + Math.min(4, Math.floor(r.combo / 3));
          r.bonusScore += 25 * mult;
          sfx.coin();
          spawnParticles(c.x, c.y, '#ffd32a', 7, 130);
        }
      }

      for (const pu of powerUps) {
        if (!pu.collected && Math.hypot(r.x - pu.x, r.y - 32 - pu.y) < 46) {
          pu.collected = true;
          sfx.boost();
          if (pu.type === 'boost') {
            r.boostTimer = 4.0;
            r.vx = Math.min(r.baseMaxSpeed + 240, r.vx + 180);
            spawnParticles(pu.x, pu.y, '#00d2d3', 14, 180);
            spawnFloatingText(r.x, r.y - 80, '⚡ SPEED BOOST!', '#00d2d3');
          } else if (pu.type === 'shield') {
            r.shieldTimer = 5.0;
            spawnParticles(pu.x, pu.y, '#2ed573', 14, 180);
            spawnFloatingText(r.x, r.y - 80, '🛡️ BALANCE SHIELD!', '#2ed573');
          } else if (pu.type === 'magnet') {
            r.magnetTimer = 6.0;
            spawnParticles(pu.x, pu.y, '#a55eea', 14, 180);
            spawnFloatingText(r.x, r.y - 80, '🧲 COIN MAGNET!', '#a55eea');
          }
        }
      }
    }

    // Smooth animation tilt transition between skating, jumping, and falling
    let targetTilt = 0;
    if (!r.onGround) {
      targetTilt = Math.max(-0.28, Math.min(0.24, r.vy * 0.00035));
    } else if (r.isPlayer) {
      const moveLean = (keys.right ? 0.08 : 0) + (keys.left ? -0.1 : 0);
      targetTilt = (r.crouching ? 0.14 : 0.04) + moveLean + (r.balance / 100) * 0.14;
    } else {
      targetTilt = r.crouching ? 0.14 : 0.06;
    }
    r.animTilt += (targetTilt - r.animTilt) * Math.min(1, 12 * dt);

    // Check Finish Line
    if (!r.finished && r.x >= RACE_DISTANCE) {
      r.finished = true;
      r.finishTime = raceTime;
      if (r.isPlayer) {
        finishRace();
      }
    }
  }

  function getOrdinal(n) {
    return ['1st', '2nd', '3rd', '4th'][n - 1] || `${n}th`;
  }

  function formatTime(sec) {
    const mins = Math.floor(sec / 60);
    const secs = Math.floor(sec % 60);
    const tenths = Math.floor((sec * 10) % 10);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
  }

  function updateHUD() {
    // Sort racers by x
    const sorted = [...racers].sort((a, b) => b.x - a.x);
    const rank = sorted.indexOf(player) + 1;

    if (hudLevel) hudLevel.textContent = currentLevel;
    hudPos.textContent = getOrdinal(rank);
    const distMeters = Math.max(0, Math.floor((player.x - 120) / 10));
    if (hudDistance) hudDistance.textContent = distMeters;
    if (hudScore) {
      hudScore.textContent = distMeters + player.bonusScore;
    }
    hudCoins.textContent = player.coins;

    const pct = Math.min(100, (player.x / RACE_DISTANCE) * 100);
    progressFill.style.width = `${pct}%`;

    if (balanceNeedle) {
      const balPct = 50 + (player.balance / 100) * 48;
      balanceNeedle.style.left = `${Math.max(2, Math.min(98, balPct))}%`;
    }

    if (powerupHud) {
      const active = [];
      if (player.boostTimer > 0) active.push(`⚡ ${player.boostTimer.toFixed(1)}s`);
      if (player.shieldTimer > 0) active.push(`🛡️ ${player.shieldTimer.toFixed(1)}s`);
      if (player.magnetTimer > 0) active.push(`🧲 ${player.magnetTimer.toFixed(1)}s`);
      powerupHud.innerHTML = active.map((t) => `<div class="powerup-pill">${t}</div>`).join('');
    }

    racers.forEach((r) => {
      if (r._markerEl) {
        const rp = Math.min(100, (r.x / RACE_DISTANCE) * 100);
        r._markerEl.style.left = `${rp}%`;
      }
    });
  }

  function triggerPlayerFall(message) {
    gameState = 'fallen';
    player.fallTimer = 0;
    player.vx = 0;
    sfx.hit();
    spawnParticles(player.x, player.y - 10, '#ff4757', 14, 190);

    const distMeters = Math.max(0, Math.floor((player.x - 120) / 10));
    const currentScore = distMeters + player.bonusScore;
    const prevHigh = Number(localStorage.getItem('skateSprintHighScore') || '0');
    const bestScore = Math.max(prevHigh, currentScore);
    localStorage.setItem('skateSprintHighScore', String(bestScore));

    if (fallMessage) fallMessage.textContent = message;
    if (fallDistance) fallDistance.textContent = `${distMeters} m`;
    if (fallCoins) fallCoins.textContent = player.coins;
    if (fallScore) fallScore.textContent = currentScore;
    if (fallHighScore) fallHighScore.textContent = bestScore;
    if (fallScreen) fallScreen.classList.remove('hidden');
  }

  function goHome() {
    gameState = 'menu';
    hudEl.classList.add('hidden');
    touchControls.classList.add('hidden');
    if (pauseScreen) pauseScreen.classList.add('hidden');
    if (fallScreen) fallScreen.classList.add('hidden');
    if (finishScreen) finishScreen.classList.add('hidden');
    startScreen.classList.remove('hidden');
  }

  function togglePause() {
    if (gameState === 'racing') {
      gameState = 'paused';
      if (pauseScreen) pauseScreen.classList.remove('hidden');
    } else if (gameState === 'paused') {
      gameState = 'racing';
      if (pauseScreen) pauseScreen.classList.add('hidden');
    }
  }

  function finishRace() {
    gameState = 'finished';
    const sorted = [...racers].sort((a, b) => b.x - a.x);
    const rank = sorted.indexOf(player) + 1;

    const medals = ['🏆', '🥈', '🥉', '🛹'];
    const titles = ['1ST PLACE!', '2ND PLACE!', '3RD PLACE!', '4TH PLACE'];
    const subs = [
      'You owned the skatepark!',
      'So close! One more kickflip!',
      'Solid podium finish!',
      'Keep shredding and try again!',
    ];

    finishMedal.textContent = medals[rank - 1];
    finishTitle.textContent = titles[rank - 1];
    finishSubtitle.textContent = subs[rank - 1];

    const distanceMeters = Math.round(RACE_DISTANCE / 10);
    const rankBonus = [500, 300, 150, 50][rank - 1] || 50;
    const totalScore = distanceMeters + player.bonusScore + rankBonus;

    statDistance.textContent = `${distanceMeters} m`;
    statCoins.textContent = player.coins;
    statTricks.textContent = player.tricksLanded;
    statScore.textContent = totalScore;

    // Save completed level progress for this session
    completedLevels.add(currentLevel);
    sessionStorage.setItem('skateSprintCompleted', JSON.stringify([...completedLevels]));

    // Celebration confetti burst
    const confettiColors = ['#ffd32a', '#ff4757', '#2ed573', '#1e90ff', '#a55eea'];
    confettiColors.forEach((c) => spawnParticles(player.x, player.y - 60, c, 8, 240));

    if (rank === 1) sfx.win();
    if (nextLevelBtn) {
      if (currentLevel < 3) {
        nextLevelBtn.textContent = `NEXT LEVEL (LVL ${currentLevel + 1}) 🏁`;
        nextLevelBtn.classList.remove('hidden');
      } else {
        nextLevelBtn.classList.add('hidden');
      }
    }
    finishScreen.classList.remove('hidden');
  }

  // ==================== RENDERING ====================
  function draw() {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);

    drawSkyAndClouds();
    drawParallaxCity();
    drawSkateparkBackground();
    drawTrack();
    drawFinishLine();

    // World objects
    ramps.forEach(drawRamp);
    boostPads.forEach(drawBoostPad);
    obstacles.forEach(drawObstacle);
    coins.forEach(drawCoin);
    powerUps.forEach(drawPowerUp);

    // Sort racers by laneOffset so closer ones draw on top
    const drawOrder = [...racers].sort((a, b) => a.laneOffset - b.laneOffset);
    drawOrder.forEach(drawRacer);

    // Particles & Floating Text
    drawParticles();
    drawFloatingTexts();

    // Short beginner instructions in Level 1
    if (gameState === 'racing' && raceTime < 8.5) {
      const tip =
        raceTime < 4.2
          ? 'LEVEL 1: Use → / ← to push & keep your BALANCE!'
          : 'Press ↑ or SPACE to OLLIE over cones & boxes!';
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.beginPath();
      ctx.roundRect(WIDTH / 2 - 250, 96, 500, 38, 12);
      ctx.fill();
      ctx.strokeStyle = '#ffd32a';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tip, WIDTH / 2, 115);
      ctx.restore();
    }

    // Countdown overlay on canvas
    if (gameState === 'countdown') {
      drawCountdown();
    }
  }

  function drawSkyAndClouds() {
    const grad = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    if (currentLevel === 3) {
      grad.addColorStop(0, '#0f0c29');
      grad.addColorStop(0.55, '#302b63');
      grad.addColorStop(1, '#24243e');
    } else if (currentLevel === 2) {
      grad.addColorStop(0, '#ff6b81');
      grad.addColorStop(0.55, '#ffa502');
      grad.addColorStop(1, '#ffeaa7');
    } else {
      grad.addColorStop(0, '#48dbfb');
      grad.addColorStop(0.65, '#c7ecee');
      grad.addColorStop(1, '#dff9fb');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Sun
    ctx.fillStyle = '#ffd32a';
    ctx.beginPath();
    ctx.arc(WIDTH - 120, 95, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffa801';
    ctx.lineWidth = 6;
    ctx.stroke();

    // Clouds
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    clouds.forEach((c) => {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.scale(c.scale, c.scale);
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.arc(26, -8, 32, 0, Math.PI * 2);
      ctx.arc(58, 0, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  function drawParallaxCity() {
    const cityParallax = cameraX * 0.15;
    const bColors = ['#a29bfe', '#74b9ff', '#81ecec', '#fab1a0', '#ffeaa7'];
    const step = 150;
    const startIdx = Math.floor(cityParallax / step) - 1;

    for (let i = startIdx; i < startIdx + 10; i++) {
      const bx = i * step - cityParallax;
      const seed = Math.abs(i * 37 + 13);
      const bh = 95 + (seed % 95);
      const bw = 105 + (seed % 30);
      const by = GROUND_Y - 110 - bh;

      ctx.fillStyle = bColors[seed % bColors.length];
      ctx.fillRect(bx, by, bw, bh + 110);
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.25)';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, by, bw, bh + 110);

      // Cartoon windows
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      for (let wy = by + 16; wy < GROUND_Y - 125; wy += 24) {
        for (let wx = bx + 14; wx < bx + bw - 20; wx += 22) {
          ctx.fillRect(wx, wy, 12, 14);
        }
      }
    }

    // Distant rolling green hills (0.32x parallax)
    const hillParallax = cameraX * 0.32;
    ctx.fillStyle = '#7bed9f';
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y - 30);
    for (let x = 0; x <= WIDTH; x += 50) {
      const y = GROUND_Y - 82 - Math.sin((x + hillParallax) * 0.007) * 28;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(WIDTH, GROUND_Y);
    ctx.lineTo(0, GROUND_Y);
    ctx.closePath();
    ctx.fill();
  }

  function drawSkateparkBackground() {
    const parallax = cameraX * 0.6;
    const step = 340;
    const startIdx = Math.floor(parallax / step) - 1;

    for (let i = startIdx; i < startIdx + 6; i++) {
      const x = i * step - parallax;

      // Background Skatepark Quarter-Pipe / Ramp
      if (Math.abs(i) % 2 === 1) {
        ctx.fillStyle = '#ff9f43';
        ctx.beginPath();
        ctx.moveTo(x + 190, GROUND_Y - 30);
        ctx.quadraticCurveTo(x + 245, GROUND_Y - 30, x + 265, GROUND_Y - 98);
        ctx.lineTo(x + 285, GROUND_Y - 98);
        ctx.lineTo(x + 285, GROUND_Y - 30);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      // Fence posts & rails
      ctx.fillStyle = '#576574';
      ctx.fillRect(x, GROUND_Y - 96, 10, 66);
      ctx.fillRect(x + 170, GROUND_Y - 96, 10, 66);
      ctx.fillStyle = '#8395a7';
      ctx.fillRect(x + 10, GROUND_Y - 88, 160, 5);
      ctx.fillRect(x + 10, GROUND_Y - 46, 160, 5);

      // Colourful Skatepark Banner
      const colors = ['#ff6b81', '#ffa502', '#1e90ff', '#2ed573'];
      ctx.fillStyle = colors[Math.abs(i) % colors.length];
      ctx.fillRect(x + 12, GROUND_Y - 82, 156, 36);
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x + 12, GROUND_Y - 82, 156, 36);

      // Decorative Trees (Palm & Round Cartoon Trees)
      if (i % 2 === 0) {
        const tx = x + 235;
        ctx.fillStyle = '#cc8e35';
        ctx.fillRect(tx, GROUND_Y - 138, 14, 108);
        ctx.fillStyle = '#2ed573';
        for (let a = 0; a < 5; a++) {
          ctx.beginPath();
          ctx.ellipse(
            tx + 7 + Math.cos(a * 1.2) * 26,
            GROUND_Y - 140 + Math.sin(a * 1.2) * 12,
            28,
            10,
            a * 0.6,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
      } else {
        const bx = x + 305;
        ctx.fillStyle = '#10ac84';
        ctx.beginPath();
        ctx.arc(bx, GROUND_Y - 42, 18, 0, Math.PI * 2);
        ctx.arc(bx + 18, GROUND_Y - 38, 14, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawTrack() {
    // Sidewalk / Curb
    ctx.fillStyle = '#ff9f1a';
    ctx.fillRect(0, GROUND_Y - 30, WIDTH, 14);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, GROUND_Y - 30, WIDTH, 3);

    // Asphalt Road
    ctx.fillStyle = '#3d3d3d';
    ctx.fillRect(0, GROUND_Y - 16, WIDTH, HEIGHT - (GROUND_Y - 16));

    // Dashed lane lines (1.0x parallax)
    ctx.fillStyle = '#feca57';
    const dashStep = 90;
    const offset = cameraX % dashStep;
    for (let x = -offset; x < WIDTH; x += dashStep) {
      ctx.fillRect(x, GROUND_Y + 26, 48, 6);
    }

    // Foreground decorative streetlamp posts & hydrants
    const propStep = 520;
    const propStart = Math.floor(cameraX / propStep) - 1;
    for (let i = propStart; i < propStart + 4; i++) {
      const px = i * propStep - cameraX;
      // Red Fire Hydrant on sidewalk
      ctx.fillStyle = '#ff4757';
      ctx.fillRect(px + 40, GROUND_Y - 52, 12, 22);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(px + 38, GROUND_Y - 54, 16, 4);
    }

    // Grass strip at bottom
    ctx.fillStyle = '#2ed573';
    ctx.fillRect(0, HEIGHT - 28, WIDTH, 28);
  }

  function drawFinishLine() {
    const sx = RACE_DISTANCE - cameraX;
    if (sx < -100 || sx > WIDTH + 100) return;

    // Checkered pole & banner
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(sx - 6, GROUND_Y - 180, 12, 180);

    const sq = 14;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 6; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#1e293b';
        ctx.fillRect(sx + c * sq, GROUND_Y - 180 + r * sq, sq, sq);
      }
    }
  }

  function drawRamp(ramp) {
    const sx = ramp.x - cameraX;
    if (sx + ramp.width < -50 || sx > WIDTH + 50) return;

    ctx.fillStyle = '#ff9f43';
    ctx.beginPath();
    ctx.moveTo(sx, GROUND_Y);
    ctx.lineTo(sx + ramp.width, GROUND_Y - ramp.height);
    ctx.lineTo(sx + ramp.width, GROUND_Y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  function drawBoostPad(pad) {
    const sx = pad.x - cameraX;
    if (sx + pad.width < -50 || sx > WIDTH + 50) return;

    ctx.fillStyle = '#00d2d3';
    ctx.fillRect(sx, GROUND_Y - 4, pad.width, 10);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.strokeRect(sx, GROUND_Y - 4, pad.width, 10);
  }

  function drawObstacle(obs) {
    const sx = obs.x - cameraX;
    if (sx + obs.width < -50 || sx > WIDTH + 50) return;

    // Ground shadow for clear depth & recognition
    ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
    ctx.beginPath();
    ctx.ellipse(sx + obs.width / 2, GROUND_Y + 3, obs.width * 0.55, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    if (obs.type === 'cone') {
      // Base
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.roundRect(sx - 3, GROUND_Y - 6, obs.width + 6, 7, 3);
      ctx.fill();

      // Orange Cone
      ctx.fillStyle = '#ff6348';
      ctx.beginPath();
      ctx.moveTo(sx + 2, GROUND_Y - 5);
      ctx.lineTo(sx + obs.width / 2 - 4, GROUND_Y - obs.height);
      ctx.lineTo(sx + obs.width / 2 + 4, GROUND_Y - obs.height);
      ctx.lineTo(sx + obs.width - 2, GROUND_Y - 5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // White reflective stripe
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx + 9, GROUND_Y - 24, obs.width - 18, 8);
    } else if (obs.type === 'crate') {
      // Wooden Box
      ctx.fillStyle = '#e58e26';
      ctx.fillRect(sx, GROUND_Y - obs.height, obs.width, obs.height);
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 3;
      ctx.strokeRect(sx, GROUND_Y - obs.height, obs.width, obs.height);

      // Inner plank & diagonal brace
      ctx.fillStyle = '#f6b93b';
      ctx.fillRect(sx + 5, GROUND_Y - obs.height + 5, obs.width - 10, obs.height - 10);
      ctx.strokeStyle = '#b71540';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(sx + 6, GROUND_Y - obs.height + 6);
      ctx.lineTo(sx + obs.width - 6, GROUND_Y - 6);
      ctx.stroke();
    } else if (obs.type === 'barrier') {
      // Road Barrier
      ctx.fillStyle = '#475569';
      ctx.fillRect(sx + 6, GROUND_Y - 18, 6, 18);
      ctx.fillRect(sx + obs.width - 12, GROUND_Y - 18, 6, 18);

      // Striped top board
      ctx.fillStyle = '#ffd32a';
      ctx.beginPath();
      ctx.roundRect(sx, GROUND_Y - obs.height, obs.width, 24, 5);
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Red warning stripes
      ctx.fillStyle = '#ff4757';
      ctx.fillRect(sx + 8, GROUND_Y - obs.height + 3, 10, 18);
      ctx.fillRect(sx + 26, GROUND_Y - obs.height + 3, 10, 18);
      ctx.fillRect(sx + 44, GROUND_Y - obs.height + 3, 8, 18);
    } else if (obs.type === 'roller') {
      // Rolling Tire / Barrel
      const r = obs.width / 2;
      ctx.save();
      ctx.translate(sx + r, GROUND_Y - r);
      ctx.rotate(raceTime * -5);
      ctx.fillStyle = '#2f3542';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#ff9f1a';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (obs.type === 'bouncer') {
      // Bouncing Beach Ball
      const oy = obs.y || GROUND_Y;
      const r = obs.width / 2;
      ctx.save();
      ctx.translate(sx + r, oy - r);
      ctx.rotate(raceTime * 3);
      ctx.fillStyle = '#ff6b81';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd32a';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r, 0, Math.PI * 0.65);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawCoin(c) {
    if (c.collected) return;
    const sx = c.x - cameraX;
    if (sx < -40 || sx > WIDTH + 40) return;

    const bobY = c.y + Math.sin(raceTime * 5 + c.bob) * 5;
    ctx.fillStyle = '#ffd32a';
    ctx.beginPath();
    ctx.arc(sx, bobY, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e1b12c';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#fff200';
    ctx.beginPath();
    ctx.arc(sx - 3, bobY - 3, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPowerUp(pu) {
    if (pu.collected) return;
    const sx = pu.x - cameraX;
    if (sx < -50 || sx > WIDTH + 50) return;

    const bobY = pu.y + Math.sin(raceTime * 4 + pu.bob) * 6;
    const colors = { boost: '#00d2d3', shield: '#2ed573', magnet: '#a55eea' };
    const icons = { boost: '⚡', shield: '🛡️', magnet: '🧲' };

    ctx.fillStyle = colors[pu.type];
    ctx.beginPath();
    ctx.arc(sx, bobY, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.font = '18px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(icons[pu.type], sx, bobY + 1);
  }

  function drawRacer(r) {
    const sx = r.x - cameraX;
    const sy = r.y;

    ctx.save();
    ctx.translate(sx, sy);

    // Grounded shadow directly beneath the racer's lane
    const groundY = GROUND_Y + r.laneOffset;
    const heightAbove = Math.max(0, groundY - sy);
    const shadowScale = Math.max(0.4, 1 - heightAbove / 220);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, groundY - sy + 5, 30 * shadowScale, 7 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Smooth skating bob, losing-balance wobble, and smooth state tilt
    const speedRatio = Math.min(1, r.vx / r.baseMaxSpeed);
    const losingBalance = r.stumbleTimer > 0 || (r.isPlayer && Math.abs(r.balance) > 55);
    const wobble = losingBalance ? Math.sin(raceTime * 28) * 0.12 : 0;
    const bob = r.onGround
      ? Math.sin(r.wheelAngle * 0.9) * (losingBalance ? 3.2 : 1.8) * speedRatio
      : 0;

    // Active Power-Up Visual Auras on Skater
    if (r.isPlayer) {
      if (r.shieldTimer > 0) {
        ctx.strokeStyle = 'rgba(46, 213, 115, 0.75)';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, -35, 38, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (r.magnetTimer > 0) {
        ctx.strokeStyle = 'rgba(165, 94, 234, 0.65)';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.arc(0, -35, 44 + Math.sin(raceTime * 8) * 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (r.boostTimer > 0) {
        ctx.strokeStyle = 'rgba(0, 210, 211, 0.8)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-24, -20);
        ctx.lineTo(-42, -20);
        ctx.moveTo(-22, -40);
        ctx.lineTo(-38, -40);
        ctx.stroke();
      }
    }

    // Rotate for fall, kickflip trick, or smooth skating/jumping/falling tilt
    if (r.isPlayer && gameState === 'fallen') {
      const fallAngle = Math.min(Math.PI * 0.48, r.fallTimer * 4.5);
      ctx.translate(0, 6);
      ctx.rotate(fallAngle);
      ctx.translate(0, -6);
    } else if (r.doingTrick) {
      ctx.translate(0, -24);
      ctx.rotate(r.trickAngle);
      ctx.translate(0, 24);
    } else {
      ctx.rotate(r.animTilt + wobble);
    }

    // Takeoff stretch, airborne tuck, and landing squash
    if (!r.onGround && r.vy < -320) {
      ctx.scale(0.94, 1.07); // takeoff pop stretch
    } else if (r.landingSquash > 0) {
      const sq = r.landingSquash * 0.14;
      ctx.scale(1 + sq, 1 - sq); // landing compression
    }

    // --- Skateboard ---
    // Trucks
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(-17, -11, 7, 5);
    ctx.fillRect(10, -11, 7, 5);

    // Deck with kicktails
    ctx.fillStyle = r.deckColor;
    ctx.beginPath();
    ctx.moveTo(-29, -15);
    ctx.quadraticCurveTo(-24, -10, -18, -10);
    ctx.lineTo(18, -10);
    ctx.quadraticCurveTo(24, -10, 29, -15);
    ctx.lineTo(26, -18);
    ctx.quadraticCurveTo(21, -14, 17, -14);
    ctx.lineTo(-17, -14);
    ctx.quadraticCurveTo(-21, -14, -26, -18);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Spinning Wheels
    [-14, 14].forEach((wx) => {
      ctx.save();
      ctx.translate(wx, -4);
      ctx.rotate(r.wheelAngle);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Wheel hub & spoke
      ctx.fillStyle = r.color;
      ctx.beginPath();
      ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    // --- Cute Cartoon Skater ---
    const crouchOffset = r.crouching ? 10 : 0;
    const bodyY = bob + crouchOffset;

    // Sneakers
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.2;
    [-9, 8].forEach((fx) => {
      ctx.beginPath();
      ctx.roundRect(fx - 5, -18, 11, 6, 3);
      ctx.fill();
      ctx.stroke();
    });

    // Legs / Shorts
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-8, -18);
    ctx.lineTo(-5, -31 + bodyY);
    ctx.moveTo(8, -18);
    ctx.lineTo(5, -31 + bodyY);
    ctx.stroke();

    // Flowing Scarf / Capelet (reacts to speed)
    ctx.fillStyle = r.deckColor;
    ctx.beginPath();
    ctx.moveTo(-9, -48 + bodyY);
    ctx.quadraticCurveTo(-24 - speedRatio * 10, -47 + bodyY + Math.sin(r.wheelAngle) * 3, -28 - speedRatio * 12, -39 + bodyY);
    ctx.lineTo(-10, -41 + bodyY);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Colourful Hoodie / Jacket
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.roundRect(-12, -52 + bodyY, 24, 23, 8);
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Hoodie stripe
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-10, -41 + bodyY, 20, 4);

    // Back & Front Arms (flail when losing balance, steady when skating)
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 5;
    ctx.beginPath();
    if (losingBalance) {
      const flail = Math.sin(raceTime * 24) * 7;
      ctx.moveTo(-8, -46 + bodyY);
      ctx.lineTo(-19, -52 + bodyY + flail);
      ctx.moveTo(8, -46 + bodyY);
      ctx.lineTo(19, -50 + bodyY - flail);
    } else {
      ctx.moveTo(8, -46 + bodyY);
      ctx.lineTo(17, -38 + bodyY);
    }
    ctx.stroke();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(17, -38 + bodyY, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#ffda79';
    ctx.fill();
    ctx.stroke();

    // Cute Head
    ctx.fillStyle = '#ffda79';
    ctx.beginPath();
    ctx.arc(2, -63 + bodyY, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Rosy Cheek & Smile
    ctx.fillStyle = '#ff7979';
    ctx.beginPath();
    ctx.arc(7, -59 + bodyY, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Eye
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(8, -64 + bodyY, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(8.8, -64.8 + bodyY, 0.9, 0, Math.PI * 2);
    ctx.fill();

    // Stylish Helmet with Visor & Stripe
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.arc(1, -66 + bodyY, 13.5, Math.PI * 0.95, Math.PI * 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Helmet Visor
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(8, -68 + bodyY, 9, 4, 2);
    ctx.fill();

    // Player Tag
    if (r.isPlayer) {
      ctx.fillStyle = '#ffd32a';
      ctx.font = '900 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 3;
      ctx.strokeText('YOU', 0, -86 + bodyY);
      ctx.fillText('YOU', 0, -86 + bodyY);
    }

    ctx.restore();
  }

  function drawParticles() {
    particles.forEach((p) => {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x - cameraX, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  function drawFloatingTexts() {
    floatingTexts.forEach((ft) => {
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.font = '900 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 4;
      ctx.strokeText(ft.text, ft.x - cameraX, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x - cameraX, ft.y);
    });
    ctx.globalAlpha = 1;
  }

  function drawCountdown() {
    const num = Math.ceil(countdownTimer);
    ctx.save();
    ctx.font = '900 88px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 10;
    ctx.strokeText(num, WIDTH / 2, HEIGHT / 2 - 30);
    ctx.fillStyle = '#ffd32a';
    ctx.fillText(num, WIDTH / 2, HEIGHT / 2 - 30);
    ctx.restore();
  }

  // Main Loop
  function loop(timestamp) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
    lastTimestamp = timestamp;

    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  // Input Listeners
  window.addEventListener('keydown', (e) => {
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
    if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      keys.down = true;
      e.preventDefault();
    }
    if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Space') {
      if (!keys.up) jumpPressedThisFrame = true;
      keys.up = true;
      e.preventDefault();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
    if (e.code === 'ArrowDown' || e.code === 'KeyS') keys.down = false;
    if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Space') keys.up = false;
  });

  // Touch Listeners
  function bindTouch(id, keyName, isJump = false) {
    const el = document.getElementById(id);
    if (!el) return;
    const release = (e) => {
      e.preventDefault();
      keys[keyName] = false;
    };
    el.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (isJump) jumpPressedThisFrame = true;
      keys[keyName] = true;
    }, { passive: false });
    el.addEventListener('touchend', release, { passive: false });
    el.addEventListener('touchcancel', release, { passive: false });
  }
  bindTouch('btn-push', 'right');
  bindTouch('btn-brake', 'left');
  bindTouch('btn-tuck', 'down');
  bindTouch('btn-jump', 'up', true);

  // UI Listeners
  colorBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      colorBtns.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      selectedColor = btn.dataset.color;
      selectedDeck = btn.dataset.deck;
    });
  });

  function toggleMute() {
    muted = !muted;
    muteBtn.textContent = muted ? '🔇' : '🔊';
    if (homeMuteBtn) {
      homeMuteBtn.textContent = muted ? '🔇 Sound: OFF' : '🔊 Sound: ON';
    }
  }

  muteBtn.addEventListener('click', toggleMute);
  if (homeMuteBtn) {
    homeMuteBtn.addEventListener('click', toggleMute);
  }

  if (instructionsBtn && instructionsModal && closeInstructionsBtn) {
    instructionsBtn.addEventListener('click', () => {
      instructionsModal.classList.remove('hidden');
    });
    closeInstructionsBtn.addEventListener('click', () => {
      instructionsModal.classList.add('hidden');
    });
  }

  startBtn.addEventListener('click', () => {
    ensureAudio();
    resetGame(1);
  });

  if (startL2Btn) {
    startL2Btn.addEventListener('click', () => {
      ensureAudio();
      resetGame(2);
    });
  }

  if (startL3Btn) {
    startL3Btn.addEventListener('click', () => {
      ensureAudio();
      resetGame(3);
    });
  }

  if (nextLevelBtn) {
    nextLevelBtn.addEventListener('click', () => {
      ensureAudio();
      resetGame(Math.min(3, currentLevel + 1));
    });
  }

  restartBtn.addEventListener('click', () => {
    ensureAudio();
    resetGame();
  });

  if (fallRestartBtn) {
    fallRestartBtn.addEventListener('click', () => {
      ensureAudio();
      resetGame();
    });
  }

  if (fallHomeBtn) fallHomeBtn.addEventListener('click', goHome);
  if (pauseBtn) pauseBtn.addEventListener('click', togglePause);
  if (resumeBtn) resumeBtn.addEventListener('click', togglePause);
  if (pauseRestartBtn) {
    pauseRestartBtn.addEventListener('click', () => {
      ensureAudio();
      resetGame();
    });
  }
  if (pauseHomeBtn) pauseHomeBtn.addEventListener('click', goHome);

  // Initialize background preview on menu
  initClouds();
  player = createRacer({
    name: 'You',
    isPlayer: true,
    color: selectedColor,
    deckColor: selectedDeck,
    laneOffset: 8,
    baseMaxSpeed: 640,
    accel: 520,
  });
  racers = [player];
  requestAnimationFrame(loop);
})();
