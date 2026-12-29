// 桌面透明悬浮挂件渲染：前后分层 3D 滚筒跑轮 + 脚踩内壁踏板的零打滑飞奔鼠 + 惯性滑行
(function () {
  const canvas = document.getElementById('widgetCanvas');
  const ctx = canvas.getContext('2d');
  const wrap = document.getElementById('wrap');
  const bubble = document.getElementById('bubble');
  const expandBtn = document.getElementById('expandBtn');

  let bridge = null;
  let snapshot = null;
  let wheelAngle = 0;
  let wheelOmega = 0;
  let sparks = [];
  let bubbleTimer = null;
  let dragging = false;
  let dragStartScreenX = 0;
  let dragStartScreenY = 0;
  let movedDist = 0;
  let recentActiveUntil = 0;

  function showBubble(text, ms = 2200) {
    bubble.textContent = text;
    bubble.classList.add('show');
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => bubble.classList.remove('show'), ms);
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

  if (typeof QWebChannel !== 'undefined' && window.qt && window.qt.webChannelTransport) {
    new QWebChannel(window.qt.webChannelTransport, (channel) => {
      bridge = channel.objects.bridge;
      bridge.stateUpdated.connect((jsonStr) => {
        const next = JSON.parse(jsonStr);
        const prevSeeds = snapshot?.state?.seeds;
        const prevKeys = snapshot?.state?.totalKeystrokes;
        snapshot = next;
        if (snapshot.settings) {
          window.pixelAudio.configure(snapshot.settings.soundEnabled, snapshot.settings.soundVolume);
        }
        if (typeof prevKeys === 'number' && snapshot.state.totalKeystrokes > prevKeys) {
          recentActiveUntil = performance.now() + 2600;
        }
        if (typeof prevSeeds === 'number' && snapshot.state.seeds > prevSeeds) {
          window.pixelAudio.coin();
          showBubble(`瓜子 +1 (${snapshot.state.seeds})`, 1400);
        }
      });
      bridge.getSnapshot((jsonStr) => {
        snapshot = JSON.parse(jsonStr);
        if (snapshot.settings) {
          window.pixelAudio.configure(snapshot.settings.soundEnabled, snapshot.settings.soundVolume);
        }
      });
    });
  }

  wrap.addEventListener('pointerdown', (e) => {
    if (e.target === expandBtn) return;
    dragging = true;
    movedDist = 0;
    dragStartScreenX = e.screenX;
    dragStartScreenY = e.screenY;
    wrap.setPointerCapture(e.pointerId);
  });

  wrap.addEventListener('pointermove', (e) => {
    if (!dragging || !bridge) return;
    const dx = e.screenX - dragStartScreenX;
    const dy = e.screenY - dragStartScreenY;
    movedDist += Math.hypot(dx, dy);
    dragStartScreenX = e.screenX;
    dragStartScreenY = e.screenY;
    if (dx !== 0 || dy !== 0) bridge.moveWidgetBy(dx, dy);
  });

  wrap.addEventListener('pointerup', () => {
    if (dragging && movedDist < 5 && snapshot && snapshot.state) {
      const st = snapshot.state;
      if (st.escaped) showBubble('越狱了 · 双击打开抓捕', 2400);
      else if (st.pancakeMode) showBubble('跑不动了 · 歇会儿喝口水', 2400);
      else {
        // 单击挂件也会逗它在轮子上冲刺两秒
        recentActiveUntil = performance.now() + 2800;
        showBubble(`${st.name} · 瓜子 ${st.seeds}`, 1800);
      }
    }
    dragging = false;
  });

  wrap.addEventListener('dblclick', () => bridge && bridge.openTerrarium());
  expandBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (bridge) bridge.openTerrarium();
  });

  let lastTs = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;
    const t = now / 1000;

    const w = canvas.getBoundingClientRect().width;
    const h = canvas.getBoundingClientRect().height;
    ctx.clearRect(0, 0, w, h);

    const st = snapshot?.state;
    const apm = snapshot?.apm || 0;
    const activeTyping = now < recentActiveUntil || apm > 6;
    const targetSpeedNorm = activeTyping ? Math.max(0.38, Math.min(1, apm / 150)) : 0;

    const cx = w * 0.48;
    const cy = h * 0.49;
    const wheelR = Math.min(w, h) * 0.35;

    if (!st || !st.adopted) {
      window.PixelArt.drawNeonWheel(ctx, cx, cy, wheelR, t * 0.6, 0.2, false);
      ctx.fillStyle = '#cfd8e6';
      ctx.font = '11px "Microsoft YaHei UI"';
      ctx.textAlign = 'center';
      ctx.fillText('双击领养', cx, h - 8);
      requestAnimationFrame(loop);
      return;
    }

    const canRun = st.alive && !st.escaped && !st.pancakeMode && !(st.illness?.active && st.illness?.type === 'wet_tail');
    const autoSprint = canRun && !st.isSleeping && (Math.sin(t * 0.42) > 0.25);
    const desiredOmega = (canRun && (activeTyping || autoSprint))
      ? (3.6 + Math.max(autoSprint ? 0.28 : 0, targetSpeedNorm) * 6.6) * (snapshot.weightState === 'fat' ? 0.68 : 1.0)
      : 0;

    // 真实转动惯量平滑加速与滑行减速
    const accelRate = desiredOmega > wheelOmega ? 7.5 : 3.2;
    wheelOmega += (desiredOmega - wheelOmega) * Math.min(1, accelRate * dt);
    if (wheelOmega < 0.08) wheelOmega = 0;
    wheelAngle -= wheelOmega * dt; // 逆时针：底部踏板向右后运动，严丝合缝匹配朝左蹬踏的小爪子！

    const effSpeed = Math.min(1, wheelOmega / 9.5);
    const isRunning = canRun && wheelOmega > 0.45;

    // ========== 第 1 层：跑轮后半部（金属底座 + 后辐条轴承 + 品红后环 + 24 根横向发光踏板） ==========
    window.PixelArt.drawNeonWheelBack(ctx, cx, cy, wheelR, wheelAngle, effSpeed, false);

    // ========== 第 2 层：站在滚筒内壁底弧踏板上的小仓鼠 ==========
    const runner = window.PixelArt.getWheelRunnerPlacement(cx, cy, wheelR, wheelAngle, effSpeed, false);
    if (!st.alive) {
      ctx.fillStyle = '#39455c';
      ctx.fillRect(cx - 10, cy + wheelR * 0.25, 20, 22);
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 9px Consolas';
      ctx.textAlign = 'center';
      ctx.fillText('RIP', cx, cy + wheelR * 0.25 + 14);
    } else if (!st.escaped) {
      let pose = 'eat_seed';
      let facing = -1;
      if (st.pancakeMode) pose = 'pancake';
      else if (st.illness?.active) pose = 'sick';
      else if (isRunning) { pose = 'run'; facing = -1; }
      else if (st.isSleeping) pose = 'sleep';
      else pose = (Math.sin(t * 0.35) > 0 ? 'eat_seed' : 'idle');

      // 跑动时脚掌严丝合缝踩在滚筒底弧踏板上，中心轴承完整露在背脊上方！
      const hamScale = Math.max(0.95, wheelR / 46);
      window.PixelArt.drawPixelHamster(ctx, {
        x: isRunning ? runner.x : (cx + wheelR * 0.06),
        y: isRunning ? runner.y : (cy + wheelR * 0.86),
        scale: hamScale,
        breed: st.breed,
        lifeStage: st.lifeStage,
        weightState: snapshot.weightState || 'normal',
        pose,
        facing,
        t,
        stridePhase: isRunning ? runner.stridePhase : null,
        tilt: isRunning ? runner.tilt : 0,
        inWheel: true,
        illnessType: st.illness?.active ? st.illness.type : null,
      });
    }

    // ========== 第 3 层：跑轮前景青色霓虹前环与旋转风线（将仓鼠自然包裹在滚筒内部） ==========
    window.PixelArt.drawNeonWheelFront(ctx, cx, cy, wheelR, wheelAngle, effSpeed, false);

    // 4. 周边悬浮特效：条纹瓜子 + 随转速亮起的青金像素闪电与星芒
    const s = Math.max(1, wheelR / 46);
    const seedBob = Math.sin(t * 2.6) * 2;
    window.PixelArt.drawMiniSeedIcon(ctx, cx + wheelR * 1.18, cy - wheelR * 0.50 + seedBob, s * 1.15);

    if (isRunning) {
      const pulse = (0.55 + 0.45 * Math.sin(t * 15)) * Math.min(1, effSpeed * 1.6);
      ctx.save();
      ctx.globalAlpha = pulse;
      window.PixelArt.drawPixelBolt(ctx, cx + wheelR * 0.92, cy - wheelR * 0.85, s * 2.2, '#ffd541');
      window.PixelArt.drawPixelSparkle(ctx, cx + wheelR * 0.65, cy - wheelR * 0.92, s * 1.3, '#3df5ff');
      window.PixelArt.drawPixelBolt(ctx, cx - wheelR * 1.15, cy + wheelR * 0.32, s * 1.6, '#3df5ff');
      window.PixelArt.drawPixelBolt(ctx, cx - wheelR * 1.02, cy + wheelR * 0.64, s * 1.5, '#ffd541');
      window.PixelArt.drawPixelBolt(ctx, cx - wheelR * 1.05, cy + wheelR * 0.05, s * 1.1, '#ffd541');
      window.PixelArt.drawPixelSparkle(ctx, cx - wheelR * 0.85, cy + wheelR * 0.78, s * 1.2, '#3df5ff');
      ctx.restore();
    }

    if (isRunning && effSpeed > 0.3 && Math.random() < 0.28) {
      sparks.push({
        x: runner.x + wheelR * 0.28,
        y: runner.y - 4,
        vx: 18 + Math.random() * 28,
        vy: -12 - Math.random() * 22,
        life: 0.36,
        col: Math.random() > 0.5 ? '#3df5ff' : '#ffd541',
      });
    }
    sparks = sparks.filter((p) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) return false;
      ctx.fillStyle = p.col;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
      return true;
    });

    const urgent =
      st.escaped || st.pancakeMode || st.illness?.active ||
      st.hunger < 25 || st.thirst < 25 || st.lidDurability < 40;
    if (urgent && st.alive) {
      const a = 0.45 + 0.55 * Math.abs(Math.sin(t * 5));
      ctx.fillStyle = `rgba(255, 59, 107, ${a})`;
      ctx.fillRect(8, 8, 6, 6);
      ctx.strokeStyle = '#121622';
      ctx.strokeRect(7.5, 7.5, 7, 7);
    }

    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
