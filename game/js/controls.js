(function () {
  'use strict';

  const LS_LAYOUT = 'pachal_hud_layout_v11';

  const CAM_MODES = ['TPP', 'TPS', 'FPP'];

  const WEAPONS = {
    pistol: { id: 'pistol', name: 'पेस्तूल',     dmg: 18, mag: 15, reserve: 60,  rate: 0.32, range: 95,  heavy: false },
    akm:    { id: 'akm',    name: 'AKM',        dmg: 32, mag: 30, reserve: 120, rate: 0.13, range: 175, heavy: true  },
    m416:   { id: 'm416',   name: 'M416',       dmg: 28, mag: 30, reserve: 120, rate: 0.11, range: 185, heavy: false },
    awm:    { id: 'awm',    name: 'AWM स्नायपर', dmg: 85, mag: 5,  reserve: 25,  rate: 0.95, range: 320, heavy: true  },
    s12k:   { id: 's12k',   name: 'S12K शॉटगन', dmg: 52, mag: 8,  reserve: 40,  rate: 0.48, range: 55,  heavy: true  }
  };

  const DEFAULT_LAYOUT = {
    joy:    { x: 18, y: 82, s: 100, o: 100 },
    status: { x: 50, y: 88, s: 94,  o: 100 },
    scope:  { x: 73, y: 69, s: 96,  o: 100 },
    med:    { x: 85, y: 69, s: 96,  o: 100 },
    reload: { x: 71, y: 81, s: 96,  o: 100 },
    jump:   { x: 93, y: 74, s: 94,  o: 100 },
    crouch: { x: 74, y: 92, s: 94,  o: 100 },
    fire:   { x: 88, y: 86, s: 100, o: 100 }
  };

  let G = null;
  let camModeIdx = 0;
  let scopeLevel = 0;
  let isEditingLayout = false;
  let selectedCtrlKey = null;
  let firingHeld = false;
  const joy = { x: 0, y: 0, touchId: null };
  const keys = {};

  let hudLayout = JSON.parse(JSON.stringify(DEFAULT_LAYOUT));

  function updateScopeUI() {
    if (!G) return;
    const ov = document.getElementById('scope-overlay');
    const lbl = document.getElementById('scope-lbl');
    const ch = document.getElementById('crosshair');
    const sb = document.getElementById('btn-scope');
    const mode = CAM_MODES[camModeIdx];
    const baseFov = mode === 'FPP' ? 68 : mode === 'TPS' ? 54 : 62;

    if (scopeLevel === 0) {
      G.camera.fov = baseFov; ov.style.display = 'none'; ch.style.display = 'block';
      lbl.textContent = '1x'; sb.classList.remove('scope-on');
    } else if (scopeLevel === 1) {
      G.camera.fov = 26; ov.style.display = 'block'; ch.style.display = 'none';
      document.getElementById('scope-tag').textContent = '4x स्कोप'; lbl.textContent = '4x'; sb.classList.add('scope-on');
    } else {
      G.camera.fov = 13; ov.style.display = 'block'; ch.style.display = 'none';
      document.getElementById('scope-tag').textContent = '8x स्कोप'; lbl.textContent = '8x'; sb.classList.add('scope-on');
    }
    G.camera.updateProjectionMatrix();
  }

  function updateCamViewUI() {
    const btn = document.getElementById('btnCamView');
    if (btn) btn.textContent = `👁️ ${CAM_MODES[camModeIdx]}`;
    updateScopeUI();
  }

  function cycleCamView() {
    camModeIdx = (camModeIdx + 1) % CAM_MODES.length;
    updateCamViewUI();
  }

  function updateHUD() {
    if (!G) return;
    document.getElementById('hud-alive').textContent = G.BOTS.filter(b => b.alive).length + 1;
    document.getElementById('hud-kills').textContent = G.player.kills;
    document.getElementById('hud-hp').textContent = Math.ceil(G.player.hp);
    document.getElementById('hud-armor').textContent = Math.ceil(G.player.armor);
    document.getElementById('hud-med').textContent = G.player.medkits;
    const fill = document.getElementById('hp-fill');
    fill.style.width = G.player.hp + '%';
    fill.style.background = G.player.hp > 40 ? 'linear-gradient(90deg,#22c55e,#4ade80)' : '#ef4444';
    [0, 1].forEach(i => {
      const el = document.getElementById('slot-' + i), w = G.player.slots[i];
      el.classList.toggle('active', G.player.activeSlot === i);
      el.querySelector('.wn').textContent = w ? w.name : 'रिकामा स्लॉट';
      el.querySelector('.wa').textContent = w ? `${w.ammo} / ${w.reserve}` : '--';
    });
  }

  function reloadWeapon() {
    if (!G) return;
    const w = G.player.slots[G.player.activeSlot];
    if (!w || w.reserve <= 0 || w.ammo >= w.mag) return;
    const need = Math.min(w.mag - w.ammo, w.reserve);
    w.ammo += need; w.reserve -= need;
    G.playTone(440, 0.1, 'square', 0.08);
    updateHUD();
  }

  function useMedkit() {
    if (!G) return;
    if (G.player.medkits <= 0 || G.player.hp >= 100) return;
    G.player.medkits--;
    G.player.hp = Math.min(100, G.player.hp + 45);
    G.playTone(560, 0.18, 'sine', 0.12);
    updateHUD();
  }

  function init(sharedState) {
    G = sharedState;

    try {
      const saved = G.safeGet(LS_LAYOUT, '');
      if (saved) hudLayout = { ...DEFAULT_LAYOUT, ...JSON.parse(saved) };
    } catch (e) {}

    // HUD Layout Editor
    const ctrlEls = Array.from(document.querySelectorAll('.hud-ctrl'));
    function applyLayout() {
      ctrlEls.forEach(el => {
        const k = el.dataset.key, cfg = hudLayout[k] || DEFAULT_LAYOUT[k];
        el.style.left = cfg.x + '%'; el.style.top = cfg.y + '%';
        el.style.transform = `translate(-50%, -50%) scale(${(cfg.s || 100) / 100})`;
        el.style.opacity = (cfg.o || 100) / 100;
      });
    }
    applyLayout();

    function selectCtrl(key) {
      selectedCtrlKey = key;
      ctrlEls.forEach(el => el.classList.toggle('selected', el.dataset.key === key));
      const cfg = hudLayout[key] || DEFAULT_LAYOUT[key];
      document.getElementById('sl-size').value = cfg.s;
      document.getElementById('lbl-size').textContent = cfg.s + '%';
      document.getElementById('sl-op').value = cfg.o;
      document.getElementById('lbl-op').textContent = cfg.o + '%';
    }

    function openLayoutEditor() {
      isEditingLayout = true;
      document.getElementById('lobby-screen').style.display = 'none';
      document.getElementById('hud').style.display = 'block';
      document.getElementById('layout-bar').style.display = 'flex';
      ctrlEls.forEach(el => el.classList.add('editing'));
      selectCtrl('fire');
    }

    function closeLayoutEditor(save) {
      if (save) G.safeSet(LS_LAYOUT, JSON.stringify(hudLayout));
      isEditingLayout = false;
      document.getElementById('layout-bar').style.display = 'none';
      ctrlEls.forEach(el => { el.classList.remove('editing'); el.classList.remove('selected'); });
      if (G.gameState === 'lobby') {
        document.getElementById('hud').style.display = 'none';
        document.getElementById('lobby-screen').style.display = 'flex';
      }
    }

    document.getElementById('sl-size').addEventListener('input', e => {
      if (!selectedCtrlKey) return;
      hudLayout[selectedCtrlKey].s = Number(e.target.value);
      document.getElementById('lbl-size').textContent = e.target.value + '%';
      applyLayout();
    });
    document.getElementById('sl-op').addEventListener('input', e => {
      if (!selectedCtrlKey) return;
      hudLayout[selectedCtrlKey].o = Number(e.target.value);
      document.getElementById('lbl-op').textContent = e.target.value + '%';
      applyLayout();
    });
    document.getElementById('btn-layout-reset').onclick = () => {
      hudLayout = JSON.parse(JSON.stringify(DEFAULT_LAYOUT));
      applyLayout();
      if (selectedCtrlKey) selectCtrl(selectedCtrlKey);
    };
    document.getElementById('btn-layout-save').onclick = () => closeLayoutEditor(true);
    document.getElementById('btn-hud-layout').onclick = () => openLayoutEditor();

    let dragCtrl = null;
    ctrlEls.forEach(el => {
      el.addEventListener('pointerdown', e => {
        if (!isEditingLayout) return;
        e.stopPropagation(); dragCtrl = el.dataset.key; selectCtrl(dragCtrl);
      });
    });
    window.addEventListener('pointermove', e => {
      if (!isEditingLayout || !dragCtrl) return;
      hudLayout[dragCtrl].x = Math.round(Math.max(8, Math.min(92, (e.clientX / window.innerWidth) * 100)) * 10) / 10;
      hudLayout[dragCtrl].y = Math.round(Math.max(16, Math.min(95, (e.clientY / window.innerHeight) * 100)) * 10) / 10;
      applyLayout();
    });
    window.addEventListener('pointerup', () => { dragCtrl = null; });

    // Virtual Joystick
    const joyBase = document.getElementById('joy-base');
    const joyKnob = document.getElementById('joy-knob');
    function updateJoyFromPoint(cx, cy) {
      const r = joyBase.getBoundingClientRect();
      let dx = cx - (r.left + r.width / 2), dy = cy - (r.top + r.height / 2);
      const maxR = 40, d = Math.hypot(dx, dy);
      if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
      joyKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      joy.x = dx / maxR; joy.y = dy / maxR;
    }
    function resetJoy() {
      joy.touchId = null; joy.x = 0; joy.y = 0;
      joyKnob.style.transform = 'translate(-50%, -50%)';
    }

    joyBase.addEventListener('touchstart', e => {
      if (isEditingLayout || G.gameState !== 'playing') return;
      e.preventDefault(); G.initAudio();
      joy.touchId = e.changedTouches[0].identifier;
      updateJoyFromPoint(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
    }, { passive: false });
    joyBase.addEventListener('touchmove', e => {
      if (joy.touchId === null) return;
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === joy.touchId) {
          updateJoyFromPoint(e.changedTouches[i].clientX, e.changedTouches[i].clientY);
        }
      }
    }, { passive: false });
    joyBase.addEventListener('touchend', e => {
      for (let i = 0; i < e.changedTouches.length; i++) if (e.changedTouches[i].identifier === joy.touchId) resetJoy();
    });
    joyBase.addEventListener('touchcancel', resetJoy);

    // Touch & Mouse Look
    let lookTouchId = null, lookMouse = false, lx = 0, ly = 0;
    G.renderer.domElement.addEventListener('touchstart', e => {
      if (G.gameState !== 'playing' || isEditingLayout) return;
      G.initAudio();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (lookTouchId === null && t.identifier !== joy.touchId) {
          lookTouchId = t.identifier; lx = t.clientX; ly = t.clientY;
        }
      }
    }, { passive: true });
    G.renderer.domElement.addEventListener('touchmove', e => {
      if (lookTouchId === null || G.gameState !== 'playing' || isEditingLayout) return;
      const sens = scopeLevel === 2 ? 0.0012 : scopeLevel === 1 ? 0.0022 : 0.0048;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === lookTouchId) {
          G.player.yaw -= (t.clientX - lx) * sens;
          G.player.pitch = Math.max(-0.85, Math.min(0.65, G.player.pitch - (t.clientY - ly) * sens));
          lx = t.clientX; ly = t.clientY;
        }
      }
    }, { passive: true });
    G.renderer.domElement.addEventListener('touchend', e => {
      for (let i = 0; i < e.changedTouches.length; i++) if (e.changedTouches[i].identifier === lookTouchId) lookTouchId = null;
    });
    G.renderer.domElement.addEventListener('mousedown', e => {
      if (G.gameState !== 'playing' || isEditingLayout) return;
      G.initAudio();
      if (e.button === 2) { scopeLevel = (scopeLevel + 1) % 3; updateScopeUI(); return; }
      lookMouse = true; lx = e.clientX; ly = e.clientY;
    });
    G.renderer.domElement.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('mousemove', e => {
      if (!lookMouse || G.gameState !== 'playing' || isEditingLayout) return;
      const sens = scopeLevel === 2 ? 0.0012 : scopeLevel === 1 ? 0.0022 : 0.0045;
      G.player.yaw -= (e.clientX - lx) * sens;
      G.player.pitch = Math.max(-0.85, Math.min(0.65, G.player.pitch - (e.clientY - ly) * sens));
      lx = e.clientX; ly = e.clientY;
    });
    window.addEventListener('mouseup', () => { lookMouse = false; });

    // Fire Button
    let fireTouchId = null;
    const fBtn = document.getElementById('btn-fire');
    fBtn.addEventListener('touchstart', e => {
      if (isEditingLayout) return;
      e.preventDefault(); G.initAudio();
      fireTouchId = e.changedTouches[0].identifier;
      firingHeld = true; window.GameEngine.firePlayerWeapon();
    }, { passive: false });
    fBtn.addEventListener('touchend', e => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === fireTouchId) { fireTouchId = null; firingHeld = false; }
      }
    });
    fBtn.addEventListener('mousedown', () => {
      if (!isEditingLayout) { firingHeld = true; window.GameEngine.firePlayerWeapon(); }
    });
    window.addEventListener('mouseup', () => { firingHeld = false; });

    // Keyboard Controls
    const bigMapModal = document.getElementById('bigmap-modal');
    window.addEventListener('keydown', e => {
      keys[e.code] = true;
      if (G.gameState !== 'playing') return;
      if (e.code === 'KeyR') reloadWeapon();
      if (e.code === 'KeyH') useMedkit();
      if (e.code === 'KeyC') G.player.crouching = !G.player.crouching;
      if (e.code === 'KeyV') cycleCamView();
      if (e.code === 'KeyQ') { scopeLevel = (scopeLevel + 1) % 3; updateScopeUI(); }
      if (e.code === 'KeyF' || e.code === 'KeyE') document.getElementById('btn-interact').click();
      if (e.code === 'Space' && G.player.grounded) { G.player.vy = 8.4; G.player.grounded = false; }
      if (e.code === 'KeyM') {
        const open = bigMapModal.style.display === 'flex';
        if (!open) window.GameMap.drawMapCanvas(document.getElementById('bigmap-canvas'), true, G);
        bigMapModal.style.display = open ? 'none' : 'flex';
      }
    });
    window.addEventListener('keyup', e => { keys[e.code] = false; });

    // HUD Action Buttons
    document.getElementById('btn-scope').onclick = () => { if (!isEditingLayout) { scopeLevel = (scopeLevel + 1) % 3; updateScopeUI(); } };
    document.getElementById('btn-med').onclick = () => { if (!isEditingLayout) useMedkit(); };
    document.getElementById('btn-reload').onclick = () => { if (!isEditingLayout) reloadWeapon(); };
    document.getElementById('btn-jump').onclick = () => { if (!isEditingLayout && G.player.grounded) { G.player.vy = 8.4; G.player.grounded = false; } };
    document.getElementById('btn-crouch').onclick = () => { if (!isEditingLayout) G.player.crouching = !G.player.crouching; };
    document.getElementById('btnCamView').onclick = () => { if (!isEditingLayout) cycleCamView(); };
    document.getElementById('btn-sound').onclick = e => { G.soundOn = !G.soundOn; e.target.textContent = G.soundOn ? '🔊' : '🔇'; };
    document.getElementById('btn-day').onclick = e => {
      G.isEvening = !G.isEvening;
      G.scene.background.setHex(G.isEvening ? 0x2a1b3d : 0x7cc6eb);
      G.scene.fog.color.setHex(G.isEvening ? 0x45283d : 0x8ecbe8);
      G.sunLight.color.setHex(G.isEvening ? 0xff8c42 : 0xfff5d6);
      e.target.textContent = G.isEvening ? '🌅' : '☀️';
    };
    document.getElementById('btn-cut-chute').onclick = () => {
      G.player.parachuting = false;
      G.player.y = window.GameMap.getGroundY(G.player.x, G.player.z);
      G.player.vy = 0; G.player.grounded = true;
      if (G.playerAvatar.chute) G.playerAvatar.chute.visible = false;
      document.getElementById('btn-cut-chute').style.display = 'none';
    };
    document.getElementById('slot-0').onclick = () => { if (!isEditingLayout && G.player.slots[0]) { G.player.activeSlot = 0; updateHUD(); } };
    document.getElementById('slot-1').onclick = () => { if (!isEditingLayout && G.player.slots[1]) { G.player.activeSlot = 1; updateHUD(); } };

    document.getElementById('btn-interact').onclick = () => {
      if (!G.pendingInteract) return;
      const it = G.pendingInteract.obj;
      it.taken = true; it.mesh.visible = false;
      if (it.isDeath) {
        G.player.medkits++; G.player.armor = Math.min(100, G.player.armor + 40);
        const w = { ...WEAPONS[it.weaponId || 'akm'], ammo: WEAPONS[it.weaponId || 'akm'].mag };
        if (!G.player.slots[1]) { G.player.slots[1] = w; G.player.activeSlot = 1; } else G.player.slots[G.player.activeSlot] = w;
      } else if (it.type === 'med') G.player.medkits++;
      else if (it.type === 'armor') G.player.armor = Math.min(100, G.player.armor + 50);
      else if (it.type === 'weapon') {
        const w = { ...WEAPONS[it.weaponId], ammo: WEAPONS[it.weaponId].mag };
        if (!G.player.slots[1]) { G.player.slots[1] = w; G.player.activeSlot = 1; } else G.player.slots[G.player.activeSlot] = w;
      }
      G.playLoot(); updateHUD();
    };

    document.getElementById('minimap-wrap').onclick = () => {
      window.GameMap.drawMapCanvas(document.getElementById('bigmap-canvas'), true, G);
      bigMapModal.style.display = 'flex';
    };
    document.getElementById('btn-close-bigmap').onclick = () => { bigMapModal.style.display = 'none'; };
  }

  window.GameControls = {
    WEAPONS,
    CAM_MODES,
    init,
    updateHUD,
    updateScopeUI,
    updateCamViewUI,
    cycleCamView,
    reloadWeapon,
    useMedkit,
    getJoy: () => joy,
    getKeys: () => keys,
    isEditing: () => isEditingLayout,
    isFiring: () => firingHeld,
    getScopeLevel: () => scopeLevel,
    setScopeLevel: v => { scopeLevel = v; },
    getCamModeIdx: () => camModeIdx,
    setCamModeIdx: v => { camModeIdx = v; }
  };
})();
