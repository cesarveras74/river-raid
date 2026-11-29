// Crisp Atari 2600-style pixel art sprite renderer
const Sprites = (() => {
  function drawPixelMap(ctx, map, palette, x, y, scale = 1, flipX = false) {
    const h = map.length;
    const w = map[0].length;
    const ox = Math.round(x - (w * scale) / 2);
    const oy = Math.round(y - (h * scale) / 2);

    for (let row = 0; row < h; row++) {
      const line = map[row];
      for (let col = 0; col < w; col++) {
        const ch = line[col];
        if (ch === "." || ch === " ") continue;
        const color = palette[ch];
        if (!color) continue;
        ctx.fillStyle = color;
        const drawCol = flipX ? w - 1 - col : col;
        ctx.fillRect(ox + drawCol * scale, oy + row * scale, scale, scale);
      }
    }
  }

  const PALETTE = {
    W: "#f4f4f4", // white
    Y: "#f5d742", // bright yellow
    O: "#e87a24", // orange
    R: "#d93829", // red
    P: "#e85d88", // pink (fuel)
    C: "#5cd6ff", // cyan cockpit
    G: "#2c6b30", // dark green
    L: "#52ad56", // light green
    D: "#2b2b36", // dark grey
    S: "#8d92a3", // silver/grey
    B: "#151926", // black/navy
    T: "#c9a66b", // tan
    M: "#7b3fa0", // purple
  };

  const PLAYER_CENTER = [
    "......W......",
    "......W......",
    ".....WCW.....",
    ".....WCW.....",
    "....WWWWW....",
    "...WWWWWWW...",
    "..WWWRWRWWW..",
    ".WWWWWWWWWWW.",
    "WWWWW.W.WWWWW",
    "WW....W....WW",
    ".....WWW.....",
    "....WWRWW....",
    ".....O.O.....",
  ];

  const PLAYER_BANK = [
    ".....W.......",
    ".....W.......",
    "....WCW......",
    "....WCW......",
    "...WWWWW.....",
    "..WWWWWWW....",
    ".WWWRWRWWW...",
    "WWWWWWWWWW...",
    "WWWW.W.WWW...",
    "WW...W..W....",
    "....WWW......",
    "...WWRWW.....",
    "....O.O......",
  ];

  const SHIP = [
    "..........D.........",
    ".........DDD........",
    "......SSSSSSS.......",
    "....SSSSSSSSSSS.....",
    "RRRRRRRRRRRRRRRRRRRR",
    ".RRRRRRRRRRRRRRRRRR.",
    "..DDDDDDDDDDDDDDDD..",
  ];

  const HELI_1 = [
    "..SSSSSSSSSSSS..",
    ".......S........",
    "....YYYYYY......",
    "..YYCCYYYYYY..S.",
    ".YYYYYYYYYYYYSS.",
    "..YYYYYYYYY.....",
    "....S....S......",
    "..SSSSSSSSSS....",
  ];

  const HELI_2 = [
    ".....SSSSSS.....",
    ".......S........",
    "....YYYYYY......",
    "..YYCCYYYYYY..S.",
    ".YYYYYYYYYYYYSS.",
    "..YYYYYYYYY.....",
    "....S....S......",
    "..SSSSSSSSSS....",
  ];

  const JET = [
    ".......RR.......",
    "......RRRR......",
    "....RRRRRRRR....",
    "RR.CCRRRRRRRRRRR",
    "RRRRRRRRRRRRRR..",
    "....RRRRRRRR....",
    "......RRRR......",
    ".......RR.......",
  ];

  const HOUSE = [
    "....RRRR....",
    "..RRRRRRRR..",
    ".RRRRRRRRRR.",
    "..WWWWWWWW..",
    "..WWDWWWDW..",
    "..WWDWWWDW..",
    "..WWWWWWWW..",
  ];

  const TREE = [
    "...LL...",
    "..LLLL..",
    ".LLGLLL.",
    "LLGLLGLL",
    ".GGGGGG.",
    "...OO...",
    "...OO...",
  ];

  const EXPLOSION_1 = [
    "....O....",
    ".O..Y..O.",
    "..OYYYO..",
    "O.YYWYY.O",
    "..OYYYO..",
    ".O..Y..O.",
    "....O....",
  ];

  const EXPLOSION_2 = [
    ".R.....R.",
    "...O.O...",
    ".O.RYR.O.",
    "..RYWYR..",
    ".O.RYR.O.",
    "...O.O...",
    ".R.....R.",
  ];

  const EXPLOSION_3 = [
    "R...R...R",
    "..R...R..",
    "....O....",
    "R..O.O..R",
    "....O....",
    "..R...R..",
    "R...R...R",
  ];

  function drawPlayer(ctx, x, y, bankDir = 0, scale = 1.5) {
    if (bankDir === 0) {
      drawPixelMap(ctx, PLAYER_CENTER, PALETTE, x, y, scale, false);
    } else {
      drawPixelMap(ctx, PLAYER_BANK, PALETTE, x, y, scale, bankDir > 0);
    }
  }

  function drawShip(ctx, x, y, dir = 1) {
    drawPixelMap(ctx, SHIP, PALETTE, x, y, 1.5, dir < 0);
  }

  function drawHeli(ctx, x, y, dir = 1, frame = 0) {
    const map = frame % 2 === 0 ? HELI_1 : HELI_2;
    drawPixelMap(ctx, map, PALETTE, x, y, 1.5, dir < 0);
  }

  function drawJet(ctx, x, y, dir = 1) {
    drawPixelMap(ctx, JET, PALETTE, x, y, 1.5, dir < 0);
  }

  function drawFuelDepot(ctx, x, y) {
    const w = 16;
    const h = 34;
    const left = Math.round(x - w / 2);
    const top = Math.round(y - h / 2);

    // Alternating classic Atari pink & white stripes
    const stripes = ["#e85d88", "#f4f4f4", "#e85d88", "#f4f4f4", "#e85d88"];
    const stripeH = h / stripes.length;
    stripes.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.fillRect(left, Math.round(top + i * stripeH), w, Math.ceil(stripeH));
    });

    // Border
    ctx.strokeStyle = "#8c1d40";
    ctx.lineWidth = 1;
    ctx.strokeRect(left + 0.5, top + 0.5, w - 1, h - 1);

    // Vertical F U E L letters
    ctx.fillStyle = "#181820";
    ctx.font = "bold 7px Courier New, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const letters = ["F", "U", "E", "L"];
    letters.forEach((ch, idx) => {
      ctx.fillText(ch, x, top + 5 + idx * 8);
    });
  }

  function drawScenery(ctx, type, x, y) {
    if (type === "house") {
      drawPixelMap(ctx, HOUSE, PALETTE, x, y, 1.4, false);
    } else {
      drawPixelMap(ctx, TREE, PALETTE, x, y, 1.6, false);
    }
  }

  function drawExplosion(ctx, x, y, progress) {
    let map = EXPLOSION_1;
    let scale = 2.0;
    if (progress > 0.65) {
      map = EXPLOSION_3;
      scale = 2.6;
    } else if (progress > 0.3) {
      map = EXPLOSION_2;
      scale = 2.3;
    }
    drawPixelMap(ctx, map, PALETTE, x, y, scale, false);
  }

  function drawMiniJet(ctx, x, y) {
    drawPixelMap(ctx, PLAYER_CENTER, PALETTE, x, y, 0.85, false);
  }

  return {
    drawPlayer,
    drawShip,
    drawHeli,
    drawJet,
    drawFuelDepot,
    drawScenery,
    drawExplosion,
    drawMiniJet,
  };
})();

window.Sprites = Sprites;
