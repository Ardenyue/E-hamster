// 2.5D 双面斜 45° 等轴测赛博生态缸（支持前后分层 3D 滚筒内部真实跑轮：敲键盘即刻跳进滚轮飞奔、自主跑轮锻炼、点击跑轮逗它上轮）
(function () {
  const canvas = document.getElementById('terrariumCanvas');
  const ctx = canvas.getContext('2d');

  const SHAVINGS = [];
  (function initShavings() {
    let seed = 1337;
    const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    const cols = ['#f2c27e', '#e5ae67', '#d1934c', '#bd7e3a', '#f6ce92', '#a86b2b', '#ebb872'];
    for (let i = 0; i < 880; i++) {
      SHAVINGS.push({
        u: 0.02 + rand() * 0.96,
        v: 0.03 + rand() * 0.94,
        w: 5 + Math.floor(rand() * 8),
        h: 2 + Math.floor(rand() * 3),
        ang: (rand() - 0.5) * 0.85,
        col: cols[Math.floor(rand() * cols.length)],
      });
    }
  })();

  const WHEEL_ENTRY_U = 0.72;
  const WHEEL_ENTRY_V = 0.52;

  const actor = {
    u: 0.46,
    v: 0.62,
    targetU: 0.46,
    targetV: 0.62,
    facing: 1,
    inWheel: false,
    wheelRunUntil: 0,
    nextWanderAt: 3.0,
    tempAnim: 'eat_seed',
    tempUntil: 2.5,
    awakeGraceUntil: 45.0,
    speech: '',
    speechUntil: 0,
  };

  let snapshot = null;
  let lastKeyCount = null;
  let activeTool = 'hand';
  let wheelAngle = 0;
  let wheelOmega = 0;
  let mouseX = -999, mouseY = -999;
  let sweeping = false;
  let sweepProgress = 0;
  let scanUntil = 0;
  let bandAidUntil = 0;
  let peekUntil = 0;
  let nextPeekAt = 0;
  let particles = [];
  let onInteractCallback = null;

  function setSnapshot(snap) {
    const prevKeys = lastKeyCount;
    const nextKeys = snap?.state?.totalKeystrokes;
    snapshot = snap;
    if (typeof nextKeys === 'number') {
      if (prevKeys !== null && nextKeys > prevKeys) {
        // 一旦检测到敲键盘/鼠标发电，立刻触发上跑轮奔跑！
        const nowSec = performance.now() / 1000;
        wakeBriefly(40);
        actor.wheelRunUntil = Math.max(actor.wheelRunUntil, nowSec + 4.5);
        actor.tempUntil = 0;
      }
      lastKeyCount = nextKeys;
    }
  }

  function setTool(tool) {
    activeTool = tool;
    canvas.style.cursor = tool === 'shovel' ? 'crosshair' : 'default';
  }

  function wakeBriefly(sec = 35) {
    actor.awakeGraceUntil = Math.max(actor.awakeGraceUntil, performance.now() / 1000 + sec);
  }

  function requestWheelSprint(durationSec = 8.0, speech = '') {
    const now = performance.now() / 1000;
    wakeBriefly(durationSec + 25);
    actor.tempUntil = 0;
    actor.wheelRunUntil = Math.max(actor.wheelRunUntil, now + durationSec);
    actor.targetU = WHEEL_ENTRY_U;
    actor.targetV = WHEEL_ENTRY_V;
    if (speech) {
      actor.speech = speech;
      actor.speechUntil = now + 2.6;
    }
  }

  function triggerAnim(anim, durationSec = 2.8, speech = '') {
    const now = performance.now() / 1000;
    wakeBriefly(35);
    // 喂食/滚沙/被咬时从跑轮下来执行互动动作
    if (anim === 'sand_roll' || anim === 'eat_seed' || anim === 'bite') {
      actor.inWheel = false;
      actor.wheelRunUntil = 0;
    }
    actor.tempAnim = anim;
    actor.tempUntil = now + durationSec;
    if (speech) {
      actor.speech = speech;
      actor.speechUntil = now + Math.max(2.6, durationSec);
    }
    if (anim === 'bite') {
      bandAidUntil = now + 2.8;
      const pane = document.getElementById('stagePane');
      pane.classList.remove('shaking');
      void pane.offsetWidth;
      pane.classList.add('shaking');
    } else if (anim === 'sand_roll') {
      actor.u = 0.60;
      actor.v = 0.32;
      actor.targetU = 0.60;
      actor.targetV = 0.32;
      spawnParticles(0.60, 0.30, '#f3e5c8', 18);
    } else if (anim === 'eat_seed') {
      spawnParticles(actor.u, actor.v, '#e8b858', 10);
    }
  }

  function triggerSpeech(text, durationSec = 3.0) {
    const now = performance.now() / 1000;
    actor.speech = text;
    actor.speechUntil = now + durationSec;
  }

  function triggerScanBeam() {
    scanUntil = performance.now() / 1000 + 1.4;
  }

  function getIsoBox() {
    const w = canvas.getBoundingClientRect().width;
    const h = canvas.getBoundingClientRect().height;
    const tw = Math.min(w * 0.84, 650);
    const th = Math.min(h * 0.80, 430);
    const cx = w * 0.50;
    const cy = h * 0.50;

    return {
      w, h, cx, cy, tw, th,
      L_top: { x: cx - tw * 0.43, y: cy - th * 0.31 },
      B_top: { x: cx + tw * 0.14, y: cy - th * 0.46 },
      R_top: { x: cx + tw * 0.44, y: cy - th * 0.31 },
      F_top: { x: cx - tw * 0.14, y: cy - th * 0.15 },

      L_bot: { x: cx - tw * 0.43, y: cy + th * 0.19 },
      B_bot: { x: cx + tw * 0.14, y: cy + th * 0.03 },
      R_bot: { x: cx + tw * 0.44, y: cy + th * 0.19 },
      F_bot: { x: cx - tw * 0.14, y: cy + th * 0.37 },
    };
  }

  function floorToScreen(u, v, heightOffset = 10) {
    const g = getIsoBox();
    const backX = g.L_bot.x + (g.B_bot.x - g.L_bot.x) * u;
    const backY = g.L_bot.y + (g.B_bot.y - g.L_bot.y) * u;
    const frontX = g.F_bot.x + (g.R_bot.x - g.F_bot.x) * u;
    const frontY = g.F_bot.y + (g.R_bot.y - g.F_bot.y) * u;
    return {
      x: backX + (frontX - backX) * v,
      y: backY + (frontY - backY) * v - heightOffset,
    };
  }

  function getWheelScreenGeom(g) {
    const wheelPt = floorToScreen(0.77, 0.50);
    const wheelR = Math.min(g.tw, g.th) * 0.17;
    return {
      cx: wheelPt.x,
      cy: wheelPt.y - wheelR * 0.85,
      r: wheelR,
    };
  }

  function spawnParticles(u, v, color, count = 10) {
    const pt = floorToScreen(u, v);
    for (let i = 0; i < count; i++) {
      particles.push({
        x: pt.x + (Math.random() - 0.5) * 22,
        y: pt.y + (Math.random() - 0.5) * 12,
        vx: (Math.random() - 0.5) * 55,
        vy: -18 - Math.random() * 45,
        life: 0.55 + Math.random() * 0.4,
        color,
        size: 3,
      });
    }
  }

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
  }
  window.addEventListener('resize', resize);
  resize();

  // ==================== 鼠标与拖拽命中交互 ====================
  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = e.clientX - rect.left;
    mouseY = e.clientY - rect.top;

    if (activeTool === 'shovel' && sweeping && snapshot?.state?.beddingClean < 99) {
      sweepProgress += Math.hypot(e.movementX, e.movementY);
      if (Math.random() < 0.35) {
        particles.push({ x: mouseX, y: mouseY, vx: (Math.random() - 0.5) * 38, vy: -26, life: 0.38, color: '#e5ae67', size: 3 });
      }
      if (sweepProgress > 130) {
        sweepProgress = 0;
        sweeping = false;
        if (onInteractCallback) onInteractCallback('clean_bedding');
      }
    }
  });

  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    wakeBriefly(30);

    if (activeTool === 'shovel') {
      sweeping = true;
      sweepProgress = 0;
      return;
    }
    if (!snapshot || !snapshot.state || !onInteractCallback) return;
    const st = snapshot.state;
    const g = getIsoBox();
    const wg = getWheelScreenGeom(g);

    // 1. 命中仓鼠本体（含跑轮内或地面上）
    const curHamPt = actor.inWheel
      ? window.PixelArt.getWheelRunnerPlacement(wg.cx, wg.cy, wg.r, wheelAngle, Math.min(1, wheelOmega / 9.5), true)
      : floorToScreen(actor.u, actor.v);
    if (st.alive && !st.escaped && Math.hypot(x - curHamPt.x, y - (curHamPt.y - 24)) < 42) {
      onInteractCallback('pet_hamster', { gentle: !e.shiftKey });
      return;
    }

    // 2. 点击右侧 3D 霓虹跑轮：直接哄它跳进滚轮飞奔锻炼！
    if (st.alive && !st.escaped && !st.pancakeMode && !st.illness?.active && Math.hypot(x - wg.cx, y - wg.cy) < wg.r * 1.12) {
      requestWheelSprint(9.0, '吱！上轮子跑两圈');
      return;
    }

    // 3. 左前角陶土食盆 (0.24, 0.85)
    const foodPt = floorToScreen(0.24, 0.85);
    if (Math.hypot(x - foodPt.x, y - foodPt.y) < 34) {
      onInteractCallback('click_food_bowl');
      return;
    }

    // 4. 左后壁挂发光水壶
    const wAnchor = getWaterBottlePos();
    if (Math.hypot(x - wAnchor.x, y - wAnchor.y) < 32) {
      onInteractCallback('click_water_bottle');
      return;
    }

    // 5. 中后方陶瓷浴沙盆 (0.60, 0.30)
    const sandPt = floorToScreen(0.60, 0.30);
    if (Math.hypot(x - sandPt.x, y - sandPt.y) < 38) {
      onInteractCallback('click_sand_bath');
      return;
    }

    // 6. 顶部铁丝网盖区域
    if (y >= g.B_top.y - 10 && y <= g.F_top.y + 10 && x >= g.L_top.x && x <= g.R_top.x) {
      if (st.escaped) onInteractCallback('click_deploy_trap');
      else if (st.lidDurability < 98) onInteractCallback('click_weld_lid');
    }
  });

  canvas.addEventListener('pointerup', () => { sweeping = false; });

  canvas.addEventListener('dblclick', () => {
    if (!snapshot?.state?.alive || snapshot?.state?.escaped) return;
    triggerAnim('startled', 1.1);
    if (onInteractCallback) onInteractCallback('knock_glass');
  });

  canvas.addEventListener('dragover', (e) => e.preventDefault());
  canvas.addEventListener('drop', (e) => {
    e.preventDefault();
    const item = e.dataTransfer.getData('text/plain');
    if (!item || !onInteractCallback) return;
    if (item === 'snack_seed') onInteractCallback('drop_snack');
    else if (item.startsWith('med_')) onInteractCallback('drop_medicine', { medKey: item });
  });

  // ==================== 场景部件绘制 ====================
  function drawCyberRoomAndDesk(g, isNight) {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, g.h);
    bgGrad.addColorStop(0, isNight ? '#0d111c' : '#131928');
    bgGrad.addColorStop(1, isNight ? '#131929' : '#1a2235');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, g.w, g.h);

    ctx.strokeStyle = '#090c14';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(0, 42); ctx.lineTo(g.w * 0.36, 42); ctx.lineTo(g.w * 0.36, g.h * 0.55);
    ctx.moveTo(0, 62); ctx.lineTo(g.w * 0.24, 62);
    ctx.moveTo(g.w * 0.82, 0); ctx.lineTo(g.w * 0.82, g.h * 0.48); ctx.lineTo(g.w, g.h * 0.48);
    ctx.stroke();

    ctx.strokeStyle = '#1b2234';
    ctx.lineWidth = 6;
    ctx.stroke();

    ctx.fillStyle = '#141a29';
    ctx.strokeStyle = '#0a0d15';
    ctx.lineWidth = 2;
    ctx.fillRect(8, g.h * 0.44, 48, 86);
    ctx.strokeRect(8, g.h * 0.44, 48, 86);
    ctx.fillStyle = '#2d9cdb';
    ctx.fillRect(28, g.h * 0.44 + 28, 3, 3);
    ctx.fillRect(34, g.h * 0.44 + 28, 3, 3);

    const dL = { x: g.L_bot.x - 52, y: g.L_bot.y + 4 };
    const dB = { x: g.B_bot.x + 12, y: g.B_bot.y - 26 };
    const dR = { x: g.R_bot.x + 56, y: g.R_bot.y + 8 };
    const dF = { x: g.F_bot.x - 8, y: g.F_bot.y + 52 };

    const deskTopGrad = ctx.createLinearGradient(dL.x, dB.y, dR.x, dF.y);
    deskTopGrad.addColorStop(0, '#2a3346');
    deskTopGrad.addColorStop(0.55, '#354056');
    deskTopGrad.addColorStop(1, '#262f42');
    ctx.fillStyle = deskTopGrad;
    ctx.beginPath();
    ctx.moveTo(dL.x, dL.y);
    ctx.lineTo(dB.x, dB.y);
    ctx.lineTo(dR.x, dR.y);
    ctx.lineTo(dF.x, dF.y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#111520';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = '#1d2434';
    ctx.beginPath();
    ctx.moveTo(dL.x, dL.y);
    ctx.lineTo(dF.x, dF.y);
    ctx.lineTo(dF.x, g.h + 10);
    ctx.lineTo(dL.x, g.h + 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#21293b';
    ctx.beginPath();
    ctx.moveTo(dF.x, dF.y);
    ctx.lineTo(dR.x, dR.y);
    ctx.lineTo(dR.x, g.h + 10);
    ctx.lineTo(dF.x, g.h + 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#4c5a75';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(dL.x + 2, dL.y + 1);
    ctx.lineTo(dF.x, dF.y - 1);
    ctx.lineTo(dR.x - 2, dR.y + 1);
    ctx.stroke();

    const ledX = dF.x + (dR.x - dF.x) * 0.78;
    const ledY = dF.y + (dR.y - dF.y) * 0.78 + 12;
    ctx.fillStyle = '#111622';
    ctx.fillRect(ledX - 10, ledY - 4, 22, 8);
    ctx.fillStyle = '#3cf2ff';
    ctx.fillRect(ledX - 2, ledY - 1, 5, 3);
  }

  function drawRivetedBracket(x, y, w = 22, h = 20) {
    const x0 = Math.round(x - w / 2);
    const y0 = Math.round(y - h / 2);
    ctx.fillStyle = '#121622';
    ctx.fillRect(x0 - 2, y0 - 2, w + 4, h + 4);
    ctx.fillStyle = '#333d52';
    ctx.fillRect(x0, y0, w, h);
    ctx.fillStyle = '#52607a';
    ctx.fillRect(x0, y0, w, 2);
    ctx.fillRect(x0, y0, 2, h);
    ctx.fillStyle = '#202737';
    ctx.fillRect(Math.round(x) - 1, y0 + 2, 2, h - 4);
    const rivets = [[x0 + 4, y0 + 4], [x0 + w - 6, y0 + 4], [x0 + 4, y0 + h - 6], [x0 + w - 6, y0 + h - 6]];
    for (const [rx, ry] of rivets) {
      ctx.fillStyle = '#161b28';
      ctx.fillRect(rx, ry, 3, 3);
      ctx.fillStyle = '#687794';
      ctx.fillRect(rx, ry, 2, 2);
    }
  }

  function drawNeonRail(a, b, colStart, colEnd, glowAlpha = 1.0) {
    ctx.strokeStyle = '#131722';
    ctx.lineWidth = 8;
    ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();

    ctx.strokeStyle = '#2b344a';
    ctx.lineWidth = 5;
    ctx.stroke();

    const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
    grad.addColorStop(0, colStart);
    grad.addColorStop(1, colEnd);
    ctx.save();
    ctx.strokeStyle = grad;
    ctx.shadowColor = colStart;
    ctx.shadowBlur = 10 * glowAlpha;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.restore();
  }

  function drawWovenStrawNest(cx, cy) {
    ctx.fillStyle = 'rgba(28, 16, 8, 0.38)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 6, 54, 24, -0.08, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#b97b38';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 50, 23, -0.08, 0, Math.PI * 2);
    ctx.fill();

    const ringCols = ['#e6ac63', '#f2c380', '#c98842', '#9e6226'];
    for (let ring = 0; ring < 3; ring++) {
      const rx = 46 - ring * 7;
      const ry = 20 - ring * 3;
      const segs = 24;
      for (let i = 0; i < segs; i++) {
        const a = (i * Math.PI * 2) / segs + ring * 0.2;
        const sx = cx + Math.cos(a) * rx;
        const sy = cy - ring * 2.5 + Math.sin(a) * ry;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(a + Math.PI / 2);
        ctx.fillStyle = ringCols[(i + ring) % ringCols.length];
        ctx.fillRect(-6, -2, 12, 3);
        ctx.restore();
      }
    }

    const holeGrad = ctx.createRadialGradient(cx, cy - 3, 3, cx, cy - 3, 24);
    holeGrad.addColorStop(0, '#361e0e');
    holeGrad.addColorStop(0.7, '#5c361a');
    holeGrad.addColorStop(1, '#9c622c');
    ctx.fillStyle = holeGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 4, 22, 10, -0.08, 0, Math.PI * 2);
    ctx.fill();
  }

  function getWaterBottlePos() {
    const g = getIsoBox();
    const f = 0.62;
    const wx = g.L_top.x + (g.B_top.x - g.L_top.x) * f;
    const wy = g.L_top.y + (g.B_top.y - g.L_top.y) * f + (g.L_bot.y - g.L_top.y) * 0.60;
    return { x: wx, y: wy };
  }

  function drawGlassWaterBottle(waterPct) {
    const p = getWaterBottlePos();
    const bw = 24, bh = 44;
    const bx = Math.round(p.x - bw / 2);
    const by = Math.round(p.y - bh / 2);

    ctx.fillStyle = '#141824';
    ctx.fillRect(bx - 10, p.y - 6, 12, 14);
    ctx.fillStyle = '#48546b';
    ctx.fillRect(bx - 8, p.y - 4, 9, 10);
    ctx.fillStyle = '#73829e';
    ctx.fillRect(bx - 6, p.y - 2, 2, 2);
    ctx.fillRect(bx - 6, p.y + 2, 2, 2);

    ctx.fillStyle = 'rgba(186, 238, 255, 0.16)';
    ctx.strokeStyle = '#1b2838';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 7);
    ctx.fill();
    ctx.stroke();

    const pct = Math.max(0.05, Math.min(1, waterPct));
    const wh = Math.round((bh - 12) * pct);
    const wy = by + bh - 5 - wh;
    ctx.save();
    ctx.fillStyle = 'rgba(72, 206, 255, 0.72)';
    ctx.shadowColor = '#38f2ff';
    ctx.shadowBlur = 10;
    ctx.fillRect(bx + 2, wy, bw - 4, wh);
    ctx.fillStyle = '#b8f7ff';
    ctx.beginPath();
    ctx.ellipse(p.x, wy, bw / 2 - 2, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#5a6882';
    ctx.fillRect(bx - 1, p.y - 2, bw + 2, 5);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.fillRect(bx + 4, by + 5, 2, bh - 12);

    ctx.fillStyle = '#8b99b0';
    ctx.strokeStyle = '#182030';
    ctx.lineWidth = 1.5;
    ctx.fillRect(p.x - 6, by + bh - 2, 12, 7);
    ctx.strokeRect(p.x - 6, by + bh - 2, 12, 7);

    ctx.strokeStyle = '#182030';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(p.x, by + bh + 5); ctx.lineTo(p.x + 11, by + bh + 17); ctx.stroke();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  function drawCeramicSandBowl(pt, cleanPct) {
    const rx = 38, ry = 15, h = 13;
    ctx.fillStyle = 'rgba(35, 20, 10, 0.35)';
    ctx.beginPath(); ctx.ellipse(pt.x, pt.y + h + 2, rx + 3, ry + 2, 0, 0, Math.PI * 2); ctx.fill();

    const wallGrad = ctx.createLinearGradient(pt.x - rx, pt.y, pt.x + rx, pt.y);
    wallGrad.addColorStop(0, '#afa699');
    wallGrad.addColorStop(0.6, '#8f867a');
    wallGrad.addColorStop(1, '#6e665c');
    ctx.fillStyle = wallGrad;
    ctx.strokeStyle = '#211c22';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.y + h, rx, ry, 0, 0, Math.PI);
    ctx.lineTo(pt.x - rx, pt.y);
    ctx.ellipse(pt.x, pt.y, rx, ry, 0, Math.PI, 0, true);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#756d63';
    ctx.strokeStyle = '#d6cec2';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(pt.x, pt.y, rx - 1, ry - 1, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    ctx.fillStyle = cleanPct < 45 ? '#bfb199' : '#f4e6cc';
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.y + 1, rx - 5, ry - 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff7e8';
    ctx.beginPath();
    ctx.ellipse(pt.x - 4, pt.y - 1, rx * 0.45, ry * 0.35, -0.1, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawStonewareFoodBowl(pt, foodPct, quality, buried) {
    const rx = 27, ry = 11, h = 12;
    ctx.fillStyle = 'rgba(35, 20, 10, 0.38)';
    ctx.beginPath(); ctx.ellipse(pt.x, pt.y + h + 2, rx + 2, ry + 2, 0, 0, Math.PI * 2); ctx.fill();

    const wallGrad = ctx.createLinearGradient(pt.x - rx, pt.y, pt.x + rx, pt.y);
    wallGrad.addColorStop(0, '#b5b2a8');
    wallGrad.addColorStop(0.55, '#96938a');
    wallGrad.addColorStop(1, '#706d66');
    ctx.fillStyle = wallGrad;
    ctx.strokeStyle = '#1e1a20';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.y + h, rx, ry, 0, 0, Math.PI);
    ctx.lineTo(pt.x - rx, pt.y);
    ctx.ellipse(pt.x, pt.y, rx, ry, 0, Math.PI, 0, true);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#473e37';
    ctx.strokeStyle = '#ccc8be';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(pt.x, pt.y, rx - 1, ry - 1, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    if (buried) {
      ctx.fillStyle = '#dfa259';
      ctx.beginPath(); ctx.ellipse(pt.x, pt.y - 1, rx - 3, ry - 2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f2c27e';
      ctx.fillRect(pt.x - 10, pt.y - 4, 8, 3);
      ctx.fillRect(pt.x + 2, pt.y - 2, 9, 3);
    } else if (foodPct > 5) {
      const count = Math.max(4, Math.round((foodPct / 100) * 20));
      const grainCols = quality === 'cheap'
        ? ['#78716c', '#57534e', '#a8a29e']
        : ['#d9a243', '#b87f28', '#332f2c', '#e6c27a', '#6b8e4e'];
      for (let i = 0; i < count; i++) {
        const a = i * 2.399;
        const r = Math.sqrt(i / 20) * (rx - 7);
        const gx = pt.x + Math.cos(a) * r;
        const gy = pt.y + 1 + Math.sin(a) * (ry - 4) * 0.65;
        ctx.fillStyle = '#1f1a1c';
        ctx.fillRect(Math.round(gx) - 1, Math.round(gy) - 1, 6, 4);
        ctx.fillStyle = grainCols[i % grainCols.length];
        ctx.fillRect(Math.round(gx), Math.round(gy), 4, 2);
      }
    }

    ctx.fillStyle = '#231c18';
    ctx.fillRect(pt.x + rx + 5, pt.y + 8, 6, 4);
    ctx.fillStyle = '#d9a243';
    ctx.fillRect(pt.x + rx + 6, pt.y + 9, 4, 2);
    ctx.fillStyle = '#231c18';
    ctx.fillRect(pt.x + rx - 2, pt.y + 13, 5, 3);
    ctx.fillStyle = '#c48832';
    ctx.fillRect(pt.x + rx - 1, pt.y + 14, 3, 2);
  }

  // ==================== 主渲染管线 ====================
  let lastTs = performance.now();
  function render(now) {
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;
    const t = now / 1000;

    const g = getIsoBox();
    const st = snapshot?.state;
    const apm = snapshot?.apm || 0;
    const speedNorm = Math.min(1, apm / 160);

    const hour = new Date().getHours() + new Date().getMinutes() / 60;
    const isNight = hour >= 19 || hour < 6.5;
    const neonGlow = isNight ? 1.15 : 0.78;

    // 1. 工业暗房背景 + 斜 45° 金属实验桌
    drawCyberRoomAndDesk(g, isNight);

    // 2. 生态缸后左壁 & 后右壁
    ctx.fillStyle = 'rgba(20, 32, 48, 0.72)';
    ctx.beginPath();
    ctx.moveTo(g.L_top.x, g.L_top.y);
    ctx.lineTo(g.B_top.x, g.B_top.y);
    ctx.lineTo(g.B_bot.x, g.B_bot.y);
    ctx.lineTo(g.L_bot.x, g.L_bot.y);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(16, 25, 40, 0.82)';
    ctx.beginPath();
    ctx.moveTo(g.B_top.x, g.B_top.y);
    ctx.lineTo(g.R_top.x, g.R_top.y);
    ctx.lineTo(g.R_bot.x, g.R_bot.y);
    ctx.lineTo(g.B_bot.x, g.B_bot.y);
    ctx.closePath();
    ctx.fill();

    // 后玻璃上的跑轮微弱倒影
    const wg = getWheelScreenGeom(g);
    ctx.save();
    ctx.globalAlpha = 0.15;
    window.PixelArt.drawNeonWheel(ctx, wg.cx - 42, wg.cy - 20, wg.r * 0.86, wheelAngle, 0, true);
    ctx.restore();

    ctx.strokeStyle = 'rgba(72, 104, 138, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(g.B_top.x, g.B_top.y); ctx.lineTo(g.B_bot.x, g.B_bot.y); ctx.stroke();

    // 3. 木屑垫料层
    const clean = st ? st.beddingClean : 95;
    const bedBaseCol = clean < 40 ? '#9e723e' : '#d89b52';
    const bedSideCol = clean < 40 ? '#78542b' : '#ad7434';
    const bedH = 13;

    ctx.fillStyle = bedBaseCol;
    ctx.beginPath();
    ctx.moveTo(g.L_bot.x, g.L_bot.y - bedH);
    ctx.lineTo(g.B_bot.x, g.B_bot.y - bedH);
    ctx.lineTo(g.R_bot.x, g.R_bot.y - bedH);
    ctx.lineTo(g.F_bot.x, g.F_bot.y - bedH);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = bedSideCol;
    ctx.beginPath();
    ctx.moveTo(g.L_bot.x, g.L_bot.y - bedH);
    ctx.lineTo(g.F_bot.x, g.F_bot.y - bedH);
    ctx.lineTo(g.F_bot.x, g.F_bot.y);
    ctx.lineTo(g.L_bot.x, g.L_bot.y);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#966128';
    ctx.beginPath();
    ctx.moveTo(g.F_bot.x, g.F_bot.y - bedH);
    ctx.lineTo(g.R_bot.x, g.R_bot.y - bedH);
    ctx.lineTo(g.R_bot.x, g.R_bot.y);
    ctx.lineTo(g.F_bot.x, g.F_bot.y);
    ctx.closePath();
    ctx.fill();

    for (const s of SHAVINGS) {
      const sp = floorToScreen(s.u, s.v, bedH);
      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.rotate(s.ang);
      ctx.fillStyle = s.col;
      ctx.fillRect(-s.w / 2, -s.h / 2, s.w, s.h);
      ctx.restore();
    }

    // 4. 后排与左侧设施
    drawGlassWaterBottle(st ? st.waterBottle / 100 : 0.9);
    drawCeramicSandBowl(floorToScreen(0.60, 0.30), st ? st.sandBathClean : 95);
    const nestPt = floorToScreen(0.14, 0.44);
    drawWovenStrawNest(nestPt.x, nestPt.y);

    if (st && st.poops) {
      st.poops.forEach((p, idx) => {
        const pp = floorToScreen(p.x, p.y);
        ctx.fillStyle = '#24160c';
        ctx.fillRect(Math.round(pp.x) - 1, Math.round(pp.y) - 1, 7, 5);
        ctx.fillStyle = '#4a301a';
        ctx.fillRect(Math.round(pp.x), Math.round(pp.y), 5, 3);
        if (st.beddingClean < 38 && idx % 2 === 0) {
          const rise = (t * 16 + idx * 7) % 16;
          ctx.fillStyle = 'rgba(148, 196, 82, 0.45)';
          ctx.fillRect(Math.round(pp.x), Math.round(pp.y - rise), 2, 2);
        }
      });
    }

    // 5. 更新仓鼠自主运动 & 跑轮物理角速度（惯性加速与滑行）
    if (st && st.adopted && st.alive && !st.escaped) {
      updateActorMovement(st, dt, t, speedNorm);
    } else {
      actor.inWheel = false;
    }

    const canRunWheel = st && st.adopted && st.alive && !st.escaped && !st.pancakeMode && !st.illness?.active;
    const fatSlow = snapshot?.weightState === 'fat' ? 0.68 : (st?.lifeStage === 'senior' ? 0.78 : 1.0);
    const desiredOmega = (canRunWheel && actor.inWheel && (t < actor.wheelRunUntil || speedNorm > 0.06))
      ? (4.2 + Math.max(0.35, speedNorm) * 6.4) * fatSlow
      : 0;

    const accel = desiredOmega > wheelOmega ? 7.0 : 2.8;
    wheelOmega += (desiredOmega - wheelOmega) * Math.min(1, accel * dt);
    if (wheelOmega < 0.08) wheelOmega = 0;
    wheelAngle -= wheelOmega * dt; // 逆时针旋转：底部踏板向右后运动，完美契合朝左前蹬踏的小爪子！
    const effWheelSpeed = Math.min(1, wheelOmega / 9.5);

    // 当滑行彻底停稳且不再想跑轮时，轻巧跳下跑轮回到木屑地面
    if (actor.inWheel && desiredOmega === 0 && wheelOmega < 0.35) {
      actor.inWheel = false;
      actor.u = 0.64;
      actor.v = 0.58;
      actor.targetU = 0.50;
      actor.targetV = 0.62;
      actor.nextWanderAt = t + 3.5;
    }

    // ========== 跑轮第 1 层（滚筒后圈、辐条轴承与 24 根横向踏板） ==========
    window.PixelArt.drawNeonWheelBack(ctx, wg.cx, wg.cy, wg.r, wheelAngle, effWheelSpeed, true);

    // ========== 若仓鼠正在跑轮上：画在滚筒内部第 2 层（脚踩内壁底弧踏板，被前圈自然环抱！） ==========
    if (st && st.adopted && st.alive && !st.escaped && actor.inWheel) {
      const runner = window.PixelArt.getWheelRunnerPlacement(wg.cx, wg.cy, wg.r, wheelAngle, effWheelSpeed, true);
      const wheelSpriteScale = Math.max(1.25, Math.min(1.68, wg.r / 41));
      window.PixelArt.drawPixelHamster(ctx, {
        x: runner.x,
        y: runner.y,
        scale: wheelSpriteScale,
        breed: st.breed,
        lifeStage: st.lifeStage,
        weightState: snapshot.weightState || 'normal',
        pose: wheelOmega > 0.35 ? 'run' : 'idle',
        facing: -1, // 朝左前跑动，面向生态缸中心，五官双耳与飞奔四爪清晰可见！
        t,
        stridePhase: runner.stridePhase,
        tilt: runner.tilt,
        inWheel: true,
        illnessType: null,
      });

      // 高速蹬轮时脚后飞溅微弱电火花粒子
      if (effWheelSpeed > 0.35 && Math.random() < 0.22) {
        particles.push({
          x: runner.x + wg.r * 0.25,
          y: runner.y - 3,
          vx: 16 + Math.random() * 26,
          vy: -10 - Math.random() * 20,
          life: 0.32,
          color: Math.random() > 0.5 ? '#38f5ff' : '#ffd541',
          size: 2.5,
        });
      }

      if (t < actor.speechUntil && actor.speech) {
        drawSpeechBubble(ctx, runner.x, runner.y - 44 * wheelSpriteScale, actor.speech);
      }
    }

    // ========== 跑轮第 3 层（滚筒前景金属/青色霓虹外圈与速度风线） ==========
    window.PixelArt.drawNeonWheelFront(ctx, wg.cx, wg.cy, wg.r, wheelAngle, effWheelSpeed, true);

    // 6. 若仓鼠不在跑轮上（在地面活动 / 啃瓜子 / 窝里睡觉 / 越狱 / 墓碑）
    if (st && st.adopted) {
      if (!st.alive) {
        const mPt = floorToScreen(0.46, 0.60);
        ctx.fillStyle = '#181e2c';
        ctx.fillRect(mPt.x - 20, mPt.y - 44, 40, 44);
        ctx.fillStyle = '#3c4861';
        ctx.fillRect(mPt.x - 18, mPt.y - 42, 36, 40);
        ctx.fillStyle = '#9fb0cc';
        ctx.font = 'bold 10px Consolas';
        ctx.textAlign = 'center';
        ctx.fillText('R.I.P', mPt.x, mPt.y - 24);
        ctx.fillText(st.name, mPt.x, mPt.y - 10);
      } else if (st.escaped) {
        if (st.trapDeployed) {
          const trapPt = floorToScreen(0.46, 0.60);
          ctx.fillStyle = 'rgba(20, 28, 44, 0.82)';
          ctx.strokeStyle = '#38f2ff';
          ctx.lineWidth = 1.8;
          ctx.fillRect(trapPt.x - 26, trapPt.y - 24, 52, 26);
          ctx.strokeRect(trapPt.x - 26, trapPt.y - 24, 52, 26);
          window.PixelArt.drawMiniSeedIcon(ctx, trapPt.x, trapPt.y - 8, 1.2);
          if (t > nextPeekAt) {
            peekUntil = t + 2.5;
            nextPeekAt = t + 5.5 + Math.random() * 4.5;
          }
          if (t < peekUntil) {
            window.PixelArt.drawPixelHamster(ctx, {
              x: g.L_bot.x + 36,
              y: g.L_bot.y - 6,
              scale: 1.7,
              breed: st.breed,
              lifeStage: st.lifeStage,
              pose: 'peek',
              t,
            });
          }
        }
      } else if (!actor.inWheel) {
        const hPt = floorToScreen(actor.u, actor.v);
        const pose = resolveGroundPose(st, t);

        const dx = mouseX - hPt.x;
        const dy = mouseY - (hPt.y - 24);
        const dist = Math.max(1, Math.hypot(dx, dy));
        const lookDX = (dist < 240 && st.mood > 35) ? (dx / dist) * actor.facing : 0;
        const lookDY = (dist < 240 && st.mood > 35) ? (dy / dist) : 0;

        const spriteScale = Math.max(1.80, Math.min(2.35, g.tw / 280));
        window.PixelArt.drawPixelHamster(ctx, {
          x: hPt.x,
          y: hPt.y,
          scale: spriteScale,
          breed: st.breed,
          lifeStage: st.lifeStage,
          weightState: snapshot.weightState || 'normal',
          pose,
          facing: actor.facing,
          t,
          lookDX,
          lookDY,
          illnessType: st.illness?.active ? st.illness.type : null,
        });

        if (t < actor.speechUntil && actor.speech) {
          drawSpeechBubble(ctx, hPt.x, hPt.y - 48 * spriteScale, actor.speech);
        }
      }
    }

    // 左前角陶土食盆
    drawStonewareFoodBowl(
      floorToScreen(0.24, 0.85),
      st ? st.foodBowl : 85,
      st ? st.foodQuality : 'main',
      st ? st.buriedBowl : false
    );

    // 7. 前景玻璃、顶盖铁丝网与铆钉包角
    drawForegroundGlassAndFrame(g, st, t, neonGlow);
    drawOverlays(g, t);

    requestAnimationFrame(render);
  }

  function drawForegroundGlassAndFrame(g, st, t, neonGlow) {
    ctx.save();
    ctx.fillStyle = 'rgba(165, 238, 255, 0.065)';
    ctx.beginPath();
    ctx.moveTo(g.L_top.x + 28, g.L_top.y + 8);
    ctx.lineTo(g.L_top.x + 62, g.L_top.y + 19);
    ctx.lineTo(g.L_bot.x + 26, g.L_bot.y - 10);
    ctx.lineTo(g.L_bot.x + 6, g.L_bot.y - 18);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(165, 238, 255, 0.045)';
    ctx.beginPath();
    ctx.moveTo(g.F_top.x + 90, g.F_top.y - 24);
    ctx.lineTo(g.F_top.x + 135, g.F_top.y - 36);
    ctx.lineTo(g.F_bot.x + 70, g.F_bot.y - 18);
    ctx.lineTo(g.F_bot.x + 32, g.F_bot.y - 8);
    ctx.closePath();
    ctx.fill();

    const pillars = [
      [g.L_top, g.L_bot],
      [g.F_top, g.F_bot],
      [g.R_top, g.R_bot],
    ];
    for (const [topP, botP] of pillars) {
      ctx.strokeStyle = 'rgba(20, 32, 48, 0.75)';
      ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(topP.x, topP.y); ctx.lineTo(botP.x, botP.y); ctx.stroke();

      ctx.strokeStyle = 'rgba(124, 226, 252, 0.48)';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(topP.x - 1, topP.y); ctx.lineTo(botP.x - 1, botP.y); ctx.stroke();
    }

    ctx.fillStyle = 'rgba(16, 21, 33, 0.55)';
    ctx.beginPath();
    ctx.moveTo(g.L_top.x, g.L_top.y);
    ctx.lineTo(g.B_top.x, g.B_top.y);
    ctx.lineTo(g.R_top.x, g.R_top.y);
    ctx.lineTo(g.F_top.x, g.F_top.y);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(130, 146, 172, 0.36)';
    ctx.lineWidth = 1.1;
    const gridU = 16, gridV = 10;
    for (let i = 1; i < gridU; i++) {
      const f = i / gridU;
      const aX = g.L_top.x + (g.B_top.x - g.L_top.x) * f;
      const aY = g.L_top.y + (g.B_top.y - g.L_top.y) * f;
      const bX = g.F_top.x + (g.R_top.x - g.F_top.x) * f;
      const bY = g.F_top.y + (g.R_top.y - g.F_top.y) * f;
      ctx.beginPath(); ctx.moveTo(aX, aY); ctx.lineTo(bX, bY); ctx.stroke();
    }
    for (let j = 1; j < gridV; j++) {
      const f = j / gridV;
      const aX = g.L_top.x + (g.F_top.x - g.L_top.x) * f;
      const aY = g.L_top.y + (g.F_top.y - g.L_top.y) * f;
      const bX = g.B_top.x + (g.R_top.x - g.B_top.x) * f;
      const bY = g.B_top.y + (g.R_top.y - g.B_top.y) * f;
      ctx.beginPath(); ctx.moveTo(aX, aY); ctx.lineTo(bX, bY); ctx.stroke();
    }

    if (st && (st.escaped || st.lidDurability < 68)) {
      const hx = (g.L_top.x + g.R_top.x) * 0.52;
      const hy = (g.B_top.y + g.F_top.y) * 0.52;
      ctx.fillStyle = '#080b12';
      ctx.beginPath();
      ctx.ellipse(hx, hy, st.escaped ? 26 : 13, st.escaped ? 11 : 5.5, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ff4292';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      if (!st.escaped && st.stress > 80 && Math.random() < 0.18) {
        particles.push({ x: hx, y: hy, vx: (Math.random() - 0.5) * 50, vy: -30, life: 0.35, color: '#ffd541', size: 2.5 });
      }
    }

    drawNeonRail(g.L_top, g.B_top, '#2df2ff', '#487699', neonGlow * 0.45);
    drawNeonRail(g.B_top, g.R_top, '#487699', '#ff3b9a', neonGlow * 0.45);
    drawNeonRail(g.L_top, g.F_top, '#38f5ff', '#38f5ff', neonGlow);
    const midTop = { x: (g.F_top.x + g.R_top.x) * 0.5, y: (g.F_top.y + g.R_top.y) * 0.5 };
    drawNeonRail(g.F_top, midTop, '#ff3b9a', '#38f5ff', neonGlow);
    drawNeonRail(midTop, g.R_top, '#38f5ff', '#ff3b9a', neonGlow);

    drawNeonRail(g.L_bot, g.F_bot, '#38f5ff', '#38f5ff', neonGlow);
    const midBot = { x: (g.F_bot.x + g.R_bot.x) * 0.5, y: (g.F_bot.y + g.R_bot.y) * 0.5 };
    drawNeonRail(g.F_bot, midBot, '#ff3b9a', '#c84b8f', neonGlow * 0.85);
    drawNeonRail(midBot, g.R_bot, '#c84b8f', '#ff3b9a', neonGlow * 0.85);

    drawRivetedBracket(g.B_top.x, g.B_top.y, 20, 14);
    drawRivetedBracket(g.L_top.x, g.L_top.y, 22, 18);
    drawRivetedBracket(g.R_top.x, g.R_top.y, 22, 18);
    drawRivetedBracket(g.F_top.x, g.F_top.y, 26, 20);
    drawRivetedBracket(g.L_bot.x, g.L_bot.y, 22, 18);
    drawRivetedBracket(g.R_bot.x, g.R_bot.y, 22, 18);
    drawRivetedBracket(g.F_bot.x, g.F_bot.y, 26, 20);

    ctx.restore();
  }

  function drawOverlays(g, t) {
    const dt = 0.016;
    if (snapshot?.celebration) {
      const cols = ['#38f5ff', '#ff3b9a', '#ffd541'];
      for (let i = 1; i <= 8; i++) {
        const f = i / 9;
        const bx = g.F_top.x + (g.R_top.x - g.F_top.x) * f;
        const by = g.F_top.y + (g.R_top.y - g.F_top.y) * f + Math.sin(f * Math.PI) * 9 + 5;
        const c = cols[(i + Math.floor(t * 2)) % cols.length];
        ctx.save();
        ctx.fillStyle = c;
        ctx.shadowColor = c;
        ctx.shadowBlur = 8;
        ctx.fillRect(Math.round(bx) - 2, Math.round(by) - 2, 4, 4);
        ctx.restore();
      }
    }

    if (t < scanUntil) {
      const prog = 1 - (scanUntil - t) / 1.4;
      const sx = g.L_top.x + (g.R_top.x - g.L_top.x) * prog;
      ctx.fillStyle = 'rgba(56, 245, 255, 0.16)';
      ctx.fillRect(sx - 8, g.B_top.y, 16, g.F_bot.y - g.B_top.y);
      ctx.fillStyle = '#38f5ff';
      ctx.fillRect(sx - 1, g.B_top.y, 2, g.F_bot.y - g.B_top.y);
    }

    particles = particles.filter((p) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 85 * dt;
      p.life -= dt;
      if (p.life <= 0) return false;
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      return true;
    });

    if (t < bandAidUntil) {
      ctx.save();
      ctx.translate(g.w - 58, 40);
      ctx.rotate(-0.2);
      ctx.fillStyle = '#18141a';
      ctx.fillRect(-24, -10, 48, 20);
      ctx.fillStyle = '#e5be9e';
      ctx.fillRect(-22, -8, 44, 16);
      ctx.fillStyle = '#f8efe6';
      ctx.fillRect(-8, -7, 16, 14);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-2, -2, 5, 5);
      ctx.restore();
    }
  }

  function updateActorMovement(st, dt, t, speedNorm) {
    const canRun = !st.pancakeMode && !st.illness?.active && ((Date.now() / 1000) >= (st.coldWarUntil || 0));
    if (!canRun) {
      actor.inWheel = false;
      actor.wheelRunUntil = 0;
      return;
    }

    // 敲键盘时自动续期跑轮时间，并打断发呆啃瓜子动作立即奔向跑轮
    if (speedNorm > 0.08) {
      actor.wheelRunUntil = Math.max(actor.wheelRunUntil, t + 4.2);
      if (actor.tempAnim === 'eat_seed') actor.tempUntil = 0;
    }

    if (actor.inWheel) {
      return; // 在滚轮上奔跑时，位置由 getWheelRunnerPlacement 精确托管
    }

    const wantsWheel = t < actor.wheelRunUntil;
    const deepSleep = !wantsWheel && st.isSleeping && (t > actor.awakeGraceUntil) && speedNorm < 0.06;

    if (wantsWheel) {
      actor.targetU = WHEEL_ENTRY_U;
      actor.targetV = WHEEL_ENTRY_V;
    } else if (deepSleep) {
      actor.targetU = 0.14;
      actor.targetV = 0.44;
    } else if ((Date.now() / 1000) < (st.mochiFaceUntil || 0)) {
      actor.targetU = 0.48;
      actor.targetV = 0.88;
    } else if (t > actor.nextWanderAt) {
      const roll = Math.random();
      if (roll < 0.40) {
        // 真实仓鼠本能：隔一会儿就自己兴冲冲爬上跑轮狂奔一阵！
        actor.wheelRunUntil = t + 7.5 + Math.random() * 4.5;
        actor.targetU = WHEEL_ENTRY_U;
        actor.targetV = WHEEL_ENTRY_V;
      } else if (roll < 0.78) {
        actor.targetU = 0.42 + Math.random() * 0.14;
        actor.targetV = 0.56 + Math.random() * 0.14;
      } else {
        actor.targetU = 0.28 + Math.random() * 0.36;
        actor.targetV = 0.36 + Math.random() * 0.40;
      }
      actor.nextWanderAt = t + 5.0 + Math.random() * 5.0;
    }

    const du = actor.targetU - actor.u;
    const dv = actor.targetV - actor.v;
    const dist = Math.hypot(du, dv);
    if (dist > 0.01) {
      // 奔向跑轮时小短腿快步小跑过去（约 0.5 秒内即可跳进跑轮，零拖沓！）
      const baseSpd = st.lifeStage === 'senior' ? 0.11 : 0.19;
      const spd = (wantsWheel ? baseSpd * 3.4 : baseSpd) * dt;
      actor.u += (du / dist) * Math.min(dist, spd);
      actor.v += (dv / dist) * Math.min(dist, spd);
      if (Math.abs(du) > 0.005) actor.facing = du >= 0 ? 1 : -1;
      if (wantsWheel && Math.hypot(actor.targetU - actor.u, actor.targetV - actor.v) <= 0.02) {
        actor.inWheel = true;
        actor.facing = -1;
      }
    } else {
      if (wantsWheel) {
        // 抵达跑轮入口，正式跳进 3D 滚筒内壁跑道！
        actor.inWheel = true;
        actor.facing = -1;
      } else {
        actor.facing = 1;
      }
    }
  }

  function resolveGroundPose(st, t) {
    if (t < actor.tempUntil && actor.tempAnim) {
      if (actor.tempAnim === 'startled') return 'bite';
      return actor.tempAnim;
    }
    if (st.pancakeMode) return 'pancake';
    if ((Date.now() / 1000) < (st.coldWarUntil || 0)) return 'cold_war';
    if (st.illness?.active) return 'sick';
    const deepSleep = st.isSleeping && (t > actor.awakeGraceUntil);
    if (deepSleep && Math.hypot(actor.u - 0.14, actor.v - 0.44) < 0.06) return 'sleep';
    if ((Date.now() / 1000) < (st.mochiFaceUntil || 0) && actor.v > 0.80) return 'mochi_face';
    const movingDist = Math.hypot(actor.targetU - actor.u, actor.targetV - actor.v);
    if (movingDist > 0.015) {
      return (t < actor.wheelRunUntil) ? 'run' : 'walk';
    }
    return (Math.sin(t * 0.28) > -0.15) ? 'eat_seed' : 'idle';
  }

  function drawSpeechBubble(ctx, x, y, text) {
    ctx.save();
    ctx.font = '12px "Microsoft YaHei UI"';
    const clean = String(text || '').slice(0, 20);
    const padX = 8;
    const tw = Math.min(230, ctx.measureText(clean).width + padX * 2);
    const bx = Math.round(Math.max(10, Math.min(canvas.getBoundingClientRect().width - tw - 10, x - tw / 2)));
    const by = Math.round(Math.max(10, y - 22));
    ctx.fillStyle = 'rgba(16, 20, 31, 0.94)';
    ctx.strokeStyle = '#33425e';
    ctx.lineWidth = 1;
    ctx.fillRect(bx, by, tw, 22);
    ctx.strokeRect(bx, by, tw, 22);
    ctx.fillStyle = '#38f5ff';
    ctx.fillRect(bx, by, 2, 22);
    ctx.fillStyle = '#dce5f2';
    ctx.textAlign = 'left';
    ctx.fillText(clean, bx + padX, by + 15);
    ctx.restore();
  }

  requestAnimationFrame(render);

  window.TerrariumCanvas = {
    setSnapshot,
    setTool,
    triggerAnim,
    triggerSpeech,
    triggerScanBeam,
    spawnParticles,
    wakeBriefly,
    requestWheelSprint,
    onInteract(cb) { onInteractCallback = cb; },
  };
})();
