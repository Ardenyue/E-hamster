// 32-bit 精细像素插画级精灵、前后分层 3D 双圈霓虹跑轮与迷你像素图标渲染器
// 支持：1:1 离屏无损像素缓冲、前后分层跑轮内部遮挡、步频与滚轮转角严格锁定的四肢飞奔动画
(function () {
  const PALETTES = {
    three_stripe: {
      out: '#241d24',
      stripe: '#4a3f37',
      furDark: '#6e6054',
      furMid: '#8f8072',
      furLight: '#ab9c8c',
      furWarm: '#c2b29f',
      belly: '#f5f1ec',
      bellyShade: '#e0d9d0',
      bellyDeep: '#c4bbb0',
      earOut: '#544642',
      earIn: '#e2a3ab',
      earDeep: '#b87680',
      nose: '#e58996',
      paw: '#f0b2ba',
      pawLine: '#bd7c86',
    },
    silver_fox: {
      out: '#232430',
      stripe: '#8a95a8',
      furDark: '#aeb8c9',
      furMid: '#cfd7e3',
      furLight: '#e4eaf2',
      furWarm: '#f1f5f9',
      belly: '#ffffff',
      bellyShade: '#e8edf5',
      bellyDeep: '#cfd8e6',
      earOut: '#7d8699',
      earIn: '#ecb2be',
      earDeep: '#c78594',
      nose: '#ec8fa0',
      paw: '#f4bbc6',
      pawLine: '#c98996',
    },
    golden_bear: {
      out: '#261b18',
      stripe: '#874e1e',
      furDark: '#ad6a30',
      furMid: '#cf8b4a',
      furLight: '#e6a868',
      furWarm: '#f2bf85',
      belly: '#fcf2e3',
      bellyShade: '#ead8be',
      bellyDeep: '#cfb898',
      earOut: '#6e4736',
      earIn: '#e6a49c',
      earDeep: '#ba766e',
      nose: '#e6838c',
      paw: '#f0b0b4',
      pawLine: '#c27e82',
    },
  };

  function mixHex(a, b, t) {
    const na = parseInt(a.slice(1), 16);
    const nb = parseInt(b.slice(1), 16);
    const r = Math.round(((na >> 16) & 255) * (1 - t) + ((nb >> 16) & 255) * t);
    const g = Math.round(((na >> 8) & 255) * (1 - t) + ((nb >> 8) & 255) * t);
    const bl = Math.round((na & 255) * (1 - t) + (nb & 255) * t);
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1);
  }

  function resolvePalette(breed, lifeStage, isSick) {
    const base = PALETTES[breed] || PALETTES.three_stripe;
    const p = { ...base };
    if (lifeStage === 'senior') {
      p.furMid = mixHex(p.furMid, '#dce3ed', 0.35);
      p.furLight = mixHex(p.furLight, '#eef2f7', 0.42);
      p.stripe = mixHex(p.stripe, '#94a0b2', 0.38);
    }
    if (isSick) {
      p.furMid = mixHex(p.furMid, '#555e6b', 0.3);
      p.furLight = mixHex(p.furLight, '#687280', 0.28);
      p.belly = mixHex(p.belly, '#b8c0cc', 0.22);
    }
    return p;
  }

  const scratchCanvas = document.createElement('canvas');
  scratchCanvas.width = 80;
  scratchCanvas.height = 80;
  const scratchCtx = scratchCanvas.getContext('2d');

  class PixelGrid {
    constructor(w, h) {
      this.w = w;
      this.h = h;
      this.buf = new Array(w * h).fill(null);
    }
    set(x, y, col) {
      const ix = Math.round(x), iy = Math.round(y);
      if (ix >= 0 && ix < this.w && iy >= 0 && iy < this.h) {
        this.buf[iy * this.w + ix] = col;
      }
    }
    get(x, y) {
      const ix = Math.round(x), iy = Math.round(y);
      if (ix >= 0 && ix < this.w && iy >= 0 && iy < this.h) {
        return this.buf[iy * this.w + ix];
      }
      return null;
    }
    rect(x, y, w, h, col) {
      const x0 = Math.round(x), y0 = Math.round(y);
      for (let dy = 0; dy < h; dy++) {
        for (let dx = 0; dx < w; dx++) this.set(x0 + dx, y0 + dy, col);
      }
    }
    line(x0, y0, x1, y1, col) {
      let ix0 = Math.round(x0), iy0 = Math.round(y0);
      const ix1 = Math.round(x1), iy1 = Math.round(y1);
      const dx = Math.abs(ix1 - ix0), sx = ix0 < ix1 ? 1 : -1;
      const dy = -Math.abs(iy1 - iy0), sy = iy0 < iy1 ? 1 : -1;
      let err = dx + dy;
      while (true) {
        this.set(ix0, iy0, col);
        if (ix0 === ix1 && iy0 === iy1) break;
        const e2 = 2 * err;
        if (e2 >= dy) { err += dy; ix0 += sx; }
        if (e2 <= dx) { err += dx; iy0 += sy; }
      }
    }
    applyOutline(outCol) {
      const copy = this.buf.slice();
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (let y = 1; y < this.h - 1; y++) {
        for (let x = 1; x < this.w - 1; x++) {
          if (copy[y * this.w + x]) continue;
          for (const [dx, dy] of dirs) {
            if (copy[(y + dy) * this.w + (x + dx)]) {
              this.buf[y * this.w + x] = outCol;
              break;
            }
          }
        }
      }
    }
    flush(ctx, ox, oy, pSize = 1, flipX = false, rotation = 0) {
      if (scratchCanvas.width < this.w || scratchCanvas.height < this.h) {
        scratchCanvas.width = Math.max(scratchCanvas.width, this.w);
        scratchCanvas.height = Math.max(scratchCanvas.height, this.h);
      }
      scratchCtx.clearRect(0, 0, this.w, this.h);
      for (let y = 0; y < this.h; y++) {
        for (let x = 0; x < this.w; x++) {
          const c = this.buf[y * this.w + x];
          if (!c) continue;
          scratchCtx.fillStyle = c;
          const sx = flipX ? (this.w - 1 - x) : x;
          scratchCtx.fillRect(sx, y, 1, 1);
        }
      }
      const dw = Math.round(this.w * pSize);
      const dh = Math.round(this.h * pSize);
      const prevSmooth = ctx.imageSmoothingEnabled;
      ctx.imageSmoothingEnabled = false;
      if (Math.abs(rotation) > 0.005) {
        ctx.save();
        const cx = ox + dw * 0.5;
        const cy = oy + dh * 0.65;
        ctx.translate(cx, cy);
        ctx.rotate(rotation);
        ctx.drawImage(scratchCanvas, 0, 0, this.w, this.h, Math.round(-dw * 0.5), Math.round(-dh * 0.65), dw, dh);
        ctx.restore();
      } else {
        ctx.drawImage(scratchCanvas, 0, 0, this.w, this.h, Math.round(ox), Math.round(oy), dw, dh);
      }
      ctx.imageSmoothingEnabled = prevSmooth;
    }
  }

  function fillPixelOval(g, cx, cy, rx, ry, col, outlineCol = null) {
    const x0 = Math.floor(cx - rx - 1), x1 = Math.ceil(cx + rx + 1);
    const y0 = Math.floor(cy - ry - 1), y1 = Math.ceil(cy + ry + 1);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const nx = (x - cx) / rx;
        const ny = (y - cy) / ry;
        const d = nx * nx + ny * ny;
        if (d <= 1.0) {
          g.set(x, y, col);
        } else if (outlineCol && d <= 1.0 + Math.max(0.22, 1.45 / Math.min(rx, ry))) {
          if (!g.get(x, y)) g.set(x, y, outlineCol);
        }
      }
    }
  }

  function stampSunflowerSeed(g, cx, cy) {
    const temp = new PixelGrid(g.w, g.h);
    const rx = 3.6, ry = 5.8;
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      const ny = (y - cy) / ry;
      const widthCurve = Math.sin(Math.acos(Math.max(-1, Math.min(1, ny)))) * (0.68 + 0.38 * (ny + 1) * 0.5);
      const halfW = rx * widthCurve;
      for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
        const dx = x - cx;
        if (Math.abs(dx) <= halfW) {
          const normX = halfW > 0.4 ? dx / halfW : 0;
          let col = '#2c272b';
          if (Math.abs(normX) < 0.22) col = '#2a2529';
          else if (Math.abs(normX) < 0.58) col = '#e6dfd3';
          else if (Math.abs(normX) < 0.82) col = '#4a4347';
          temp.set(x, y, col);
        }
      }
    }
    temp.applyOutline('#1b161c');
    for (let i = 0; i < temp.buf.length; i++) {
      if (temp.buf[i]) g.buf[i] = temp.buf[i];
    }
  }

  // ==================== 姿势 1：3/4 梨形坐立团子 ====================
  function buildSittingGrid(pal, opts) {
    const {
      holdingSeed = false,
      chewing = 0,
      fatMul = 1.0,
      blink = false,
      lookX = 0,
      lookY = 0,
      illnessType = null,
      angry = false,
    } = opts;

    const W = 58, H = 56;
    const g = new PixelGrid(W, H);
    const cx = 29;

    fillPixelOval(g, cx - 10.5, 13.0, 4.2, 4.8, pal.earOut);
    fillPixelOval(g, cx - 10.0, 13.5, 2.6, 3.1, pal.earIn);
    g.set(cx - 10, 14, pal.earDeep);

    fillPixelOval(g, cx + 9.5, 12.2, 4.0, 4.6, pal.earOut);
    fillPixelOval(g, cx + 9.1, 12.8, 2.4, 3.0, pal.earIn);
    g.set(cx + 9, 13.5, pal.earDeep);

    const hipRx = 16.5 * fatMul;
    fillPixelOval(g, cx - 0.5, 35.5, hipRx, 12.8, pal.furMid);
    fillPixelOval(g, cx - hipRx * 0.38, 35.5, hipRx * 0.62, 11.8, pal.furDark);
    fillPixelOval(g, cx - hipRx * 0.20, 35.0, hipRx * 0.58, 11.0, pal.furMid);
    fillPixelOval(g, cx + 1.8, 35.8, hipRx * 0.78, 11.5, pal.furWarm);
    fillPixelOval(g, cx + 2.5, 36.8, hipRx * 0.70, 10.5, pal.bellyShade);
    fillPixelOval(g, cx + 3.0, 36.2, hipRx * 0.63, 9.6, pal.belly);

    const cheekPuff = (holdingSeed || illnessType === 'cheek_pouch') ? 1.10 : 1.0;
    fillPixelOval(g, cx, 22.0, 13.0, 10.4, pal.furMid);
    fillPixelOval(g, cx + 0.5, 22.5, 11.8, 9.6, pal.furLight);
    fillPixelOval(g, cx - 0.5, 16.5, 10.2, 5.2, pal.furMid);
    fillPixelOval(g, cx - 6.5, 20.5, 5.2, 5.5, pal.furDark);
    fillPixelOval(g, cx + 0.3, 15.2, 2.5, 4.6, pal.stripe);

    fillPixelOval(g, cx - 5.8, 26.2, 5.8 * cheekPuff, 4.2 * cheekPuff, pal.bellyShade);
    fillPixelOval(g, cx - 5.2, 25.8, 5.2 * cheekPuff, 3.7 * cheekPuff, pal.belly);
    fillPixelOval(g, cx + 7.2, 26.0, 5.6 * cheekPuff, 4.1 * cheekPuff, illnessType === 'cheek_pouch' ? '#f5b5be' : pal.belly);
    fillPixelOval(g, cx + 1.4, 25.8, 6.8, 4.2, pal.belly);

    g.applyOutline(pal.out);

    for (let dx = -10; dx <= -4; dx++) g.set(cx + dx, 28 + (dx < -7 ? 0 : 1), pal.bellyDeep);
    for (let dx = 5; dx <= 11; dx++) g.set(cx + dx, 28 + (dx > 8 ? 0 : 1), pal.bellyDeep);
    for (let dx = -7; dx <= 9; dx++) g.set(cx + dx, 47, pal.bellyShade);
    fillPixelOval(g, cx - hipRx - 0.3, 42, 2.0, 1.6, pal.furLight, pal.out);

    if (illnessType === 'skin_disease') {
      g.rect(cx - 10, 33, 4, 3, '#d99b90');
      g.set(cx - 9, 34, '#b8746a');
    } else if (illnessType === 'wet_tail') {
      fillPixelOval(g, cx - hipRx * 0.72, 44, 3.6, 2.6, '#57534e');
    }

    const exL = Math.round(cx - 4.2 + lookX);
    const exR = Math.round(cx + 6.5 + lookX);
    const ey = Math.round(20.5 + lookY);
    if (blink) {
      g.line(exL - 2, ey + 1, exL + 2, ey + 1, pal.out);
      g.line(exR - 2, ey + 1, exR + 2, ey + 1, pal.out);
    } else if (angry) {
      g.rect(exL - 2, ey, 4, 3, '#2b121c');
      g.rect(exR - 2, ey, 4, 3, '#2b121c');
      g.line(exL - 2, ey - 1, exL + 2, ey + 1, pal.out);
      g.line(exR + 2, ey - 1, exR - 2, ey + 1, pal.out);
      g.set(exL, ey + 1, '#ff427f');
      g.set(exR, ey + 1, '#ff427f');
      g.rect(cx + 1, 26, 4, 3, '#7f1d1d');
      g.set(cx + 2, 26, '#ffffff');
      g.set(cx + 4, 26, '#ffffff');
    } else {
      fillPixelOval(g, exL, ey, 2.5, 2.9, '#121017');
      g.rect(exL - 1, ey - 2, 2, 2, '#ffffff');
      g.set(exL + 1, ey + 1, '#6d6578');

      fillPixelOval(g, exR, ey, 2.3, 2.8, '#121017');
      g.rect(exR - 1, ey - 2, 2, 2, '#ffffff');
      g.set(exR + 1, ey + 1, '#6d6578');
    }

    g.rect(cx + 1, 23, 3, 2, pal.nose);
    g.set(cx + 2, 24, pal.pawLine);

    fillPixelOval(g, cx - 5.5, 48.2, 3.2, 1.9, pal.paw, pal.out);
    g.set(cx - 5.5, 48.5, pal.pawLine);
    fillPixelOval(g, cx + 8.0, 48.0, 3.0, 1.8, pal.paw, pal.out);
    g.set(cx + 8.0, 48.4, pal.pawLine);

    const seedY = 33 + Math.round(chewing);
    if (holdingSeed) {
      stampSunflowerSeed(g, cx + 2, seedY);
      fillPixelOval(g, cx - 2.6, seedY - 0.5, 2.5, 2.0, pal.paw, pal.out);
      fillPixelOval(g, cx + 6.6, seedY - 0.5, 2.4, 2.0, pal.paw, pal.out);
    } else {
      fillPixelOval(g, cx - 1.5, 32.5, 2.4, 1.9, pal.paw, pal.pawLine);
      fillPixelOval(g, cx + 5.2, 32.5, 2.4, 1.9, pal.paw, pal.pawLine);
    }

    return g;
  }

  // ==================== 姿势 2：真实四肢交替飞奔运动学（脊柱弓缩伸展 + 肌肉大腿收放 + 耳朵抖动 + 椭圆步态轨迹） ====================
  function buildRunningGrid(pal, stridePhase, fatMul = 1.0, isGallop = true) {
    const W = 62, H = 46;
    const g = new PixelGrid(W, H);

    // stretch: +1 飞扑伸展, -1 收腹弓背聚拢
    const amp = isGallop ? 1.0 : 0.55;
    const stretch = Math.cos(stridePhase) * amp;
    const bounce = Math.sin(stridePhase * 2.0) * 0.9 * amp;
    const archY = (stretch < 0 ? stretch * 2.2 : stretch * 0.6); // 聚拢时脊背向上弓起

    // 四肢各自椭圆摆动相位（真实仓鼠旋转飞奔步态：远前 -> 近前 -> 近后 -> 远后）
    function limbPos(baseX, baseY, rx, ry, ph) {
      const c = Math.cos(ph);
      const s = Math.sin(ph);
      // sin > 0 为悬空抬腿前摆（向上抬高），sin <= 0 为着地用力后蹬（贴住跑轮弧面）
      const lift = s > 0 ? -s * ry : -s * ry * 0.25;
      return { x: baseX - c * rx, y: baseY + lift };
    }

    const strideX = isGallop ? 6.2 : 3.5;
    const strideY = isGallop ? 3.2 : 1.8;

    const farFront = limbPos(17.0, 33.8, strideX * 0.88, strideY, stridePhase + 0.65);
    const nearFront = limbPos(20.0, 34.6, strideX, strideY, stridePhase);
    const farHind = limbPos(38.0, 33.8, strideX * 0.95, strideY, stridePhase + Math.PI + 0.65);
    const nearHind = limbPos(41.5, 34.6, strideX * 1.05, strideY, stridePhase + Math.PI);

    const headX = 18.2 - stretch * 1.5;
    const headY = 18.8 + bounce * 0.5 + (stretch > 0 ? -0.6 : 0.6);
    const earFlop = Math.sin(stridePhase - 0.8) * 1.1 * amp;

    // 1. 远侧两条腿（带深色轮廓与暗粉脚掌，跑动时四条小短腿交替剪刀步清晰可见！）
    fillPixelOval(g, farFront.x + 1.0, farFront.y - 1.8, 2.4, 2.2, pal.bellyShade);
    fillPixelOval(g, farFront.x, farFront.y, 2.8, 1.9, pal.pawLine);

    fillPixelOval(g, farHind.x - 0.8, farHind.y - 2.0, 3.0, 2.4, pal.bellyShade);
    fillPixelOval(g, farHind.x, farHind.y, 3.0, 1.9, pal.pawLine);

    // 2. 远端小圆耳
    fillPixelOval(g, headX - 1.8 + earFlop * 0.5, headY - 7.4, 3.0, 3.4, pal.earOut);
    fillPixelOval(g, headX - 1.8 + earFlop * 0.5, headY - 6.9, 1.7, 2.0, pal.earIn);

    // 3. 动态伸缩弓背身体毛团
    const bodyCx = 32.5;
    const bodyCy = 23.5 + archY * 0.6;
    const bodyRx = (15.0 + stretch * 1.8) * fatMul;
    const bodyRy = (9.4 - stretch * 0.85) * fatMul;

    fillPixelOval(g, bodyCx, bodyCy, bodyRx, bodyRy, pal.furWarm);
    fillPixelOval(g, bodyCx + 0.8, bodyCy - 2.6 + archY * 0.4, bodyRx * 0.91, bodyRy * 0.72, pal.furMid);

    // 随脊柱一起弯曲起伏的三线背纹与侧弓纹
    const xStart = Math.round(bodyCx - bodyRx * 0.72);
    const xEnd = Math.round(bodyCx + bodyRx * 0.82);
    for (let x = xStart; x <= xEnd; x++) {
      const norm = (x - xStart) / Math.max(1, xEnd - xStart);
      const spineCurve = Math.sin(norm * Math.PI) * (archY * 0.9 - 1.5);
      const sideWave = Math.sin(norm * Math.PI * 1.6) * 1.6;
      g.rect(x, 16 + spineCurve, 2, 2, pal.stripe);
      g.rect(x, 20.5 + spineCurve + sideWave, 2, 2, pal.furDark);
    }

    // 蓬松白肚皮 + 随奔跑前后摆动的毛茸茸小大腿根（Haunch & Shoulder）
    fillPixelOval(g, bodyCx - 1.0, bodyCy + 4.4 - archY * 0.3, bodyRx * 0.88, 5.0, pal.belly);
    fillPixelOval(g, headX + 1.5, headY + 5.5, 8.2, 6.4, pal.belly);
    // 近侧后腿毛绒大腿包（让腿真正在跑动发力，而不是悬空小粉点！）
    fillPixelOval(g, (bodyCx + 6 + nearHind.x) * 0.5, (bodyCy + 3 + nearHind.y) * 0.5 - 1.2, 4.6, 3.6, pal.furWarm);
    fillPixelOval(g, (bodyCx + 5 + nearHind.x) * 0.5 - 0.5, (bodyCy + 4 + nearHind.y) * 0.5 - 0.8, 3.8, 2.8, pal.belly);
    // 近侧前臂毛绒肩包
    fillPixelOval(g, (headX + 2 + nearFront.x) * 0.5, (headY + 6 + nearFront.y) * 0.5 - 0.8, 3.2, 2.6, pal.belly);

    // 4. 3/4 朝左圆脑袋与鼓腮帮
    fillPixelOval(g, headX, headY, 8.8, 7.5, pal.furLight);
    fillPixelOval(g, headX + 1.0, headY - 3.8, 7.2, 4.2, pal.furMid);
    fillPixelOval(g, headX - 3.0, headY + 2.8, 6.6, 4.8, pal.belly);

    // 近端主圆耳（随跑动轻微向后扇动）
    fillPixelOval(g, headX + 5.8 + earFlop, headY - 7.0 + Math.abs(earFlop) * 0.3, 3.6, 4.0, pal.earOut);
    fillPixelOval(g, headX + 5.3 + earFlop, headY - 6.5 + Math.abs(earFlop) * 0.3, 2.2, 2.5, pal.earIn);

    // 抖动的小短绒球尾巴
    fillPixelOval(g, bodyCx + bodyRx + 0.8, bodyCy - 0.5 - stretch * 0.8, 2.3, 1.7, pal.bellyShade);

    // 统一外轮廓描边
    g.applyOutline(pal.out);

    // 5. 近侧前后两只粉嫩小脚爪（带清晰脚趾与外描边，大幅度前后跨步蹬轮！）
    fillPixelOval(g, nearFront.x, nearFront.y, 2.9, 1.9, pal.paw, pal.out);
    g.set(nearFront.x - 2, nearFront.y, pal.pawLine);

    fillPixelOval(g, nearHind.x, nearHind.y, 3.2, 2.0, pal.paw, pal.out);
    g.set(nearHind.x - 2, nearHind.y, pal.pawLine);

    // 6. 灵动双黑豆眼 + 高光 + 粉鼻 + 卖力奔跑微张哈气的小粉嘴
    const hx = Math.round(headX);
    const hy = Math.round(headY);
    fillPixelOval(g, hx - 6.5, hy - 0.8, 1.3, 1.8, '#121017');
    g.set(hx - 7, hy - 1.5, '#ffffff');

    fillPixelOval(g, hx - 1.5, hy - 0.5, 2.2, 2.5, '#121017');
    g.rect(hx - 2, hy - 2, 2, 2, '#ffffff');

    g.rect(hx - 7, hy + 1, 2, 2, pal.nose);
    if (isGallop && Math.sin(stridePhase) > -0.3) {
      g.rect(hx - 5, hy + 4, 3, 2, '#d95b72');
      g.set(hx - 4, hy + 5, '#f49cae');
    } else {
      g.line(hx - 5, hy + 4, hx - 3, hy + 4, pal.pawLine);
    }
    g.line(hx - 1, hy + 5, hx + 2, hy + 6, pal.bellyDeep);

    return g;
  }

  function buildSpecialGrid(pal, pose, t, fatMul = 1.0) {
    const W = 54, H = 48;
    const g = new PixelGrid(W, H);
    const cx = 27;

    if (pose === 'sleep') {
      fillPixelOval(g, cx, 28, 13.8 * fatMul, 9.4, pal.furMid);
      fillPixelOval(g, cx - 2, 26, 11.2 * fatMul, 7.4, pal.furLight);
      fillPixelOval(g, cx - 1, 22.5, 8.5, 3.0, pal.stripe);
      fillPixelOval(g, cx + 4, 31, 8.4, 5.4, pal.belly);
      fillPixelOval(g, cx + 7, 22, 3.2, 3.0, pal.earOut);
      fillPixelOval(g, cx + 7.2, 22.4, 1.8, 1.8, pal.earIn);
      g.applyOutline(pal.out);
      g.line(cx + 6, 28, cx + 10, 28, pal.out);
      g.set(cx + 12, 29, pal.nose);
      return g;
    }

    if (pose === 'pancake') {
      fillPixelOval(g, cx, 34, 19.5, 6.2, pal.furLight);
      fillPixelOval(g, cx - 1, 31.5, 15.5, 4.0, pal.furMid);
      fillPixelOval(g, cx - 2, 29.5, 10.0, 2.0, pal.stripe);
      fillPixelOval(g, cx + 2, 36.5, 16.5, 3.8, pal.belly);
      fillPixelOval(g, cx + 9, 28.5, 3.2, 2.4, pal.earOut);
      fillPixelOval(g, cx + 14, 29.5, 2.8, 2.2, pal.earOut);
      g.applyOutline(pal.out);
      g.line(cx + 11, 33, cx + 14, 33, pal.out);
      g.rect(cx + 17, 36, 3, 3, '#f4728c');
      fillPixelOval(g, cx + 6, 39.5, 2.6, 1.4, pal.paw, pal.out);
      return g;
    }

    if (pose === 'cold_war') {
      fillPixelOval(g, cx - 8, 13, 3.8, 4.2, pal.earOut);
      fillPixelOval(g, cx + 8, 13, 3.8, 4.2, pal.earOut);
      fillPixelOval(g, cx, 22, 11.2, 9.0, pal.furMid);
      fillPixelOval(g, cx, 34, 15.2 * fatMul, 11.8, pal.furMid);
      fillPixelOval(g, cx, 35, 12.2 * fatMul, 9.8, pal.furLight);
      g.rect(cx - 1, 15, 3, 27, pal.stripe);
      g.applyOutline(pal.out);
      fillPixelOval(g, cx, 43, 2.8, 2.2, pal.belly, pal.out);
      return g;
    }

    if (pose === 'mochi_face') {
      fillPixelOval(g, cx - 9, 11, 3.8, 4.0, pal.earOut);
      fillPixelOval(g, cx + 9, 11, 3.8, 4.0, pal.earOut);
      fillPixelOval(g, cx, 28, 15.5, 14.0, pal.furLight);
      fillPixelOval(g, cx, 30, 13.2, 12.2, pal.belly);
      fillPixelOval(g, cx, 29, 10.4, 9.5, '#ffffff');
      g.applyOutline(pal.out);
      fillPixelOval(g, cx - 5, 22, 2.3, 2.5, '#121017');
      fillPixelOval(g, cx + 5, 22, 2.3, 2.5, '#121017');
      g.set(cx - 6, 21, '#ffffff');
      g.set(cx + 4, 21, '#ffffff');
      g.rect(cx - 1, 25, 3, 2, pal.nose);
      fillPixelOval(g, cx - 8, 31, 2.8, 2.4, pal.paw, pal.pawLine);
      fillPixelOval(g, cx + 8, 31, 2.8, 2.4, pal.paw, pal.pawLine);
      return g;
    }

    if (pose === 'sand_roll') {
      const tilt = Math.round(Math.sin(t * 10) * 2);
      fillPixelOval(g, cx, 31, 13.8, 9.0, pal.furMid);
      fillPixelOval(g, cx + tilt, 29, 11.4, 7.0, pal.belly);
      g.applyOutline(pal.out);
      fillPixelOval(g, cx - 7 + tilt, 22, 2.5, 2.0, pal.paw, pal.out);
      fillPixelOval(g, cx + 7 + tilt, 22, 2.5, 2.0, pal.paw, pal.out);
      fillPixelOval(g, cx - 5 - tilt, 23, 2.2, 1.8, pal.paw, pal.out);
      fillPixelOval(g, cx + 5 - tilt, 23, 2.2, 1.8, pal.paw, pal.out);
      return g;
    }

    fillPixelOval(g, cx - 7, 22, 3.4, 3.8, pal.earOut);
    fillPixelOval(g, cx - 6.8, 22.4, 2.0, 2.2, pal.earIn);
    fillPixelOval(g, cx + 7, 22, 3.4, 3.8, pal.earOut);
    fillPixelOval(g, cx + 6.8, 22.4, 2.0, 2.2, pal.earIn);
    fillPixelOval(g, cx, 31, 10.4, 8.4, pal.furLight);
    fillPixelOval(g, cx, 26, 7.5, 3.5, pal.furMid);
    fillPixelOval(g, cx, 34, 8.5, 5.0, pal.belly);
    g.applyOutline(pal.out);
    fillPixelOval(g, cx - 4, 30, 2.0, 2.2, '#121017');
    fillPixelOval(g, cx + 4, 30, 2.0, 2.2, '#121017');
    g.set(cx - 4.5, 29, '#ffffff');
    g.set(cx + 3.5, 29, '#ffffff');
    g.rect(cx - 1, 33, 2, 2, pal.nose);
    return g;
  }

  function drawPixelHamster(ctx, opts) {
    const {
      x, y,
      scale = 2.0,
      breed = 'three_stripe',
      lifeStage = 'adult',
      weightState = 'normal',
      pose = 'idle',
      facing = 1,
      t = 0,
      stridePhase = null,   // 可选：由跑轮真实转角驱动，实现 1:1 踩踏零打滑！
      tilt = 0,             // 可选：沿跑轮内壁攀爬的弧面倾角（弧度）
      inWheel = false,      // 在跑轮内时不画悬空大黑影，改为贴合跑轮底面微接触影
      lookDX = 0,
      lookDY = 0,
      illnessType = null,
    } = opts;

    const isSick = pose === 'sick' || Boolean(illnessType);
    const pal = resolvePalette(breed, lifeStage, isSick);
    const lifeScale = lifeStage === 'baby' ? 0.90 : 1.0;
    const fatMul = weightState === 'fat' ? 1.16 : (weightState === 'thin' ? 0.90 : 1.0);
    const pSize = scale * lifeScale;

    const jitterX = isSick ? Math.sin(t * 36) * 1.5 : 0;
    const breathY = (pose === 'idle' || pose === 'eat_seed') ? Math.sin(t * 3.0) * 1.0 : 0;

    if (pose !== 'peek' && pose !== 'mochi_face') {
      ctx.save();
      if (inWheel) {
        // 跑轮内壁脚垫贴合接触微影（不再在半空画大黑椭圆！）
        ctx.translate(x, y);
        ctx.rotate(tilt);
        ctx.fillStyle = 'rgba(8, 12, 22, 0.28)';
        ctx.beginPath();
        ctx.ellipse(0, 1.5 * pSize, 15 * pSize * fatMul, 2.4 * pSize, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(20, 12, 6, 0.36)';
        ctx.beginPath();
        const sw = (pose === 'run' || pose === 'walk' ? 21 : 19) * pSize * fatMul;
        ctx.ellipse(x, y + 2 * pSize, sw, 5 * pSize, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    let grid;
    if (pose === 'run' || pose === 'walk') {
      const phase = (typeof stridePhase === 'number') ? stridePhase : (t * (pose === 'run' ? 18 : 11));
      const hopY = -Math.abs(Math.sin(phase)) * (pose === 'run' ? 2.4 : 1.6) * pSize;
      grid = buildRunningGrid(pal, phase, fatMul, pose === 'run');
      // 脚底对齐到 y（buildRunningGrid 中脚垫底缘在 y=36.5）
      grid.flush(
        ctx,
        x - (grid.w * pSize) / 2 + jitterX,
        y - 36.5 * pSize + hopY,
        pSize,
        facing === 1,
        tilt
      );
      return;
    }

    if (['sleep', 'pancake', 'cold_war', 'mochi_face', 'sand_roll', 'peek'].includes(pose)) {
      grid = buildSpecialGrid(pal, pose, t, fatMul);
      grid.flush(ctx, x - (grid.w * pSize) / 2 + jitterX, y - (grid.h * 0.86) * pSize, pSize, facing === -1, tilt);
      return;
    }

    const blink = !isSick && pose !== 'bite' && (Math.sin(t * 0.85) > 0.965);
    const chew = pose === 'eat_seed' ? Math.sin(t * 20) * 0.7 : 0;
    grid = buildSittingGrid(pal, {
      holdingSeed: pose === 'eat_seed',
      chewing: chew,
      fatMul,
      blink,
      lookX: Math.max(-1.2, Math.min(1.2, lookDX * 1.2)),
      lookY: Math.max(-1.0, Math.min(1.0, lookDY * 1.0)),
      illnessType,
      angry: pose === 'bite',
    });
    grid.flush(ctx, x - (grid.w * pSize) / 2 + jitterX, y - (grid.h * 0.88) * pSize + breathY, pSize, facing === -1, tilt);
  }

  // ==================== 前后分层的 3D 双圈霓虹滚筒跑轮（让仓鼠真正站在滚筒内部踏板上！） ====================
  function getWheelMetrics(radius, isometric) {
    return {
      rx: isometric ? radius * 0.64 : radius * 0.92,
      ry: radius,
      depthDX: isometric ? radius * 0.32 : radius * 0.18,
      depthDY: isometric ? -radius * 0.09 : -radius * 0.03,
    };
  }

  /**
   * 第 1 层（仓鼠身后 & 脚下）：金属支架 + 严格同步辐条 + 后层品红发光环 + 全部横向青粉踏板灯阶 + 中心轴承
   */
  function drawNeonWheelBack(ctx, cx, cy, radius, angle, speedNorm, isometric = false) {
    const { rx, ry, depthDX, depthDY } = getWheelMetrics(radius, isometric);
    ctx.save();
    ctx.translate(cx, cy);

    const baseY = ry * 1.08;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 底部梯形金属支架
    ctx.strokeStyle = '#181e2c';
    ctx.lineWidth = Math.max(5, radius * 0.13);
    ctx.beginPath();
    ctx.moveTo(-rx * 0.72, baseY + 4);
    ctx.lineTo(rx * 0.72, baseY + 8);
    ctx.lineTo(rx * 0.92 + depthDX * 0.5, baseY - 4);
    ctx.lineTo(-rx * 0.45 + depthDX * 0.5, baseY - 7);
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = '#56637a';
    ctx.lineWidth = Math.max(2.5, radius * 0.065);
    ctx.stroke();

    // 斜向主支撑臂
    ctx.strokeStyle = '#181e2c';
    ctx.lineWidth = Math.max(7, radius * 0.17);
    ctx.beginPath();
    ctx.moveTo(depthDX * 0.85, depthDY * 0.85);
    ctx.lineTo(rx * 0.65 + depthDX * 0.4, baseY - 2);
    ctx.stroke();
    ctx.strokeStyle = '#49566e';
    ctx.lineWidth = Math.max(4, radius * 0.10);
    ctx.stroke();

    // 后圈辐射辐条（1:1 严格锁定 angle，杜绝轮毂与踏板打滑！）
    const spokes = 5;
    for (let i = 0; i < spokes; i++) {
      const a = angle + (i * Math.PI * 2) / spokes;
      const sx = depthDX + Math.cos(a) * rx * 0.93;
      const sy = depthDY + Math.sin(a) * ry * 0.93;
      ctx.strokeStyle = '#1a2030';
      ctx.lineWidth = Math.max(4.5, radius * 0.10);
      ctx.beginPath();
      ctx.moveTo(depthDX, depthDY);
      ctx.lineTo(sx, sy);
      ctx.stroke();
      ctx.strokeStyle = '#3d485e';
      ctx.lineWidth = Math.max(2.2, radius * 0.05);
      ctx.stroke();
    }

    // 后层品红发光环
    ctx.save();
    ctx.strokeStyle = '#ff3898';
    ctx.shadowColor = '#ff2a85';
    ctx.shadowBlur = 10 + speedNorm * 14;
    ctx.lineWidth = Math.max(3, radius * 0.085);
    ctx.beginPath();
    ctx.ellipse(depthDX, depthDY, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 后中心轴承盖（位于后辐条交汇点，在仓鼠背后！）
    ctx.fillStyle = '#39455c';
    ctx.strokeStyle = '#151a26';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(depthDX, depthDY, Math.max(5, radius * 0.145), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 滚筒横向青粉 LED 跑道踏板（先画上半远端踏板，再画底部脚踏跑道，营造深邃筒状立体空间）
    const rungs = 24;
    // 滚筒内壁半透明暗色跑道衬底（增强筒壁实体感，让仓鼠看起来稳稳踩在跑道带内）
    for (let i = 0; i < rungs; i++) {
      const a0 = angle + (i * Math.PI * 2) / rungs;
      const a1 = angle + ((i + 1) * Math.PI * 2) / rungs;
      const yf = Math.sin(a0);
      ctx.fillStyle = yf > 0 ? 'rgba(18, 26, 44, 0.42)' : 'rgba(14, 20, 34, 0.24)';
      ctx.beginPath();
      ctx.moveTo(Math.cos(a0) * rx * 0.96, Math.sin(a0) * ry * 0.96);
      ctx.lineTo(depthDX + Math.cos(a0) * rx * 0.96, depthDY + Math.sin(a0) * ry * 0.96);
      ctx.lineTo(depthDX + Math.cos(a1) * rx * 0.96, depthDY + Math.sin(a1) * ry * 0.96);
      ctx.lineTo(Math.cos(a1) * rx * 0.96, Math.sin(a1) * ry * 0.96);
      ctx.closePath();
      ctx.fill();
    }

    for (let i = 0; i < rungs; i++) {
      const a = angle + (i * Math.PI * 2) / rungs;
      const xFront = Math.cos(a) * rx * 0.95;
      const yFront = Math.sin(a) * ry * 0.95;
      const xBack = depthDX + Math.cos(a) * rx * 0.95;
      const yBack = depthDY + Math.sin(a) * ry * 0.95;
      const col = (i % 2 === 0) ? '#36f3ff' : '#ff429a';

      ctx.save();
      ctx.strokeStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = 5 + speedNorm * 9;
      ctx.lineWidth = Math.max(2.2, radius * 0.055);
      ctx.beginPath();
      ctx.moveTo(xFront + (xBack - xFront) * 0.10, yFront + (yBack - yFront) * 0.10);
      ctx.lineTo(xFront + (xBack - xFront) * 0.90, yFront + (yBack - yFront) * 0.90);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * 第 3 层（仓鼠身前前景外框）：跑轮前金属/青色霓虹外圈 + 轮内动感速度风线（将仓鼠完美包裹在滚筒内部！）
   */
  function drawNeonWheelFront(ctx, cx, cy, radius, angle, speedNorm, isometric = false) {
    const { rx, ry } = getWheelMetrics(radius, isometric);
    ctx.save();
    ctx.translate(cx, cy);

    // 轮内动感旋转风线
    if (speedNorm > 0.06) {
      ctx.strokeStyle = `rgba(226, 248, 255, ${0.22 + speedNorm * 0.42})`;
      ctx.lineWidth = 1.5;
      const wob = Math.sin(angle * 2) * 0.14;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.73, ry * 0.73, 0, -2.55 + wob, -1.55 + wob);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.63, ry * 0.63, 0, -2.35 - wob, -1.45 - wob);
      ctx.stroke();
      // 底部脚边高速气流短弧线
      if (speedNorm > 0.25) {
        ctx.beginPath();
        ctx.ellipse(0, 0, rx * 0.80, ry * 0.80, 0, 0.85 + wob, 1.35 + wob);
        ctx.stroke();
      }
    }

    if (isometric) {
      ctx.strokeStyle = '#181e2c';
      ctx.lineWidth = Math.max(6, radius * 0.14);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#53627d';
      ctx.lineWidth = Math.max(3.2, radius * 0.075);
      ctx.stroke();

      ctx.save();
      ctx.strokeStyle = '#36f3ff';
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 7 + speedNorm * 10;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.92, ry * 0.92, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.save();
      ctx.strokeStyle = '#3cf5ff';
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 10 + speedNorm * 14;
      ctx.lineWidth = Math.max(3.5, radius * 0.095);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#c4fcff';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * 计算仓鼠在滚筒内壁底弧上的真实踩踏坐标、弧面攀爬倾角与零打滑步态相位
   */
  function getWheelRunnerPlacement(cx, cy, radius, angle, speedNorm, isometric = false) {
    const { rx, ry, depthDX, depthDY } = getWheelMetrics(radius, isometric);
    // 稳居底弧偏左前谷底（6:10~6:35 点钟位置），鼻尖与左前圈留出充裕呼吸间距，四爪清晰踩在底部发光踏板上
    const stridePhase = -angle * 3.2;
    const surge = speedNorm > 0.05 ? Math.sin(stridePhase) * 0.035 : 0;
    const climbRad = (speedNorm > 0.05) ? (0.04 + speedNorm * 0.11 + surge) : 0.01;
    const trackAngle = Math.PI * 0.5 + climbRad;

    const drumCenterX = cx + depthDX * 0.46;
    const drumCenterY = cy + depthDY * 0.46;
    const footX = drumCenterX + Math.cos(trackAngle) * (rx * 0.55);
    const footY = drumCenterY + Math.sin(trackAngle) * (ry * 0.87);
    const tilt = climbRad * 0.65;

    return {
      x: footX,
      y: footY,
      tilt,
      stridePhase,
    };
  }

  // 兼容整轮一次性绘制（用于空轮或玻璃倒影）
  function drawNeonWheel(ctx, cx, cy, radius, angle, speedNorm, isometric = false) {
    drawNeonWheelBack(ctx, cx, cy, radius, angle, speedNorm, isometric);
    drawNeonWheelFront(ctx, cx, cy, radius, angle, speedNorm, isometric);
  }

  function drawPixelBolt(ctx, x, y, s, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 6;
    const pts = [[1, -4], [4, -4], [2, -1], [4, -1], [-1, 4], [0, 0], [-2, 0]];
    ctx.beginPath();
    pts.forEach(([px, py], i) => {
      if (i === 0) ctx.moveTo(x + px * s, y + py * s);
      else ctx.lineTo(x + px * s, y + py * s);
    });
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawPixelSparkle(ctx, x, y, s, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x - s * 1.5), Math.round(y - s * 0.5), Math.round(s * 3), Math.round(s));
    ctx.fillRect(Math.round(x - s * 0.5), Math.round(y - s * 1.5), Math.round(s), Math.round(s * 3));
  }

  function drawMiniSeedIcon(ctx, cx, cy, scale = 1.2) {
    const g = new PixelGrid(16, 16);
    stampSunflowerSeed(g, 8, 8);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(0.55);
    g.flush(ctx, -8 * scale, -8 * scale, scale, false);
    ctx.restore();
  }

  function renderUIIcons() {
    document.querySelectorAll('canvas[data-pxicon]').forEach((cv) => {
      const kind = cv.dataset.pxicon;
      const c = cv.getContext('2d');
      c.imageSmoothingEnabled = false;
      c.clearRect(0, 0, cv.width, cv.height);
      if (kind === 'seed') {
        drawMiniSeedIcon(c, cv.width / 2, cv.height / 2, 0.9);
      } else if (kind === 'shovel') {
        c.fillStyle = '#94a3b8';
        c.fillRect(6, 2, 2, 6);
        c.fillStyle = '#38bdf8';
        c.fillRect(4, 8, 6, 4);
      } else if (kind === 'hand') {
        c.fillStyle = '#dfb598';
        c.fillRect(4, 5, 6, 6);
        c.fillRect(3, 7, 2, 3);
        c.fillRect(4, 3, 2, 3);
        c.fillRect(7, 3, 2, 3);
      } else if (kind === 'pill') {
        c.fillStyle = '#ff4292';
        c.fillRect(2, 5, 5, 4);
        c.fillStyle = '#e2e8f0';
        c.fillRect(7, 5, 5, 4);
      } else if (kind.startsWith('breed_')) {
        const breed = kind.replace('breed_', '');
        drawPixelHamster(c, {
          x: cv.width / 2,
          y: cv.height * 0.88,
          scale: 0.98,
          breed,
          lifeStage: 'adult',
          pose: 'eat_seed',
          facing: 1,
          t: 0.4,
        });
      }
    });
  }

  window.PixelArt = {
    drawNeonWheel,
    drawNeonWheelBack,
    drawNeonWheelFront,
    getWheelRunnerPlacement,
    drawPixelHamster,
    drawPixelBolt,
    drawPixelSparkle,
    drawMiniSeedIcon,
    renderUIIcons,
  };
})();
