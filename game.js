(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const btnSound = document.getElementById("btn-sound");
  const btnCrt = document.getElementById("btn-crt");
  const btnPause = document.getElementById("btn-pause");
  const screenWrapper = document.getElementById("screen-wrapper");

  const WIDTH = canvas.width; // 320
  const HEIGHT = canvas.height; // 420
  const HUD_H = 56;
  const PLAY_H = HEIGHT - HUD_H; // 364
  const SLICE_H = 4;
  const PLAYER_SCREEN_Y = PLAY_H - 48; // 316

  const BASE_SPEED = 98; // px/sec
  const MIN_SPEED = 54;
  const MAX_SPEED = 182;
  const PLAYER_LATERAL_SPEED = 128;
  const BULLET_SPEED = 370;
  const SECTOR_SLICES = 520; // 2080px per bridge sector

  const HIGH_SCORE_KEY = "river_raid_atari_highscore_v1";

  const audio = new RetroAudio();

  // Game state
  let state = "TITLE"; // TITLE | PLAYING | PAUSED | DYING | GAMEOVER
  let score = 0;
  let highScore = Number(localStorage.getItem(HIGH_SCORE_KEY) || 0);
  let nextExtraLifeScore = 10000;
  let lives = 3;
  let sector = 1;
  let fuel = 100;
  let screenFlash = 0;
  let deathTimer = 0;
  let animTime = 0;

  // World & Camera
  let cameraY = 0;
  let scrollSpeed = BASE_SPEED;
  let slices = []; // index = worldSliceIndex
  let checkpointSlice = 0;

  // River generator state
  let genState = {
    left: 68,
    right: 252,
    targetLeft: 68,
    targetRight: 252,
    changeCounter: 40,
    islandActive: false,
    islandLeft: 0,
    islandRight: 0,
    islandTimer: 0,
    islandCooldown: 110,
    lastFuelSlice: 25,
    lastEnemySlice: 35,
    nextBridgeSlice: SECTOR_SLICES,
    bridgePhase: "NONE", // NONE | APPROACH | BRIDGE | EXIT
    bridgeCounter: 0,
  };

  // Entities
  let player = {
    x: WIDTH / 2,
    bank: 0,
    shootCooldown: 0,
  };
  let bullets = [];
  let enemies = [];
  let fuels = [];
  let bridges = [];
  let scenery = [];
  let explosions = [];
  let popups = [];

  // Input
  const keys = Object.create(null);

  function resetGenerator(startSlice = 0) {
    slices = [];
    enemies = [];
    fuels = [];
    bridges = [];
    scenery = [];
    bullets = [];
    explosions = [];
    popups = [];

    const nextBridge =
      Math.floor(startSlice / SECTOR_SLICES) * SECTOR_SLICES + SECTOR_SLICES;

    genState = {
      left: 72,
      right: 248,
      targetLeft: 72,
      targetRight: 248,
      changeCounter: 35,
      islandActive: false,
      islandLeft: 0,
      islandRight: 0,
      islandTimer: 0,
      islandCooldown: 90,
      lastFuelSlice: startSlice + 20,
      lastEnemySlice: startSlice + 40,
      nextBridgeSlice: nextBridge,
      bridgePhase: "NONE",
      bridgeCounter: 0,
    };

    // Pre-generate initial safe straight river from startSlice
    for (let i = 0; i < 160; i++) {
      generateNextSlice(startSlice + i, i < 36);
    }
  }

  function getSlice(sliceIndex) {
    if (sliceIndex < 0) {
      return { left: 72, right: 248, hasIsland: false, islandLeft: 0, islandRight: 0, isRoad: false };
    }
    const baseIndex = slices.length > 0 ? slices[0].index : 0;
    const arrIdx = sliceIndex - baseIndex;
    if (arrIdx < 0) {
      return slices[0];
    }
    while (slices.length <= arrIdx) {
      const nextIdx = baseIndex + slices.length;
      generateNextSlice(nextIdx, false);
    }
    return slices[arrIdx];
  }

  function getSliceAtWorldY(worldY) {
    return getSlice(Math.floor(worldY / SLICE_H));
  }

  function generateNextSlice(sliceIndex, safeZone) {
    const g = genState;
    const worldY = sliceIndex * SLICE_H;
    const difficulty = Math.min(sector - 1, 8);

    // Check if entering bridge approach
    if (g.bridgePhase === "NONE" && sliceIndex >= g.nextBridgeSlice - 45) {
      g.bridgePhase = "APPROACH";
      g.islandActive = false;
    }

    let isRoad = false;

    if (g.bridgePhase === "APPROACH") {
      // Narrow smoothly to chokepoint
      const targetL = 114;
      const targetR = 206;
      g.left += Math.sign(targetL - g.left) * Math.min(2.2, Math.abs(targetL - g.left));
      g.right += Math.sign(targetR - g.right) * Math.min(2.2, Math.abs(targetR - g.right));

      if (g.islandLeft < g.islandRight) {
        g.islandLeft += 2.5;
        g.islandRight -= 2.5;
        if (g.islandLeft >= g.islandRight) {
          g.islandLeft = 0;
          g.islandRight = 0;
        }
      }

      if (sliceIndex >= g.nextBridgeSlice) {
        g.bridgePhase = "BRIDGE";
        g.bridgeCounter = 8; // 32px road band
        bridges.push({
          id: sliceIndex,
          worldY: worldY + 16,
          left: Math.round(g.left),
          right: Math.round(g.right),
          height: 24,
          alive: true,
          sectorNum: Math.round(sliceIndex / SECTOR_SLICES),
          sliceIndex: sliceIndex,
        });
      }
    } else if (g.bridgePhase === "BRIDGE") {
      isRoad = true;
      g.bridgeCounter--;
      if (g.bridgeCounter <= 0) {
        g.bridgePhase = "EXIT";
        g.bridgeCounter = 24;
        g.nextBridgeSlice += SECTOR_SLICES;
      }
    } else if (g.bridgePhase === "EXIT") {
      g.left += Math.sign(70 - g.left) * Math.min(2.0, Math.abs(70 - g.left));
      g.right += Math.sign(250 - g.right) * Math.min(2.0, Math.abs(250 - g.right));
      g.bridgeCounter--;
      if (g.bridgeCounter <= 0) {
        g.bridgePhase = "NONE";
        g.targetLeft = 65;
        g.targetRight = 255;
        g.changeCounter = 25;
        g.islandCooldown = 70;
      }
    } else if (!safeZone) {
      // Normal river winding
      g.changeCounter--;
      if (g.changeCounter <= 0) {
        g.changeCounter = 25 + Math.floor(Math.random() * 45);
        const minWidth = Math.max(76, 118 - difficulty * 5);
        const maxWidth = 236;
        const desiredWidth = minWidth + Math.random() * (maxWidth - minWidth);
        const margin = 22;
        const centerMin = margin + desiredWidth / 2;
        const centerMax = WIDTH - margin - desiredWidth / 2;
        const center = centerMin + Math.random() * Math.max(1, centerMax - centerMin);
        g.targetLeft = Math.round(center - desiredWidth / 2);
        g.targetRight = Math.round(center + desiredWidth / 2);
      }

      const bankRate = 1.4 + difficulty * 0.08;
      g.left += Math.sign(g.targetLeft - g.left) * Math.min(bankRate, Math.abs(g.targetLeft - g.left));
      g.right += Math.sign(g.targetRight - g.right) * Math.min(bankRate, Math.abs(g.targetRight - g.right));

      // Ensure minimum playable width
      if (g.right - g.left < 72) {
        const mid = (g.left + g.right) / 2;
        g.left = mid - 36;
        g.right = mid + 36;
      }

      // Island management
      if (!g.islandActive) {
        g.islandCooldown--;
        const riverW = g.right - g.left;
        const distToBridge = g.nextBridgeSlice - sliceIndex;
        if (g.islandCooldown <= 0 && riverW >= 158 && distToBridge > 110) {
          g.islandActive = true;
          g.islandTimer = 45 + Math.floor(Math.random() * 55);
          const mid = (g.left + g.right) / 2;
          g.islandLeft = mid - 2;
          g.islandRight = mid + 2;
        }
      } else {
        g.islandTimer--;
        const mid = (g.left + g.right) / 2;
        const maxHalfIsland = Math.max(0, (g.right - g.left) / 2 - 48);
        if (g.islandTimer > 16 && maxHalfIsland > 8) {
          const targetHalf = Math.min(maxHalfIsland, 24 + difficulty * 2);
          const curHalf = (g.islandRight - g.islandLeft) / 2;
          const nextHalf = curHalf + Math.sign(targetHalf - curHalf) * Math.min(1.6, Math.abs(targetHalf - curHalf));
          g.islandLeft = mid - nextHalf;
          g.islandRight = mid + nextHalf;
        } else {
          // Close island smoothly
          g.islandLeft += 1.9;
          g.islandRight -= 1.9;
          if (g.islandLeft >= g.islandRight) {
            g.islandActive = false;
            g.islandLeft = 0;
            g.islandRight = 0;
            g.islandCooldown = 85 + Math.floor(Math.random() * 75);
          }
        }
      }
    }

    const hasIsland = g.islandRight - g.islandLeft >= 4;
    const slice = {
      index: sliceIndex,
      left: Math.round(g.left),
      right: Math.round(g.right),
      hasIsland,
      islandLeft: Math.round(g.islandLeft),
      islandRight: Math.round(g.islandRight),
      isRoad,
    };
    slices.push(slice);

    // Decorative scenery on riverbanks
    if (!isRoad && sliceIndex % 9 === 0) {
      if (slice.left > 24 && Math.random() < 0.55) {
        scenery.push({
          type: Math.random() < 0.22 ? "house" : "tree",
          x: 12 + Math.random() * (slice.left - 24),
          worldY,
        });
      }
      if (WIDTH - slice.right > 24 && Math.random() < 0.55) {
        scenery.push({
          type: Math.random() < 0.22 ? "house" : "tree",
          x: slice.right + 12 + Math.random() * (WIDTH - slice.right - 24),
          worldY,
        });
      }
    }

    if (safeZone || g.bridgePhase !== "NONE") return;

    // Helper to pick a safe water channel [minX, maxX]
    const pickChannel = () => {
      if (slice.hasIsland) {
        const leftW = slice.islandLeft - slice.left;
        const rightW = slice.right - slice.islandRight;
        if (leftW >= 34 && rightW >= 34) {
          return Math.random() < 0.5
            ? [slice.left + 14, slice.islandLeft - 14]
            : [slice.islandRight + 14, slice.right - 14];
        } else if (leftW >= 34) {
          return [slice.left + 14, slice.islandLeft - 14];
        } else if (rightW >= 34) {
          return [slice.islandRight + 14, slice.right - 14];
        }
        return null;
      }
      if (slice.right - slice.left < 40) return null;
      return [slice.left + 16, slice.right - 16];
    };

    // Spawn Fuel Depots periodically
    const fuelGap = 72 + Math.min(difficulty * 5, 32);
    if (sliceIndex - g.lastFuelSlice >= fuelGap) {
      const chan = pickChannel();
      if (chan && chan[1] > chan[0]) {
        const fx = chan[0] + Math.random() * (chan[1] - chan[0]);
        fuels.push({
          x: fx,
          worldY,
          w: 16,
          h: 34,
          alive: true,
        });
        g.lastFuelSlice = sliceIndex + Math.floor(Math.random() * 24);
      }
    }

    // Spawn Enemies
    const enemyGap = Math.max(16, 32 - difficulty * 2);
    if (sliceIndex - g.lastEnemySlice >= enemyGap && Math.random() < 0.45) {
      const chan = pickChannel();
      if (chan && chan[1] > chan[0] + 10) {
        const roll = Math.random();
        let type = "ship";
        if (roll < 0.18 + difficulty * 0.025 && sector >= 1) {
          type = "jet";
        } else if (roll < 0.62) {
          type = "heli";
        }

        const dir = Math.random() < 0.5 ? 1 : -1;
        if (type === "jet") {
          enemies.push({
            type: "jet",
            x: dir > 0 ? -18 : WIDTH + 18,
            worldY,
            dir,
            speed: 118 + difficulty * 10,
            w: 24,
            h: 12,
            points: 100,
            alive: true,
            activated: false,
          });
        } else if (type === "heli") {
          enemies.push({
            type: "heli",
            x: chan[0] + Math.random() * (chan[1] - chan[0]),
            worldY,
            dir,
            speed: 44 + difficulty * 5,
            w: 22,
            h: 12,
            points: 60,
            alive: true,
          });
        } else {
          enemies.push({
            type: "ship",
            x: chan[0] + Math.random() * (chan[1] - chan[0]),
            worldY,
            dir,
            speed: 26 + difficulty * 4,
            w: 28,
            h: 11,
            points: 30,
            alive: true,
          });
        }
        g.lastEnemySlice = sliceIndex;
      }
    }
  }

  function startNewGame() {
    audio.init();
    score = 0;
    nextExtraLifeScore = 10000;
    lives = 3;
    sector = 1;
    fuel = 100;
    checkpointSlice = 0;
    cameraY = 0;
    scrollSpeed = BASE_SPEED;
    player.x = WIDTH / 2;
    player.bank = 0;
    player.shootCooldown = 0;
    resetGenerator(0);
    state = "PLAYING";
  }

  function respawnAtCheckpoint() {
    fuel = 100;
    scrollSpeed = BASE_SPEED;
    cameraY = checkpointSlice * SLICE_H;
    player.x = WIDTH / 2;
    player.bank = 0;
    player.shootCooldown = 0;
    resetGenerator(checkpointSlice);
    state = "PLAYING";
  }

  function addScore(pts, x, worldY) {
    score += pts;
    if (score > highScore) {
      highScore = score;
      try {
        localStorage.setItem(HIGH_SCORE_KEY, String(highScore));
      } catch (_) {}
    }
    if (score >= nextExtraLifeScore) {
      lives = Math.min(9, lives + 1);
      nextExtraLifeScore += 10000;
      audio.playExtraLife();
      popups.push({ text: "1UP!", x, worldY: worldY + 14, timer: 1.2, color: "#5cd6ff" });
    }
    popups.push({ text: `+${pts}`, x, worldY, timer: 0.75, color: "#f5d742" });
  }

  function killPlayer() {
    if (state !== "PLAYING") return;
    state = "DYING";
    deathTimer = 1.2;
    lives--;
    const playerWorldY = cameraY + (PLAY_H - PLAYER_SCREEN_Y);
    explosions.push({ x: player.x, worldY: playerWorldY, timer: 0, duration: 0.7 });
    audio.playExplosion(true);
    audio.updateEngine(false, 1);
    screenFlash = 0.25;
  }

  function fireBullet() {
    if (player.shootCooldown > 0) return;
    // Allow up to 2 active shots for crisp arcade feel
    if (bullets.length >= 2) return;
    const playerWorldY = cameraY + (PLAY_H - PLAYER_SCREEN_Y);
    bullets.push({
      x: player.x,
      worldY: playerWorldY + 12,
    });
    player.shootCooldown = 0.16;
    audio.playShoot();
  }

  function isPointInLand(x, worldY, halfW = 0) {
    const s = getSliceAtWorldY(worldY);
    if (x - halfW <= s.left || x + halfW >= s.right) {
      return true;
    }
    if (s.hasIsland) {
      if (x + halfW >= s.islandLeft && x - halfW <= s.islandRight) {
        return true;
      }
    }
    return false;
  }

  function update(dt) {
    animTime += dt;
    if (screenFlash > 0) screenFlash = Math.max(0, screenFlash - dt);

    // Update explosions & popups even during DYING
    for (let i = explosions.length - 1; i >= 0; i--) {
      explosions[i].timer += dt;
      if (explosions[i].timer >= explosions[i].duration) {
        explosions.splice(i, 1);
      }
    }
    for (let i = popups.length - 1; i >= 0; i--) {
      popups[i].timer -= dt;
      popups[i].worldY += 22 * dt;
      if (popups[i].timer <= 0) {
        popups.splice(i, 1);
      }
    }

    if (state === "DYING") {
      deathTimer -= dt;
      if (deathTimer <= 0) {
        if (lives > 0) {
          respawnAtCheckpoint();
        } else {
          state = "GAMEOVER";
        }
      }
      return;
    }

    if (state !== "PLAYING") {
      audio.updateEngine(false, 1);
      return;
    }

    // Player movement
    let moveX = 0;
    if (keys.ArrowLeft || keys.KeyA) moveX -= 1;
    if (keys.ArrowRight || keys.KeyD) moveX += 1;
    player.bank = moveX;
    player.x += moveX * PLAYER_LATERAL_SPEED * dt;
    player.x = Math.max(12, Math.min(WIDTH - 12, player.x));

    // Speed control (accelerate / decelerate)
    let targetSpeed = BASE_SPEED;
    if (keys.ArrowUp || keys.KeyW) targetSpeed = MAX_SPEED;
    else if (keys.ArrowDown || keys.KeyS) targetSpeed = MIN_SPEED;
    scrollSpeed += (targetSpeed - scrollSpeed) * Math.min(1, dt * 10);

    cameraY += scrollSpeed * dt;
    audio.updateEngine(true, scrollSpeed / BASE_SPEED);

    // Shooting
    if (player.shootCooldown > 0) player.shootCooldown -= dt;
    if (keys.Space || keys.KeyZ) {
      fireBullet();
    }

    // Ensure river generated well ahead
    const topNeededSlice = Math.floor((cameraY + PLAY_H + 160) / SLICE_H);
    getSlice(topNeededSlice);

    // Prune old slices behind camera
    const minKeepSlice = Math.floor((cameraY - 80) / SLICE_H);
    while (slices.length > 0 && slices[0].index < minKeepSlice) {
      slices.shift();
    }

    const playerWorldY = cameraY + (PLAY_H - PLAYER_SCREEN_Y);

    // Fuel consumption
    const speedFactor = 0.8 + (scrollSpeed / BASE_SPEED) * 0.35;
    fuel -= 4.4 * speedFactor * dt;

    // Check refueling
    let refueling = false;
    for (const f of fuels) {
      if (!f.alive) continue;
      if (
        Math.abs(player.x - f.x) < f.w / 2 + 8 &&
        Math.abs(playerWorldY - f.worldY) < f.h / 2 + 8
      ) {
        refueling = true;
        fuel = Math.min(100, fuel + 52 * dt);
        audio.playRefuel(fuel);
      }
    }

    if (!refueling && fuel <= 25 && fuel > 0) {
      audio.playLowFuel();
    }

    if (fuel <= 0) {
      fuel = 0;
      killPlayer();
      return;
    }

    // Terrain collision (forgiving hitbox)
    if (
      isPointInLand(player.x, playerWorldY + 5, 6) ||
      isPointInLand(player.x, playerWorldY - 4, 7)
    ) {
      killPlayer();
      return;
    }

    // Update Bullets
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.worldY += (BULLET_SPEED + scrollSpeed * 0.4) * dt;

      // Off top of playfield
      if (b.worldY > cameraY + PLAY_H + 10) {
        bullets.splice(i, 1);
        continue;
      }

      // Hit land
      if (isPointInLand(b.x, b.worldY, 1)) {
        bullets.splice(i, 1);
        continue;
      }

      let hit = false;

      // Hit bridge
      for (const br of bridges) {
        if (!br.alive) continue;
        if (
          b.x >= br.left &&
          b.x <= br.right &&
          Math.abs(b.worldY - br.worldY) < br.height / 2 + 4
        ) {
          br.alive = false;
          hit = true;
          checkpointSlice = br.sliceIndex + 10;
          sector = br.sectorNum + 1;
          screenFlash = 0.28;
          audio.playExplosion(true);
          addScore(500, (br.left + br.right) / 2, br.worldY);
          // Multiple explosions across the bridge
          for (let k = -1; k <= 1; k++) {
            explosions.push({
              x: (br.left + br.right) / 2 + k * 24,
              worldY: br.worldY,
              timer: 0,
              duration: 0.55,
            });
          }
          break;
        }
      }
      if (hit) {
        bullets.splice(i, 1);
        continue;
      }

      // Hit enemies
      for (const e of enemies) {
        if (!e.alive) continue;
        if (
          Math.abs(b.x - e.x) < e.w / 2 + 3 &&
          Math.abs(b.worldY - e.worldY) < e.h / 2 + 5
        ) {
          e.alive = false;
          hit = true;
          audio.playExplosion(false);
          explosions.push({ x: e.x, worldY: e.worldY, timer: 0, duration: 0.35 });
          addScore(e.points, e.x, e.worldY);
          break;
        }
      }
      if (hit) {
        bullets.splice(i, 1);
        continue;
      }

      // Hit fuel depots (classic 80 pts!)
      for (const f of fuels) {
        if (!f.alive) continue;
        if (
          Math.abs(b.x - f.x) < f.w / 2 + 2 &&
          Math.abs(b.worldY - f.worldY) < f.h / 2 + 3
        ) {
          f.alive = false;
          hit = true;
          audio.playExplosion(false);
          explosions.push({ x: f.x, worldY: f.worldY, timer: 0, duration: 0.4 });
          addScore(80, f.x, f.worldY);
          break;
        }
      }
      if (hit) {
        bullets.splice(i, 1);
      }
    }

    // Update Enemies
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (!e.alive || e.worldY < cameraY - 50) {
        enemies.splice(i, 1);
        continue;
      }

      const screenY = PLAY_H - (e.worldY - cameraY);
      if (e.type === "jet") {
        // Jets launch when entering the top portion of the screen
        if (screenY > -10 && screenY < PLAY_H + 20) {
          e.activated = true;
        }
        if (e.activated) {
          e.x += e.dir * e.speed * dt;
          if (e.x < -30 || e.x > WIDTH + 30) {
            e.alive = false;
          }
        }
      } else if (screenY > -40 && screenY < PLAY_H + 40) {
        const nextX = e.x + e.dir * e.speed * dt;
        if (isPointInLand(nextX, e.worldY, e.w / 2 + 2)) {
          e.dir *= -1;
        } else {
          e.x = nextX;
        }
      }

      // Player vs Enemy collision
      if (
        e.alive &&
        Math.abs(player.x - e.x) < e.w / 2 + 6 &&
        Math.abs(playerWorldY - e.worldY) < e.h / 2 + 6
      ) {
        e.alive = false;
        killPlayer();
        return;
      }
    }

    // Player vs intact Bridge collision
    for (const br of bridges) {
      if (br.worldY < cameraY - 60) continue;
      if (
        br.alive &&
        Math.abs(playerWorldY - br.worldY) < br.height / 2 + 7
      ) {
        killPlayer();
        return;
      }
    }

    // Prune off-screen entities
    fuels = fuels.filter((f) => f.alive && f.worldY > cameraY - 60);
    bridges = bridges.filter((br) => br.worldY > cameraY - 80);
    scenery = scenery.filter((sc) => sc.worldY > cameraY - 40);
  }

  function worldToScreenY(worldY) {
    return PLAY_H - (worldY - cameraY);
  }

  function drawRiver() {
    // Deep Atari blue water background
    ctx.fillStyle = screenFlash > 0 ? "#4c72e8" : "#1f3fa8";
    ctx.fillRect(0, 0, WIDTH, PLAY_H);

    const startSlice = Math.floor(cameraY / SLICE_H) - 1;
    const endSlice = Math.ceil((cameraY + PLAY_H) / SLICE_H) + 1;

    for (let idx = startSlice; idx <= endSlice; idx++) {
      const s = getSlice(idx);
      const wy = idx * SLICE_H;
      const sy = Math.round(worldToScreenY(wy + SLICE_H));
      if (sy > PLAY_H || sy + SLICE_H < 0) continue;

      if (s.isRoad) {
        // Road on land banks
        ctx.fillStyle = "#5b5c66";
        ctx.fillRect(0, sy, s.left, SLICE_H + 1);
        ctx.fillRect(s.right, sy, WIDTH - s.right, SLICE_H + 1);
        // Dashed yellow road center line
        if (idx % 2 === 0) {
          ctx.fillStyle = "#f5d742";
          for (let rx = 6; rx < s.left - 8; rx += 18) {
            ctx.fillRect(rx, sy + 1, 9, 2);
          }
          for (let rx = s.right + 8; rx < WIDTH - 8; rx += 18) {
            ctx.fillRect(rx, sy + 1, 9, 2);
          }
        }
      } else {
        // Green terrain with subtle Atari horizontal banding
        const stripe = Math.floor(idx / 6) % 2 === 0;
        const landColor = stripe ? "#3f8f42" : "#367f39";
        const edgeColor = "#245727";

        ctx.fillStyle = landColor;
        ctx.fillRect(0, sy, s.left, SLICE_H + 1);
        ctx.fillRect(s.right, sy, WIDTH - s.right, SLICE_H + 1);

        // Shoreline edge
        ctx.fillStyle = edgeColor;
        ctx.fillRect(s.left - 3, sy, 3, SLICE_H + 1);
        ctx.fillRect(s.right, sy, 3, SLICE_H + 1);

        // Island
        if (s.hasIsland) {
          const iw = s.islandRight - s.islandLeft;
          ctx.fillStyle = landColor;
          ctx.fillRect(s.islandLeft, sy, iw, SLICE_H + 1);
          ctx.fillStyle = edgeColor;
          ctx.fillRect(s.islandLeft, sy, 2, SLICE_H + 1);
          ctx.fillRect(s.islandRight - 2, sy, 2, SLICE_H + 1);
        }
      }
    }
  }

  function drawBridges() {
    for (const br of bridges) {
      const sy = Math.round(worldToScreenY(br.worldY));
      if (sy < -30 || sy > PLAY_H + 30) continue;

      if (br.alive) {
        const bw = br.right - br.left;
        const top = sy - br.height / 2;
        // Bridge deck
        ctx.fillStyle = "#b87a3d";
        ctx.fillRect(br.left, top, bw, br.height);
        // Steel trusses / rails
        ctx.fillStyle = "#f5d742";
        ctx.fillRect(br.left, top, bw, 3);
        ctx.fillRect(br.left, top + br.height - 3, bw, 3);
        // Road markings on bridge
        ctx.fillStyle = "#2b2b36";
        for (let x = br.left + 6; x < br.right - 8; x += 14) {
          ctx.fillRect(x, sy - 2, 7, 4);
        }
      } else {
        // Destroyed bridge rubble edges
        ctx.fillStyle = "#5c3b1e";
        ctx.fillRect(br.left, sy - 8, 6, 16);
        ctx.fillRect(br.right - 6, sy - 8, 6, 16);
      }
    }
  }

  function drawEntities() {
    // Scenery
    for (const sc of scenery) {
      const sy = worldToScreenY(sc.worldY);
      if (sy < -20 || sy > PLAY_H + 20) continue;
      Sprites.drawScenery(ctx, sc.type, sc.x, sy);
    }

    // Fuel depots
    for (const f of fuels) {
      if (!f.alive) continue;
      const sy = worldToScreenY(f.worldY);
      if (sy < -30 || sy > PLAY_H + 30) continue;
      Sprites.drawFuelDepot(ctx, f.x, sy);
    }

    // Enemies
    const heliFrame = Math.floor(animTime * 18);
    for (const e of enemies) {
      if (!e.alive) continue;
      const sy = worldToScreenY(e.worldY);
      if (sy < -25 || sy > PLAY_H + 25) continue;
      if (e.type === "ship") Sprites.drawShip(ctx, e.x, sy, e.dir);
      else if (e.type === "heli") Sprites.drawHeli(ctx, e.x, sy, e.dir, heliFrame);
      else if (e.type === "jet") Sprites.drawJet(ctx, e.x, sy, e.dir);
    }

    // Bullets
    ctx.fillStyle = "#fff380";
    for (const b of bullets) {
      const sy = worldToScreenY(b.worldY);
      ctx.fillRect(Math.round(b.x - 1.5), Math.round(sy - 5), 3, 10);
    }

    // Player jet
    if (state === "PLAYING" || state === "PAUSED" || state === "TITLE") {
      Sprites.drawPlayer(ctx, player.x, PLAYER_SCREEN_Y, player.bank, 1.5);
    }

    // Explosions
    for (const ex of explosions) {
      const sy = worldToScreenY(ex.worldY);
      Sprites.drawExplosion(ctx, ex.x, sy, ex.timer / ex.duration);
    }

    // Floating score popups
    ctx.font = "bold 9px Courier New, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const p of popups) {
      const sy = worldToScreenY(p.worldY);
      ctx.fillStyle = "#000";
      ctx.fillText(p.text, p.x + 1, sy + 1);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, sy);
    }
  }

  function drawHUD() {
    // Classic Atari bottom panel
    ctx.fillStyle = "#5b5c66";
    ctx.fillRect(0, PLAY_H, WIDTH, HUD_H);
    ctx.fillStyle = "#181820";
    ctx.fillRect(0, PLAY_H, WIDTH, 3);
    ctx.fillStyle = "#2b2b36";
    ctx.fillRect(6, PLAY_H + 6, WIDTH - 12, HUD_H - 12);

    // Score (top-left of HUD)
    ctx.fillStyle = "#f5d742";
    ctx.font = "bold 15px Courier New, monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(String(score).padStart(6, "0"), 14, PLAY_H + 10);

    // High score (top-right of HUD)
    ctx.fillStyle = "#a5a8bd";
    ctx.font = "bold 9px Courier New, monospace";
    ctx.textAlign = "right";
    ctx.fillText(`HI ${String(highScore).padStart(6, "0")}`, WIDTH - 14, PLAY_H + 11);

    // Sector indicator
    ctx.fillStyle = "#5cd6ff";
    ctx.fillText(`SETOR ${sector}`, WIDTH - 14, PLAY_H + 24);

    // Fuel Gauge (center-bottom)
    const gaugeW = 128;
    const gaugeH = 14;
    const gaugeX = Math.round((WIDTH - gaugeW) / 2);
    const gaugeY = PLAY_H + 29;

    const lowFuel = fuel <= 25;
    const blinkRed = lowFuel && Math.floor(animTime * 8) % 2 === 0;

    ctx.fillStyle = "#111118";
    ctx.fillRect(gaugeX, gaugeY, gaugeW, gaugeH);
    ctx.strokeStyle = blinkRed ? "#ff4040" : "#f5d742";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(gaugeX + 0.5, gaugeY + 0.5, gaugeW - 1, gaugeH - 1);

    // Tick marks (E | 1/2 | F)
    ctx.fillStyle = "#8d92a3";
    ctx.fillRect(gaugeX + gaugeW / 2 - 1, gaugeY + 1, 2, 4);

    // Fuel bar fill
    const fillW = Math.max(0, Math.round(((gaugeW - 4) * fuel) / 100));
    ctx.fillStyle = lowFuel ? "#d93829" : fuel < 50 ? "#e89c24" : "#f5d742";
    ctx.fillRect(gaugeX + 2, gaugeY + 2, fillW, gaugeH - 4);

    // Needle marker
    const needleX = gaugeX + 2 + fillW;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(Math.min(gaugeX + gaugeW - 4, needleX), gaugeY + 1, 2, gaugeH - 2);

    // E and F labels
    ctx.fillStyle = blinkRed ? "#ff5252" : "#f5d742";
    ctx.font = "bold 10px Courier New, monospace";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText("E", gaugeX - 5, gaugeY + gaugeH / 2 + 1);
    ctx.textAlign = "left";
    ctx.fillText("F", gaugeX + gaugeW + 5, gaugeY + gaugeH / 2 + 1);

    // Lives (bottom-left)
    const maxIcons = Math.min(lives, 5);
    for (let i = 0; i < maxIcons; i++) {
      Sprites.drawMiniJet(ctx, 20 + i * 14, PLAY_H + 36);
    }
    if (lives > 5) {
      ctx.fillStyle = "#f4f4f4";
      ctx.font = "bold 9px Courier New, monospace";
      ctx.textAlign = "left";
      ctx.fillText(`+${lives - 5}`, 20 + 5 * 14 - 4, PLAY_H + 36);
    }
  }

  function drawOverlay() {
    if (state === "PLAYING" || state === "DYING") return;

    ctx.fillStyle = "rgba(10, 12, 22, 0.72)";
    ctx.fillRect(0, 0, WIDTH, PLAY_H);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    if (state === "TITLE") {
      ctx.fillStyle = "#d93829";
      ctx.font = "bold 30px Courier New, monospace";
      ctx.fillText("RIVER RAID", WIDTH / 2 + 2, 108);
      ctx.fillStyle = "#f5d742";
      ctx.fillText("RIVER RAID", WIDTH / 2, 106);

      ctx.fillStyle = "#5cd6ff";
      ctx.font = "bold 11px Courier New, monospace";
      ctx.fillText("ATARI 2600 TRIBUTE", WIDTH / 2, 134);

      ctx.fillStyle = "#e8e6dc";
      ctx.font = "11px Courier New, monospace";
      ctx.fillText("DESTRUA AS PONTES PARA AVANCAR", WIDTH / 2, 178);
      ctx.fillText("PASSE SOBRE [FUEL] PARA ABASTECER", WIDTH / 2, 198);
      ctx.fillText("VIDA EXTRA A CADA 10.000 PONTOS", WIDTH / 2, 218);

      if (Math.floor(animTime * 2.5) % 2 === 0) {
        ctx.fillStyle = "#f5d742";
        ctx.font = "bold 13px Courier New, monospace";
        ctx.fillText("PRESSIONE ESPACO OU CLIQUE", WIDTH / 2, 272);
      }
    } else if (state === "PAUSED") {
      ctx.fillStyle = "#f5d742";
      ctx.font = "bold 24px Courier New, monospace";
      ctx.fillText("PAUSADO", WIDTH / 2, PLAY_H / 2 - 14);
      ctx.fillStyle = "#e8e6dc";
      ctx.font = "11px Courier New, monospace";
      ctx.fillText("PRESSIONE P PARA CONTINUAR", WIDTH / 2, PLAY_H / 2 + 18);
    } else if (state === "GAMEOVER") {
      ctx.fillStyle = "#d93829";
      ctx.font = "bold 28px Courier New, monospace";
      ctx.fillText("GAME OVER", WIDTH / 2, 126);

      ctx.fillStyle = "#f5d742";
      ctx.font = "bold 14px Courier New, monospace";
      ctx.fillText(`PONTUACAO: ${score}`, WIDTH / 2, 170);

      ctx.fillStyle = "#5cd6ff";
      ctx.font = "bold 12px Courier New, monospace";
      ctx.fillText(`RECORDE: ${highScore}`, WIDTH / 2, 194);
      ctx.fillText(`SETOR ALCANCADO: ${sector}`, WIDTH / 2, 216);

      if (Math.floor(animTime * 2.5) % 2 === 0) {
        ctx.fillStyle = "#e8e6dc";
        ctx.font = "bold 12px Courier New, monospace";
        ctx.fillText("ESPACO OU CLIQUE PARA REINICIAR", WIDTH / 2, 268);
      }
    }
  }

  function render() {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    drawRiver();
    drawBridges();
    drawEntities();
    drawHUD();
    drawOverlay();
  }

  // Controls & UI buttons
  function togglePause() {
    if (state === "PLAYING") {
      state = "PAUSED";
      btnPause.textContent = "RETOMAR";
      audio.updateEngine(false, 1);
    } else if (state === "PAUSED") {
      state = "PLAYING";
      btnPause.textContent = "PAUSAR";
    }
  }

  function toggleSound() {
    audio.init();
    audio.setEnabled(!audio.enabled);
    btnSound.textContent = audio.enabled ? "SOM: ON" : "SOM: OFF";
  }

  function toggleCrt() {
    const on = screenWrapper.classList.toggle("crt-on");
    btnCrt.textContent = on ? "CRT: ON" : "CRT: OFF";
  }

  window.addEventListener("keydown", (e) => {
    if (
      ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)
    ) {
      e.preventDefault();
    }
    keys[e.code] = true;

    if (e.code === "KeyP" || e.code === "Escape") {
      togglePause();
      return;
    }
    if (e.code === "KeyM") {
      toggleSound();
      return;
    }
    if (e.code === "KeyC") {
      toggleCrt();
      return;
    }

    if (
      (state === "TITLE" || state === "GAMEOVER") &&
      (e.code === "Space" || e.code === "Enter")
    ) {
      startNewGame();
    }
  });

  window.addEventListener("keyup", (e) => {
    keys[e.code] = false;
  });

  canvas.addEventListener("mousedown", () => {
    if (state === "TITLE" || state === "GAMEOVER") {
      startNewGame();
    } else if (state === "PLAYING") {
      audio.init();
      fireBullet();
    }
  });

  btnSound.addEventListener("click", toggleSound);
  btnCrt.addEventListener("click", toggleCrt);
  btnPause.addEventListener("click", togglePause);

  // Initialize title background river
  resetGenerator(0);

  // Main game loop
  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})();
