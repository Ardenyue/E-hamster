// 右侧暗钢仪表栏交互绑定（零 Emoji、干净利落）
(function () {
  let bridge = null;
  let snapshot = null;
  let selectedBreed = 'three_stripe';
  let toastTimer = null;

  const $ = (id) => document.getElementById(id);

  // 初始化所有像素小图标与领养立绘
  if (window.PixelArt && window.PixelArt.renderUIIcons) {
    window.PixelArt.renderUIIcons();
  }

  function showToast(msg, ms = 2800) {
    const el = $('toastBar');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), ms);
  }

  document.querySelectorAll('.tab-btn[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-body').forEach((t) => t.classList.remove('active'));
      btn.classList.add('active');
      $('tab-' + btn.dataset.tab).classList.add('active');
    });
  });

  $('toolHand').addEventListener('click', () => {
    $('toolHand').classList.add('active');
    $('toolShovel').classList.remove('active');
    window.TerrariumCanvas.setTool('hand');
  });
  $('toolShovel').addEventListener('click', () => {
    $('toolShovel').classList.add('active');
    $('toolHand').classList.remove('active');
    window.TerrariumCanvas.setTool('shovel');
    showToast('按住鼠标在木屑垫料上来回划拉即可清理');
  });

  $('dragSeed').addEventListener('dragstart', (e) => {
    e.dataTransfer.setData('text/plain', 'snack_seed');
  });
  $('dragMed').addEventListener('dragstart', (e) => {
    e.dataTransfer.setData('text/plain', $('dragMed').dataset.medKey || 'med_wet_tail');
  });

  document.querySelectorAll('.breed-card').forEach((card) => {
    card.addEventListener('click', () => {
      document.querySelectorAll('.breed-card').forEach((c) => c.classList.remove('selected'));
      card.classList.add('selected');
      selectedBreed = card.dataset.breed;
    });
  });

  function renderAll(snap) {
    snapshot = snap;
    window.TerrariumCanvas.setSnapshot(snap);
    const st = snap.state;
    const set = snap.settings;
    window.pixelAudio.configure(set.soundEnabled, set.soundVolume);

    if (!st.adopted) $('adoptModal').classList.add('show');
    else $('adoptModal').classList.remove('show');

    const stageNames = { baby: '幼鼠', adult: '成年', senior: '老年' };
    const breedNames = { three_stripe: '三线', silver_fox: '银狐', golden_bear: '金丝熊' };
    $('hdrName').textContent = st.adopted ? st.name : 'E-Hamster';
    $('hdrMeta').textContent = st.adopted
      ? (st.alive ? `${breedNames[st.breed] || '三线'} · 第 ${Math.floor(st.ageDays) + 1} 天 · ${stageNames[st.lifeStage] || '成年'}` : '已归档纪念馆')
      : '未领养';
    $('hdrSeeds').textContent = String(st.seeds);

    if (snap.celebration) {
      $('hdrCelebrate').style.display = 'inline';
      $('hdrCelebrate').textContent = snap.celebration;
    } else {
      $('hdrCelebrate').style.display = 'none';
    }

    setBar('Hunger', st.hunger);
    setBar('Thirst', st.thirst);
    setBar('Clean', st.beddingClean);
    setBar('Health', st.health);
    setBar('Stress', st.stress);
    setBar('Mood', st.mood);
    $('weightBadge').textContent = `${Number(st.weight).toFixed(1)}g · ${snap.weightLabel || '标准'}`;
    $('lidStatus').textContent = `顶盖 ${Math.round(st.lidDurability)}%`;

    const ill = st.illness || {};
    if (!st.alive && st.adopted) {
      $('vitalAlert').textContent = st.deathCause || '已离世';
      $('vitalAlert').style.color = '#e89595';
      $('btnAdoptNext').style.display = 'inline-block';
    } else if (st.escaped) {
      $('vitalAlert').textContent = st.trapDeployed ? '诱捕笼等待中' : '已越狱，需放置诱捕笼';
      $('vitalAlert').style.color = '#e55353';
      $('btnAdoptNext').style.display = 'none';
    } else if (ill.active) {
      $('vitalAlert').textContent = ill.diagnosed
        ? `待喂药（余 ${ill.dosesNeeded} 剂）`
        : '状态异常，建议体检';
      $('vitalAlert').style.color = '#e89595';
      $('btnAdoptNext').style.display = 'none';
    } else {
      $('vitalAlert').textContent = st.pancakeMode ? '累趴了，歇会儿恢复' : (st.isSleeping ? '困倦休息时段' : '平稳');
      $('vitalAlert').style.color = '#76839c';
      $('btnAdoptNext').style.display = 'none';
    }

    if (ill.active && ill.diagnosed && snap.illnessInfo) {
      $('medBox').style.display = 'block';
      $('medHint').textContent = `${snap.illnessInfo.name} · 需喂 ${snap.illnessInfo.medName}`;
      $('dragMed').style.display = 'inline-flex';
      $('dragMed').dataset.medKey = snap.illnessInfo.medicine;
      $('dragMedLabel').textContent = `拖喂${snap.illnessInfo.medName}`;
    } else {
      $('medBox').style.display = 'none';
      $('dragMed').style.display = 'none';
    }

    const td = st.today || {};
    $('clockMode').textContent = Math.abs((st.sleepCenterHour || 13) - 13) > 3.5 ? '白昼作息（已适应）' : '夜行作息';
    $('apmReadout').textContent = `${snap.apm || 0} APM`;
    $('statKeys').textContent = String(td.keystrokes || 0);
    $('statMeters').textContent = `${Number(td.wheelMeters || 0).toFixed(1)}m`;
    $('statEarned').textContent = String(td.seedsEarned || 0);
    $('statSupplies').textContent = `${Math.round(st.foodBowl)}% / ${Math.round(st.waterBottle)}%`;

    $('aiModeBadge').textContent = set.aiMode === 'openai' ? 'API' : '本地';
    const traits = st.traits || [];
    $('traitWrap').innerHTML = traits.length
      ? traits.map((tr) => `<span class="trait-chip" title="${escapeHtml(tr.desc)}">${escapeHtml(tr.label.replace(/^#/, ''))}</span>`).join('')
      : '<span class="muted">尚无明显印记</span>';

    const hist = snap.memory?.chatHistory || [];
    const chatLog = $('chatLog');
    const hamName = escapeHtml(st.name || '仓鼠');
    chatLog.innerHTML = hist.length
      ? hist.map((m) =>
          m.role === 'user'
            ? `<div class="msg-line"><span class="msg-who">你:</span>${escapeHtml(m.text)}</div>`
            : `<div class="msg-line"><span class="msg-who ham">${hamName}:</span>${escapeHtml(m.text)} <span class="msg-inner">${escapeHtml(m.inner || '')}</span></div>`
        ).join('')
      : '<div class="muted">还没搭过话</div>';
    chatLog.scrollTop = chatLog.scrollHeight;

    const memos = snap.memory?.impressionMemo || [];
    $('memoList').innerHTML = memos.length
      ? memos.slice().reverse().map((m) => `第${m.day}天 · ${escapeHtml(m.text)}`).join('<br/>')
      : '暂无记录';

    const draft = snap.diaries?.draft;
    $('diaryDraftWrap').innerHTML = draft
      ? `<div class="note-page draft"><div class="note-head">${escapeHtml(draft.date)} · 未完草稿</div>${escapeHtml(draft.content)}</div>`
      : '';
    const entries = snap.diaries?.entries || [];
    $('diaryList').innerHTML = entries.length
      ? entries.map((e) => `<div class="note-page"><div class="note-head">${escapeHtml(e.date)} · ${escapeHtml(e.hamsterName)}</div>${escapeHtml(e.content)}</div>`).join('')
      : (draft ? '' : '<div class="muted" style="padding:6px 0;">暂无归档日记</div>');

    const recs = snap.memorial?.records || [];
    $('memorialList').innerHTML = recs.length
      ? recs.map((r) =>
          `<div class="panel-sec">
            <div class="sec-head"><span>第 ${r.generation} 代 · ${escapeHtml(r.name)} (${escapeHtml(r.breedLabel)})</span><span>${r.ageDays} 天</span></div>
            <div class="muted" style="line-height:1.6;">
              ${escapeHtml(r.deathCause)}<br/>
              敲击 ${r.totalKeystrokes} 次 · 跑轮 ${r.totalWheelMeters}m · 日记 ${(r.diaries || []).length} 篇
            </div>
          </div>`
        ).join('')
      : '<div class="muted" style="padding:6px 0;">暂无记录</div>';

    if (document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'SELECT') {
      $('setSoundEnabled').checked = Boolean(set.soundEnabled);
      $('setSoundVolume').value = set.soundVolume ?? 0.45;
      $('setTimeScale').value = String(set.timeScale || 1);
      $('setWidgetSize').value = set.widgetSize || 'medium';
      $('setClickThrough').checked = Boolean(set.clickThrough);
      $('setSedentaryEnabled').checked = Boolean(set.sedentaryEnabled);
      $('setSedentaryMinutes').value = set.sedentaryMinutes || 45;
      $('setGlobalHook').checked = Boolean(set.globalInputHook);
      $('setAutoStart').checked = Boolean(set.autoStart);
      $('setAiMode').value = set.aiMode || 'offline';
      $('setApiBase').value = set.apiBaseUrl || '';
      $('setApiKey').value = set.apiKey || '';
      $('setApiModel').value = set.apiModel || '';
    }
  }

  function setBar(name, val) {
    const v = Math.max(0, Math.min(100, Math.round(val || 0)));
    $('bar' + name).style.width = v + '%';
    $('val' + name).textContent = String(v);
  }

  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function handleActionResp(jsonStr) {
    const res = JSON.parse(jsonStr);
    if (res.msg) showToast(res.msg);
    if (res.event === 'bite') {
      window.pixelAudio.bite();
      window.TerrariumCanvas.triggerAnim('bite', 2.4, '吱！咬你一口');
    } else if (res.event === 'pet') {
      window.pixelAudio.pet();
      window.TerrariumCanvas.spawnParticles(0.46, 0.58, '#ff4292', 6);
      window.TerrariumCanvas.triggerSpeech('吱噜……');
    } else if (res.anim === 'eat_seed') {
      window.pixelAudio.crunch();
      window.TerrariumCanvas.triggerAnim('eat_seed', 2.8, '咔嚓咔嚓');
    } else if (res.anim === 'sand_roll') {
      window.pixelAudio.splash();
      window.TerrariumCanvas.triggerAnim('sand_roll', 2.8, '打滚洗毛');
    }
  }

  if (typeof QWebChannel !== 'undefined' && window.qt && window.qt.webChannelTransport) {
    new QWebChannel(window.qt.webChannelTransport, (channel) => {
      bridge = channel.objects.bridge;
      bridge.stateUpdated.connect((jsonStr) => renderAll(JSON.parse(jsonStr)));
      bridge.eventPushed.connect((jsonStr) => {
        const ev = JSON.parse(jsonStr);
        if (ev.type === 'caught_escape') {
          showToast(ev.scenario.returnStory, 5000);
          window.TerrariumCanvas.triggerSpeech('吱哼……', 3.5);
        } else if (ev.type === 'escaped') {
          showToast(`越狱了：${ev.scenario.clue}`, 5000);
        } else if (ev.type === 'diary_completed') {
          showToast('昨日日记已补全归档（瓜子 +3）', 4000);
        } else if (ev.type === 'died') {
          showToast(`${ev.record.name} 已归档至纪念馆`, 5500);
        }
      });
      bridge.getSnapshot((jsonStr) => renderAll(JSON.parse(jsonStr)));
    });
  }

  window.TerrariumCanvas.onInteract((type, payload = {}) => {
    if (!bridge) return;
    if (type === 'pet_hamster') bridge.petHamster(Boolean(payload.gentle), handleActionResp);
    else if (type === 'click_food_bowl') bridge.refillFood('main', handleActionResp);
    else if (type === 'click_water_bottle') { window.pixelAudio.splash(); bridge.refillWater(handleActionResp); }
    else if (type === 'click_sand_bath') bridge.refillSand(handleActionResp);
    else if (type === 'clean_bedding') { window.pixelAudio.sweep(); bridge.cleanBedding(handleActionResp); }
    else if (type === 'click_weld_lid') bridge.weldLid(handleActionResp);
    else if (type === 'click_deploy_trap') bridge.deployTrap(handleActionResp);
    else if (type === 'knock_glass') { window.pixelAudio.knock(); bridge.knockGlass(handleActionResp); }
    else if (type === 'drop_snack') bridge.feedSnack(handleActionResp);
    else if (type === 'drop_medicine') bridge.giveMedicine(payload.medKey, handleActionResp);
  });

  $('btnCollapseWidget').addEventListener('click', () => bridge && bridge.collapseToWidget());
  $('btnConfirmAdopt').addEventListener('click', () => {
    if (!bridge) return;
    const name = $('adoptNameInput').value.trim() || '大福';
    bridge.adoptHamster(name, selectedBreed, (res) => {
      const r = JSON.parse(res);
      showToast(r.msg || '已放入生态缸');
    });
  });
  $('btnAdoptNext').addEventListener('click', () => $('adoptModal').classList.add('show'));

  $('btnFoodMain').addEventListener('click', () => bridge && bridge.refillFood('main', handleActionResp));
  $('btnFoodCheap').addEventListener('click', () => bridge && bridge.refillFood('cheap', handleActionResp));
  $('btnWater').addEventListener('click', () => { window.pixelAudio.splash(); bridge && bridge.refillWater(handleActionResp); });
  $('btnSand').addEventListener('click', () => bridge && bridge.refillSand(handleActionResp));
  $('btnWeld').addEventListener('click', () => bridge && bridge.weldLid(handleActionResp));
  $('btnTrap').addEventListener('click', () => bridge && bridge.deployTrap(handleActionResp));
  $('btnCheckup').addEventListener('click', () => {
    if (!bridge) return;
    window.pixelAudio.scan();
    window.TerrariumCanvas.triggerScanBeam();
    bridge.runCheckup(handleActionResp);
  });

  document.querySelectorAll('[data-med]').forEach((btn) => {
    btn.addEventListener('click', () => bridge && bridge.giveMedicine(btn.dataset.med, handleActionResp));
  });

  function sendChat(text, quick = '') {
    if (!bridge || !text.trim()) return;
    $('chatInput').value = '';
    window.TerrariumCanvas.wakeBriefly(30);
    bridge.sendChat(text, quick, (jsonStr) => {
      const r = JSON.parse(jsonStr);
      if (r.ok) {
        window.TerrariumCanvas.triggerSpeech(`${r.squeak} ${r.inner.slice(0, 14)}`, 3.4);
      }
    });
  }
  $('btnSendChat').addEventListener('click', () => sendChat($('chatInput').value));
  $('chatInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') sendChat($('chatInput').value); });
  document.querySelectorAll('.quick-btn').forEach((btn) => {
    btn.addEventListener('click', () => sendChat(btn.dataset.text, btn.dataset.quick));
  });

  $('btnPeekDiary').addEventListener('click', () => {
    if (!bridge) return;
    bridge.peekTodayDiary((jsonStr) => {
      const r = JSON.parse(jsonStr);
      if (r.ok) {
        showToast(r.caughtBubble, 3400);
        window.TerrariumCanvas.triggerSpeech(r.caughtBubble, 3.4);
      }
    });
  });

  $('btnSaveSettings').addEventListener('click', () => {
    if (!bridge) return;
    const next = {
      soundEnabled: $('setSoundEnabled').checked,
      soundVolume: parseFloat($('setSoundVolume').value),
      timeScale: parseInt($('setTimeScale').value, 10),
      widgetSize: $('setWidgetSize').value,
      clickThrough: $('setClickThrough').checked,
      sedentaryEnabled: $('setSedentaryEnabled').checked,
      sedentaryMinutes: parseInt($('setSedentaryMinutes').value, 10) || 45,
      globalInputHook: $('setGlobalHook').checked,
      autoStart: $('setAutoStart').checked,
      aiMode: $('setAiMode').value,
      apiBaseUrl: $('setApiBase').value.trim(),
      apiKey: $('setApiKey').value.trim(),
      apiModel: $('setApiModel').value.trim(),
    };
    bridge.updateSettings(JSON.stringify(next), (jsonStr) => {
      const r = JSON.parse(jsonStr);
      showToast(r.msg || '已保存');
    });
  });

  $('btnTestApi').addEventListener('click', () => {
    if (!bridge) return;
    $('apiTestMsg').textContent = '连接中……';
    const cfg = {
      aiMode: 'openai',
      apiBaseUrl: $('setApiBase').value.trim(),
      apiKey: $('setApiKey').value.trim(),
      apiModel: $('setApiModel').value.trim(),
    };
    bridge.testApi(JSON.stringify(cfg), (jsonStr) => {
      const r = JSON.parse(jsonStr);
      $('apiTestMsg').textContent = r.msg;
      $('apiTestMsg').style.color = r.ok ? '#38c976' : '#e89595';
    });
  });

  $('btnOpenDataDir').addEventListener('click', () => bridge && bridge.openDataDir());
  $('btnExportSave').addEventListener('click', () => bridge && bridge.exportSave((s) => showToast(JSON.parse(s).msg)));
  $('btnImportSave').addEventListener('click', () => bridge && bridge.importSave((s) => showToast(JSON.parse(s).msg)));
})();
