(function () {
  'use strict';

  const BOT_NAMES = [
    'पिके', 'आपला माणूस', 'जेडी', '3G', 'लाल्या',
    'मुत्या', 'चणा', 'कलमबाई', 'ज्येष्ठ', 'थरथर्या',
    'लांड्या मालक', 'चुळ्या', 'हरभरा वकील', 'काळया', 'डिलिट कुमार',
    'राजीनामा बादशहा', 'आडगे बंधू', 'बिर्यानी थोडके', 'बारक्या', 'बाबू',
    'पांढऱ्या', 'नारू रोगी', 'हाबु', 'शारदाबाई', 'गंप्या'
  ];

  const ZONE_WAIT   = [34, 28, 28, 28, 28, 28];
  const ZONE_SHRINK = [27, 25, 21, 17, 13, 10];
  const ZONE_RADII  = [470, 300, 170, 97, 56, 34, 20];

  let G = null;
  let safeRingMesh, redZoneMesh, lootGroup, bulletGroup, fpvGunGroup;
  let BULLETS = [];
  let fpvBobT = 0, fpvRecoil = 0;
  let lastT = performance.now(), frame = 0;
  let miniCanvas = null;

  const lootBoxGeo = new THREE.BoxGeometry(1.15, 0.78, 1.15);
  const deathBeamGeo = new THREE.CylinderGeometry(0.18, 0.45, 16, 8, 1, true);
  const deathBeamMat = new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.36, side: THREE.DoubleSide, depthWrite: false });
  const lootMats = {
    med:    new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.35 }),
    armor:  new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.35 }),
    weapon: new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.35 }),
    awm:    new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.45 }),
    death:  new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0xfacc15, emissiveIntensity: 0.55 })
  };

  function showBanner(msg, color) {
    const b = document.getElementById('banner-msg');
    b.textContent = msg; b.style.background = color || 'rgba(185, 28, 28, 0.94)';
    b.style.display = 'block'; clearTimeout(b._t);
    b._t = setTimeout(() => { b.style.display = 'none'; }, 4000);
  }

  function addKillFeed(text) {
    const kf = document.getElementById('kill-feed');
    const d = document.createElement('div'); d.className = 'kf-item'; d.textContent = text;
    kf.prepend(d);
    if (kf.children.length > 4) kf.lastChild.remove();
    setTimeout(() => d.remove(), 5500);
  }

  function spawnLootItem(x, z, type, weaponId, isDeath, ownerName) {
    const safePos = window.GameMap.resolveCollisions(x, z, 0.9);
    const y = window.GameMap.getGroundY(safePos.x, safePos.z) + 0.45;
    const g = new THREE.Group(); g.position.set(safePos.x, y, safePos.z);
    const mat = isDeath ? lootMats.death : (type === 'med' ? lootMats.med : type === 'armor' ? lootMats.armor : (weaponId === 'awm' ? lootMats.awm : lootMats.weapon));
    g.add(new THREE.Mesh(lootBoxGeo, mat));
    if (isDeath) { const beam = new THREE.Mesh(deathBeamGeo, deathBeamMat); beam.position.y = 8; g.add(beam); }
    lootGroup.add(g);
    G.LOOT.push({ x: safePos.x, y, z: safePos.z, type, weaponId, isDeath: !!isDeath, ownerName: ownerName || '', mesh: g, taken: false });
  }

  function dropDeathCrate(bot) {
    spawnLootItem(bot.x, bot.z, 'death', bot.weaponId || 'akm', true, bot.name);
  }

  function spawnTracer(from, to, color) {
    const g = new THREE.BufferGeometry().setFromPoints([from, to]);
    const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color }));
    bulletGroup.add(line);
    BULLETS.push({ line, ttl: 0.08 });
  }

  function damagePlayer(amt, source, isZone) {
    if (G.gameState !== 'playing') return;
    const soak = Math.min(G.player.armor, amt * 0.45);
    G.player.armor = Math.max(0, G.player.armor - soak);
    G.player.hp = Math.max(0, G.player.hp - (amt - soak));
    const df = document.getElementById('damage-flash');
    df.style.boxShadow = 'inset 0 0 85px rgba(220,38,38,0.75)';
    setTimeout(() => { df.style.boxShadow = 'inset 0 0 85px rgba(220,38,38,0)'; }, 180);
    window.GameControls.updateHUD();
    if (G.player.hp <= 0) {
      addKillFeed(isZone ? `${G.currentProfile.name} ${source}मध्ये बाद झाला` : `${source} ने ${G.currentProfile.name} ला ठार केले`);
      G.endMatch(false, source);
    }
  }

  function firePlayerWeapon() {
    if (!G || G.gameState !== 'playing' || window.GameControls.isEditing() || G.player.parachuting) return;
    const w = G.player.slots[G.player.activeSlot];
    if (!w || G.player.fireCd > 0) return;
    if (w.ammo <= 0) { window.GameControls.reloadWeapon(); return; }

    const rs = G.getRankScaling(G.currentProfile.rankIdx);
    w.ammo--;
    G.player.fireCd = Math.max(0.06, w.rate * rs.playerRateMult);
    G.playerAvatar.flashT = 0.07; fpvRecoil = 0.09;
    if (fpvGunGroup.userData.flash) {
      fpvGunGroup.userData.flash.visible = true;
      setTimeout(() => { if (fpvGunGroup.userData.flash) fpvGunGroup.userData.flash.visible = false; }, 55);
    }
    G.playShot(w.heavy);
    window.GameControls.updateHUD();

    const dir = new THREE.Vector3(); G.camera.getWorldDirection(dir);
    const origin = G.camera.position.clone();
    const endPt = origin.clone().addScaledVector(dir, w.range);

    let bestBot = null, bestDist = w.range;
    for (const b of G.BOTS) {
      if (!b.alive) continue;
      const bCenter = new THREE.Vector3(b.x, b.y + 1.45, b.z);
      const toB = bCenter.clone().sub(origin);
      const proj = toB.dot(dir);
      if (proj > 1 && proj < bestDist) {
        const perp = toB.sub(dir.clone().multiplyScalar(proj)).length();
        if (perp < 1.38 && !window.GameMap.hasTerrainCover(origin.x, origin.y, origin.z, bCenter.x, bCenter.y, bCenter.z)) {
          bestDist = proj; bestBot = b;
        }
      }
    }
    spawnTracer(new THREE.Vector3(G.player.x, G.player.y + 1.55, G.player.z), bestBot ? new THREE.Vector3(bestBot.x, bestBot.y + 1.5, bestBot.z) : endPt, 0xfef08a);

    if (bestBot) {
      const dmg = w.dmg * rs.playerDmgMult;
      const soak = Math.min(bestBot.armor, dmg * 0.35);
      bestBot.armor = Math.max(0, bestBot.armor - soak);
      bestBot.hp -= (dmg - soak);
      if (bestBot.hp < 65) bestBot.coverT = 3.2;
      bestBot.av.hpSprite.visible = true; bestBot.av.updateBotBar(bestBot.hp, false);
      G.playHit();
      const hm = document.getElementById('hit-marker');
      hm.style.opacity = 1; setTimeout(() => { hm.style.opacity = 0; }, 120);
      if (bestBot.hp <= 0) {
        bestBot.alive = false; G.scene.remove(bestBot.av.root); dropDeathCrate(bestBot);
        G.player.kills++;
        addKillFeed(`${G.currentProfile.name} ने ${bestBot.name} ला ठार केले`);
        window.GameControls.updateHUD();
        if (G.BOTS.filter(b => b.alive).length === 0) G.endMatch(true);
      }
    }
  }

  function resetMatchEntities() {
    const { VILLAGES, HOUSES, BALUMAMA_BHAVAN, KARAK_HOSPITAL, resolveCollisions, getGroundY } = window.GameMap;
    const { WEAPONS } = window.GameControls;
    const { BOT_DRESSES, createArticulatedSoldier } = window.PlayerModels;

    G.BOTS.forEach(b => G.scene.remove(b.av.root)); G.BOTS.length = 0;
    while (lootGroup.children.length) lootGroup.remove(lootGroup.children[0]); G.LOOT.length = 0;
    while (bulletGroup.children.length) bulletGroup.remove(bulletGroup.children[0]); BULLETS.length = 0;

    const spawnV = VILLAGES[Math.floor(Math.random() * VILLAGES.length)];
    const startPos = resolveCollisions(spawnV.x + (Math.random() - 0.5) * 28, spawnV.z + (Math.random() - 0.5) * 28, 1.0);
    const groundY = getGroundY(startPos.x, startPos.z);

    Object.assign(G.player, {
      x: startPos.x, z: startPos.z, y: groundY + 34,
      vx: 0, vy: 0, vz: 0,
      yaw: Math.random() * Math.PI * 2, pitch: -0.18,
      hp: 100, armor: 0, medkits: 1, kills: 0,
      crouching: false, grounded: false, parachuting: true,
      slots: [{ ...WEAPONS.pistol, ammo: WEAPONS.pistol.mag }, null],
      activeSlot: 0, fireCd: 0
    });
    window.GameControls.setScopeLevel(0);
    window.GameControls.setCamModeIdx(0);
    if (G.playerAvatar.chute) G.playerAvatar.chute.visible = true;
    window.GameControls.updateCamViewUI();

    const endV = VILLAGES[Math.floor(Math.random() * VILLAGES.length)];
    Object.assign(G.zone, {
      phase: 0, cx: 0, cz: 0, r: ZONE_RADII[0], startR: ZONE_RADII[0],
      tx: endV.x * 0.4, tz: endV.z * 0.4, tr: ZONE_RADII[1],
      timer: ZONE_WAIT[0], shrinking: false, shrinkElapsed: 0
    });
    Object.assign(G.redZone, { active: false, bombing: false, timer: 20 + Math.random() * 12 });
    redZoneMesh.visible = false;

    const wPool = ['akm', 'm416', 's12k', 'akm', 'm416', 'awm'];
    HOUSES.forEach(h => {
      if (Math.random() < 0.85) {
        const r = Math.random();
        const lx = h.x + (Math.random() > 0.5 ? 5.2 : -5.2);
        const lz = h.z + (Math.random() - 0.5) * 3.0;
        if (r < 0.56) spawnLootItem(lx, lz, 'weapon', wPool[Math.floor(Math.random() * wPool.length)], false);
        else if (r < 0.8) spawnLootItem(lx, lz, 'med', null, false);
        else spawnLootItem(lx, lz, 'armor', null, false);
      }
    });
    VILLAGES.forEach(v => {
      spawnLootItem(v.x + 5, v.z - 5, 'weapon', wPool[Math.floor(Math.random() * wPool.length)], false);
      spawnLootItem(v.x - 5, v.z + 5, 'med', null, false);
    });
    spawnLootItem(BALUMAMA_BHAVAN.x + 3, BALUMAMA_BHAVAN.z + 6, 'weapon', 'awm', false);
    spawnLootItem(KARAK_HOSPITAL.x + 2, KARAK_HOSPITAL.z + 6, 'med', null, false);

    const vIndices = VILLAGES.map((_, idx) => idx);
    for (let i = vIndices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = vIndices[i]; vIndices[i] = vIndices[j]; vIndices[j] = tmp;
    }

    for (let i = 0; i < BOT_NAMES.length; i++) {
      let homeIdx = vIndices[i % vIndices.length];
      let hv = VILLAGES[homeIdx];
      if (Math.hypot(hv.x - G.player.x, hv.z - G.player.z) < 95) {
        let farthestIdx = homeIdx, maxD = -1;
        for (let k = 0; k < VILLAGES.length; k++) {
          const d = Math.hypot(VILLAGES[k].x - G.player.x, VILLAGES[k].z - G.player.z);
          if (d > maxD && d >= 110) { maxD = d; farthestIdx = k; }
        }
        homeIdx = farthestIdx; hv = VILLAGES[homeIdx];
      }
      const ang = Math.random() * Math.PI * 2, dist = 18 + Math.random() * 24;
      const bp = resolveCollisions(hv.x + Math.cos(ang) * dist, hv.z + Math.sin(ang) * dist, 0.9);
      const av = createArticulatedSoldier(BOT_DRESSES[i % BOT_DRESSES.length], false, BOT_NAMES[i]);
      av.updateBotBar(100, false);
      const by = getGroundY(bp.x, bp.z);
      av.root.position.set(bp.x, by, bp.z);
      G.scene.add(av.root);
      G.BOTS.push({
        name: BOT_NAMES[i], av, homeVillageIdx: homeIdx,
        x: bp.x, z: bp.z, y: by, yaw: Math.random() * 6.28,
        hp: 100, armor: 20, medkits: 2, alive: true, weaponId: wPool[i % 4],
        tx: bp.x, tz: bp.z, fireCd: 1.2 + Math.random() * 1.5, moveT: 0,
        strafeT: 1, strafeDir: 1, coverT: 0, healT: 0,
        stuckTimer: 0, lastCheckX: bp.x, lastCheckZ: bp.z, unstuckT: 0
      });
    }

    showBanner(`🪂 लँडिंग: ${spawnV.name} • २५ बॉट्स सर्व २० गावांत सज्ज!`, 'rgba(13, 148, 136, 0.94)');
  }

  function loop(now) {
    requestAnimationFrame(loop);
    try {
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now; frame++;

      if (G.gameState === 'lobby') {
        const a = now * 0.00018;
        G.camera.position.set(Math.cos(a) * 260, 145, Math.sin(a) * 260);
        G.camera.lookAt(0, 18, 0);
        G.renderer.render(G.scene, G.camera);
        return;
      }

      if (G.gameState === 'playing') {
        const { player, zone, redZone, BOTS, LOOT, playerAvatar } = G;
        const { VILLAGES, resolveCollisions, getGroundY, getVillageAt, isIndoors, findNearestCover, hasTerrainCover, drawMapCanvas } = window.GameMap;
        const { animateSoldier } = window.PlayerModels;
        const { WEAPONS, CAM_MODES } = window.GameControls;
        const joy = window.GameControls.getJoy();
        const keys = window.GameControls.getKeys();

        if (player.fireCd > 0) player.fireCd -= dt;
        if (window.GameControls.isFiring()) firePlayerWeapon();

        if (keys['ArrowLeft']) player.yaw += 1.9 * dt;
        if (keys['ArrowRight']) player.yaw -= 1.9 * dt;

        let inX = joy.x, inY = joy.y;
        if (keys['KeyW']) inY = -1;
        if (keys['KeyS']) inY = 1;
        if (keys['KeyA']) inX = -1;
        if (keys['KeyD']) inX = 1;
        const moving = Math.hypot(inX, inY);

        const fwdX = -Math.sin(player.yaw), fwdZ = -Math.cos(player.yaw);
        const rightX = Math.cos(player.yaw), rightZ = -Math.sin(player.yaw);
        const fwdIn = -inY;

        const rsP = G.getRankScaling(G.currentProfile.rankIdx);
        const targetSpd = (player.parachuting ? 18.0 : (player.crouching ? 8.0 : 15.0)) * rsP.playerSpdMult;
        player.vx += ((fwdX * fwdIn + rightX * inX) * targetSpd - player.vx) * Math.min(1, dt * 12);
        player.vz += ((fwdZ * fwdIn + rightZ * inX) * targetSpd - player.vz) * Math.min(1, dt * 12);

        const nextPos = resolveCollisions(player.x + player.vx * dt, player.z + player.vz * dt, 0.82);
        player.x = nextPos.x; player.z = nextPos.z;

        const floorY = getGroundY(player.x, player.z);
        const cutBtn = document.getElementById('btn-cut-chute');
        if (player.parachuting) {
          player.y -= 11.5 * dt;
          cutBtn.style.display = 'block';
          if (player.y <= floorY) {
            player.y = floorY; player.vy = 0; player.grounded = true; player.parachuting = false;
            if (playerAvatar.chute) playerAvatar.chute.visible = false;
            cutBtn.style.display = 'none';
          }
        } else {
          cutBtn.style.display = 'none';
          if (!player.grounded) {
            player.vy -= 22 * dt; player.y += player.vy * dt;
            if (player.y <= floorY) { player.y = floorY; player.vy = 0; player.grounded = true; }
          } else { player.y = floorY; }
        }

        const mode = CAM_MODES[window.GameControls.getCamModeIdx()];
        const inScope = window.GameControls.getScopeLevel() > 0;
        const hideBody = inScope || mode === 'FPP';

        playerAvatar.root.visible = !hideBody;
        playerAvatar.root.position.set(player.x, player.y, player.z);
        playerAvatar.root.rotation.y = player.yaw + Math.PI;
        animateSoldier(playerAvatar, player.parachuting ? 0 : moving, player.crouching, dt);

        fpvGunGroup.visible = mode === 'FPP' && !inScope && !player.parachuting;
        if (fpvGunGroup.visible) {
          if (moving > 0.1) fpvBobT += dt * 9;
          fpvRecoil = Math.max(0, fpvRecoil - dt * 0.55);
          fpvGunGroup.position.set(
            0.28 + Math.cos(fpvBobT) * (moving > 0.1 ? 0.012 : 0),
            -0.24 + Math.sin(fpvBobT * 2) * (moving > 0.1 ? 0.01 : 0) + fpvRecoil * 0.15,
            -0.42 + fpvRecoil
          );
        }

        const eyeH = player.crouching ? 1.25 : 1.65;
        if (mode === 'FPP' || inScope) {
          G.camera.position.set(player.x, player.y + eyeH, player.z);
          G.camera.lookAt(
            player.x - Math.sin(player.yaw) * Math.cos(player.pitch) * 24,
            player.y + eyeH + Math.sin(player.pitch) * 24,
            player.z - Math.cos(player.yaw) * Math.cos(player.pitch) * 24
          );
        } else {
          const dist = player.parachuting ? 8.5 : (mode === 'TPS' ? 2.9 : 6.2);
          const upH  = player.parachuting ? 3.8 : (mode === 'TPS' ? 1.85 : 2.5);
          const side = mode === 'TPS' ? 0.95 : 0.5;
          let camX = player.x + Math.sin(player.yaw) * Math.cos(player.pitch) * dist + Math.cos(player.yaw) * side;
          let camZ = player.z + Math.cos(player.yaw) * Math.cos(player.pitch) * dist - Math.sin(player.yaw) * side;
          const safeCam = resolveCollisions(camX, camZ, 0.55);
          camX = safeCam.x; camZ = safeCam.z;
          const camY = Math.max(getGroundY(camX, camZ) + 0.7, player.y + upH - Math.sin(player.pitch) * dist * 0.55);
          G.camera.position.set(camX, camY, camZ);
          G.camera.lookAt(
            player.x - Math.sin(player.yaw) * 18 + Math.cos(player.yaw) * (mode === 'TPS' ? 0.65 : 0),
            player.y + (mode === 'TPS' ? 1.5 : 1.7) + Math.sin(player.pitch) * 16,
            player.z - Math.cos(player.yaw) * 18 - Math.sin(player.yaw) * (mode === 'TPS' ? 0.65 : 0)
          );
        }

        const iBtn = document.getElementById('btn-interact');
        G.pendingInteract = null;
        if (!player.parachuting) {
          for (const it of LOOT) {
            if (!it.taken && Math.hypot(player.x - it.x, player.z - it.z) < 4.8) {
              G.pendingInteract = { kind: 'loot', obj: it };
              iBtn.textContent = it.isDeath ? `💀 ${it.ownerName} चा लूट बॉक्स` : (it.type === 'med' ? '🩹 मेडकिट घ्या' : it.type === 'armor' ? '🛡️ आर्मर घ्या' : `🔫 ${WEAPONS[it.weaponId].name} घ्या`);
              break;
            }
          }
        }
        iBtn.style.display = G.pendingInteract ? 'block' : 'none';

        zone.timer -= dt;
        if (!zone.shrinking && zone.timer <= 0) {
          zone.shrinking = true; zone.shrinkElapsed = 0; zone.startR = zone.r;
          showBanner('🔵 सेफ झोन आकुंचन पावत आहे!', 'rgba(2,132,199,0.92)');
        }
        if (zone.shrinking) {
          const dur = ZONE_SHRINK[Math.min(5, zone.phase)];
          zone.shrinkElapsed += dt;
          const t = Math.min(1, zone.shrinkElapsed / dur);
          zone.r = zone.startR + (zone.tr - zone.startR) * t;
          zone.cx += (zone.tx - zone.cx) * dt * 0.16;
          zone.cz += (zone.tz - zone.cz) * dt * 0.16;
          if (t >= 1) {
            zone.shrinking = false; zone.phase = Math.min(5, zone.phase + 1);
            zone.timer = ZONE_WAIT[zone.phase];
            zone.tr = ZONE_RADII[Math.min(6, zone.phase + 1)];
            zone.tx += (Math.random() - 0.5) * zone.tr * 0.35;
            zone.tz += (Math.random() - 0.5) * zone.tr * 0.35;
          }
        }
        safeRingMesh.position.set(zone.cx, 55, zone.cz);
        safeRingMesh.scale.set(zone.r, 1, zone.r);
        if (Math.hypot(player.x - zone.cx, player.z - zone.cz) > zone.r && frame % 45 === 0) {
          damagePlayer(3 + zone.phase, 'झोन', true);
        }

        redZone.timer -= dt;
        if (!redZone.active && redZone.timer <= 0) {
          const rv = VILLAGES[Math.floor(Math.random() * VILLAGES.length)];
          redZone.active = true; redZone.bombing = false;
          redZone.x = rv.x + (Math.random() - 0.5) * 45; redZone.z = rv.z + (Math.random() - 0.5) * 45;
          redZone.timer = 8;
          redZoneMesh.position.set(redZone.x, 45, redZone.z); redZoneMesh.scale.set(redZone.r, 1, redZone.r);
          redZoneMesh.visible = true;
          showBanner(`🚨 रेड झोन अलर्ट: ${rv.name} (घरात लपा!)`, 'rgba(220,38,38,0.95)');
        } else if (redZone.active && !redZone.bombing && redZone.timer <= 0) {
          redZone.bombing = true; redZone.timer = 13; redZone.bombTick = 0;
        } else if (redZone.active && redZone.bombing) {
          redZone.bombTick -= dt;
          if (redZone.bombTick <= 0) {
            redZone.bombTick = 1.4; G.playBoom();
            if (Math.hypot(player.x - redZone.x, player.z - redZone.z) < redZone.r && !isIndoors(player.x, player.z) && Math.random() < 0.35) {
              damagePlayer(22, 'रेड झोन', true);
            }
            for (const b of BOTS) {
              if (b.alive && Math.hypot(b.x - redZone.x, b.z - redZone.z) < redZone.r && !isIndoors(b.x, b.z) && Math.random() < 0.25) {
                b.hp -= 35;
                if (b.hp <= 0) {
                  b.alive = false; G.scene.remove(b.av.root); dropDeathCrate(b);
                  addKillFeed(`${b.name} रेड झोनमध्ये बाद झाला`); window.GameControls.updateHUD();
                  if (BOTS.filter(x => x.alive).length === 0) G.endMatch(true);
                }
              }
            }
          }
          if (redZone.timer <= 0) {
            redZone.active = false; redZone.bombing = false; redZoneMesh.visible = false;
            redZone.timer = 26 + Math.random() * 18;
          }
        }

        const rsAI = G.getRankScaling(G.currentProfile.rankIdx);
        for (let i = 0; i < BOTS.length; i++) {
          const b = BOTS[i]; if (!b.alive) continue;
          const hv = VILLAGES[b.homeVillageIdx];
          const dZone = Math.hypot(b.x - zone.cx, b.z - zone.cz);
          const dP = Math.hypot(player.x - b.x, player.z - b.z);
          const bIndoors = isIndoors(b.x, b.z);
          const inRedThreat = redZone.active && Math.hypot(b.x - redZone.x, b.z - redZone.z) < (redZone.r + 25);

          b.fireCd -= dt; b.moveT -= dt; b.strafeT -= dt;
          if (b.coverT > 0) b.coverT -= dt;
          if (b.unstuckT > 0) b.unstuckT -= dt;
          if (b.strafeT <= 0) { b.strafeDir = -b.strafeDir; b.strafeT = 0.8 + Math.random() * 1.1; }

          let targetObj = null, targetIsPlayer = false, targetDist = 65 + rsAI.botDetectBonus;
          if (!player.parachuting && dP < targetDist && !hasTerrainCover(b.x, b.y + 1.8, b.z, player.x, player.y + 1.6, player.z)) {
            targetObj = player; targetIsPlayer = true; targetDist = dP;
          }
          for (let j = 0; j < BOTS.length; j++) {
            if (i === j || !BOTS[j].alive) continue;
            const db = Math.hypot(BOTS[j].x - b.x, BOTS[j].z - b.z);
            if (db < targetDist && !hasTerrainCover(b.x, b.y + 1.8, b.z, BOTS[j].x, BOTS[j].y + 1.6, BOTS[j].z)) {
              targetDist = db; targetObj = BOTS[j]; targetIsPlayer = false;
            }
          }

          let bSpd = 0, isHealingNow = false;
          if (b.unstuckT > 0) {
            bSpd = 9.0 * rsAI.botSpdMult;
          } else if (dZone > zone.r * 0.88) {
            b.healT = 0; b.tx = zone.cx; b.tz = zone.cz; bSpd = 9.4 * rsAI.botSpdMult;
          } else if (inRedThreat) {
            b.healT = 0;
            if (!bIndoors) {
              const cov = findNearestCover(b.x, b.z);
              if (cov) { b.tx = cov.x; b.tz = cov.z; bSpd = 10.2 * rsAI.botSpdMult; }
            }
          } else if (b.hp < 40 && b.medkits > 0) {
            if (!bIndoors && targetObj) {
              const cov = findNearestCover(b.x, b.z);
              if (cov) { b.tx = cov.x; b.tz = cov.z; bSpd = 9.5 * rsAI.botSpdMult; }
            } else {
              isHealingNow = true; bSpd = 0; b.healT += dt;
              if (b.healT >= rsAI.botHealDur) {
                b.hp = Math.min(100, b.hp + 45); b.medkits--; b.healT = 0; b.coverT = 0;
                b.av.updateBotBar(b.hp, false);
              }
            }
          } else if (b.coverT > 0 && !bIndoors) {
            const cov = findNearestCover(b.x, b.z);
            if (cov) { b.tx = cov.x; b.tz = cov.z; bSpd = 9.6 * rsAI.botSpdMult; }
          } else if (targetObj) {
            const angToT = Math.atan2(targetObj.x - b.x, targetObj.z - b.z);
            b.yaw = angToT;
            const strafeAng = angToT + (Math.PI * 0.5) * b.strafeDir;
            bSpd = 6.8 * rsAI.botSpdMult;
            const bPos = resolveCollisions(b.x + Math.sin(strafeAng) * bSpd * dt, b.z + Math.cos(strafeAng) * bSpd * dt, 0.82);
            b.x = bPos.x; b.z = bPos.z;
            if (b.fireCd <= 0) {
              const bw = WEAPONS[b.weaponId] || WEAPONS.pistol;
              b.fireCd = Math.max(0.32, (Math.max(0.55, bw.rate * 3.8) + Math.random() * 0.5) * rsAI.botFireCdMult);
              b.av.flashT = 0.08;
              spawnTracer(new THREE.Vector3(b.x, b.y + 1.6, b.z), new THREE.Vector3(targetObj.x, targetObj.y + 1.5, targetObj.z), targetIsPlayer ? 0xf97316 : 0xfb923c);
              if (targetIsPlayer) {
                if (Math.random() < (0.32 + rsAI.botAccBonus)) damagePlayer(Math.round(bw.dmg * 0.36), b.name, false);
              } else if (Math.random() < (0.46 + rsAI.botAccBonus)) {
                targetObj.hp -= Math.round(bw.dmg * 0.45);
                if (targetObj.hp < 65) targetObj.coverT = 3.0;
                if (targetObj.hp <= 0) {
                  targetObj.alive = false; G.scene.remove(targetObj.av.root); dropDeathCrate(targetObj);
                  addKillFeed(`${b.name} ने ${targetObj.name} ला ठार केले`); window.GameControls.updateHUD();
                  if (BOTS.filter(x => x.alive).length === 0) G.endMatch(true);
                }
              }
            }
          } else {
            let nearLoot = null, bestLD = 45;
            for (let k = 0; k < LOOT.length; k++) {
              const it = LOOT[k]; if (it.taken) continue;
              const ld = Math.hypot(it.x - b.x, it.z - b.z);
              if (ld < bestLD) { bestLD = ld; nearLoot = it; }
            }
            if (nearLoot) {
              b.tx = nearLoot.x; b.tz = nearLoot.z; bSpd = 8.0 * rsAI.botSpdMult;
              if (bestLD < 3.2) {
                nearLoot.taken = true; nearLoot.mesh.visible = false;
                if (nearLoot.isDeath || nearLoot.type === 'weapon') b.weaponId = nearLoot.weaponId || 'akm';
                if (nearLoot.isDeath || nearLoot.type === 'med') b.medkits++;
                if (nearLoot.isDeath || nearLoot.type === 'armor') b.armor = Math.min(100, b.armor + 45);
              }
            } else {
              if (b.moveT <= 0) {
                const pa = Math.random() * Math.PI * 2, pd = 25 + Math.random() * 50;
                b.tx = hv.x + Math.cos(pa) * pd; b.tz = hv.z + Math.sin(pa) * pd;
                b.moveT = 3.5 + Math.random() * 4.5;
              }
              bSpd = 7.0 * rsAI.botSpdMult;
            }
          }

          if (bSpd > 0 && (!targetObj || b.unstuckT > 0)) {
            const dx = b.tx - b.x, dz = b.tz - b.z, dl = Math.hypot(dx, dz);
            if (dl > 2.2) {
              const bNext = resolveCollisions(b.x + (dx / dl) * bSpd * dt, b.z + (dz / dl) * bSpd * dt, 0.82);
              b.x = bNext.x; b.z = bNext.z; b.yaw = Math.atan2(dx, dz);
            } else bSpd = 0;
          }

          if (bSpd > 0.5 && !isHealingNow) {
            b.stuckTimer += dt;
            if (b.stuckTimer >= 1.2) {
              if (Math.hypot(b.x - b.lastCheckX, b.z - b.lastCheckZ) < 0.8) {
                const newAng = b.yaw + (Math.random() > 0.5 ? 1 : -1) * (Math.PI * 0.45);
                b.tx = b.x + Math.sin(newAng) * 28; b.tz = b.z + Math.cos(newAng) * 28;
                b.unstuckT = 1.4;
              }
              b.lastCheckX = b.x; b.lastCheckZ = b.z; b.stuckTimer = 0;
            }
          } else { b.stuckTimer = 0; b.lastCheckX = b.x; b.lastCheckZ = b.z; }

          b.y = getGroundY(b.x, b.z);
          b.av.root.position.set(b.x, b.y, b.z); b.av.root.rotation.y = b.yaw;
          animateSoldier(b.av, bSpd, isHealingNow, dt);
          b.av.hpSprite.visible = dP < 58 || b.hp < 100 || isHealingNow;
          if (isHealingNow && frame % 15 === 0) b.av.updateBotBar(b.hp, true);

          if (dZone > zone.r && frame % 60 === 0) {
            b.hp -= 12;
            if (b.hp <= 0) {
              b.alive = false; G.scene.remove(b.av.root); dropDeathCrate(b);
              addKillFeed(`${b.name} झोनमध्ये बाद झाला`); window.GameControls.updateHUD();
              if (BOTS.filter(x => x.alive).length === 0) G.endMatch(true);
            }
          }
        }

        for (let i = BULLETS.length - 1; i >= 0; i--) {
          BULLETS[i].ttl -= dt;
          if (BULLETS[i].ttl <= 0) { bulletGroup.remove(BULLETS[i].line); BULLETS.splice(i, 1); }
        }

        if (frame % 10 === 0) {
          const deg = Math.round((((-player.yaw * 180 / Math.PI) % 360) + 360) % 360);
          const dirs = ['उत्तर (N)', 'ईशान्य (NE)', 'पूर्व (E)', 'आग्नेय (SE)', 'दक्षिण (S)', 'नैऋत्य (SW)', 'पश्चिम (W)', 'वायव्य (NW)'];
          document.getElementById('hud-compass').textContent = dirs[Math.round(deg / 45) % 8];
          const sec = Math.max(0, Math.ceil(zone.timer));
          document.getElementById('hud-zone').textContent = zone.shrinking ? '🔵 झोन येत आहे!' : `🔵 झोन 0:${sec < 10 ? '0' + sec : sec}`;
          document.getElementById('hud-loc').textContent = getVillageAt(player.x, player.z).name;
          drawMapCanvas(miniCanvas, false, G);
        }
      }

      G.renderer.render(G.scene, G.camera);
    } catch (e) {}
  }

  function init(sharedState) {
    G = sharedState;
    miniCanvas = document.getElementById('minimap-canvas');

    fpvGunGroup = window.PlayerModels.createFpvGun();
    G.camera.add(fpvGunGroup);
    G.scene.add(G.camera);

    safeRingMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 140, 48, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false })
    );
    G.scene.add(safeRingMesh);

    redZoneMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 95, 32, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })
    );
    redZoneMesh.visible = false;
    G.scene.add(redZoneMesh);

    lootGroup = new THREE.Group();
    bulletGroup = new THREE.Group();
    G.scene.add(lootGroup, bulletGroup);

    requestAnimationFrame(loop);
  }

  window.GameEngine = {
    init,
    resetMatchEntities,
    firePlayerWeapon,
    showBanner,
    addKillFeed
  };
})();
