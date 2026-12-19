(function () {
  'use strict';

  // Procedural Military Camouflage Texture Generator (Zero external files, super fast)
  function makeCamoTex(c1, c2, c3) {
    const cv = document.createElement('canvas');
    cv.width = 128; cv.height = 128;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = c1;
    ctx.fillRect(0, 0, 128, 128);
    const cols = [c2, c3, c2, c3];
    for (let i = 0; i < 42; i++) {
      ctx.fillStyle = cols[i % cols.length];
      ctx.beginPath();
      const x = (i * 37) % 128;
      const y = (i * 53) % 128;
      const rx = 10 + (i % 5) * 4;
      const ry = 6 + ((i * 3) % 4) * 4;
      ctx.ellipse(x, y, rx, ry, (i % 6) * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  const BOT_DRESSES = [
    { c1: '#3b5233', c2: '#253620', c3: '#5a6e47', vest: 0x242e20, helm: 0x35472d, pack: 0x262f23 }, // Jungle Camo
    { c1: '#232830', c2: '#14171d', c3: '#3b424d', vest: 0x11141a, helm: 0x1a1f28, pack: 0x1f252e }, // Black Ops
    { c1: '#9c825c', c2: '#735e40', c3: '#bfa67e', vest: 0x5c4a32, helm: 0x8a724f, pack: 0x4f3f2a }, // Desert Storm
    { c1: '#324052', c2: '#1d2736', c3: '#4f6278', vest: 0x141c28, helm: 0x1e293b, pack: 0x273447 }, // Urban SWAT
    { c1: '#1e3a5f', c2: '#12243d', c3: '#315482', vest: 0x0f1d33, helm: 0x1b3457, pack: 0x162945 }, // Navy Commando
    { c1: '#4d5c2b', c2: '#333d1b', c3: '#6e7540', vest: 0x4a3525, helm: 0x3a471f, pack: 0x3d2c1e }, // Ranger Olive
    { c1: '#38403e', c2: '#232927', c3: '#575e5c', vest: 0x6b2814, helm: 0x2b302f, pack: 0x3b170b }  // Mercenary Red
  ];

  const PLAYER_DRESS = {
    c1: '#495e2f', c2: '#2a381b', c3: '#6e8048',
    vest: 0x7d6d4f, helm: 0x23282e, pack: 0x343a40
  };

  // Shared Materials
  const sharedSkinM   = new THREE.MeshStandardMaterial({ color: 0xdfa67b, roughness: 0.65 });
  const sharedGloveM  = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 });
  const sharedBootM   = new THREE.MeshStandardMaterial({ color: 0x171514, roughness: 0.9 });
  const sharedPadM    = new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.6, metalness: 0.2 });
  const sharedGunM    = new THREE.MeshStandardMaterial({ color: 0x181f29, roughness: 0.35, metalness: 0.72 });
  const sharedGunAccM = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.45, metalness: 0.6 });
  const sharedVisorM  = new THREE.MeshStandardMaterial({ color: 0x090f1a, roughness: 0.12, metalness: 0.92 });
  const sharedFlashM  = new THREE.MeshBasicMaterial({ color: 0xfef08a });

  // Shared Geometries (High-detail tactical silhouette, low poly count for 60fps mobile)
  const gPelvis   = new THREE.BoxGeometry(0.58, 0.24, 0.34);
  const gBelt     = new THREE.BoxGeometry(0.64, 0.09, 0.40);
  const gTorso    = new THREE.CylinderGeometry(0.32, 0.27, 0.72, 10);
  const gVest     = new THREE.BoxGeometry(0.66, 0.56, 0.44);
  const gPouch    = new THREE.BoxGeometry(0.14, 0.20, 0.10);
  const gPack     = new THREE.BoxGeometry(0.46, 0.58, 0.26);
  const gPackTop  = new THREE.BoxGeometry(0.48, 0.14, 0.28);
  const gAntenna  = new THREE.CylinderGeometry(0.012, 0.018, 0.65, 5);
  const gNeck     = new THREE.CylinderGeometry(0.11, 0.13, 0.14, 8);
  const gHead     = new THREE.SphereGeometry(0.21, 12, 10);
  const gHelm     = new THREE.SphereGeometry(0.255, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58);
  const gNvgMount = new THREE.BoxGeometry(0.10, 0.08, 0.08);
  const gVisor    = new THREE.BoxGeometry(0.34, 0.10, 0.14);

  const gShoulder = new THREE.SphereGeometry(0.135, 8, 8);
  const gUpperArm = new THREE.CylinderGeometry(0.105, 0.09, 0.36, 8);
  const gForeArm  = new THREE.CylinderGeometry(0.088, 0.075, 0.34, 8);
  const gHand     = new THREE.SphereGeometry(0.075, 7, 7);

  const gThigh    = new THREE.CylinderGeometry(0.135, 0.11, 0.44, 8);
  const gKneePad  = new THREE.BoxGeometry(0.16, 0.14, 0.16);
  const gShin     = new THREE.CylinderGeometry(0.105, 0.09, 0.40, 8);
  const gBoot     = new THREE.BoxGeometry(0.19, 0.18, 0.32);

  // Modern Scoped Rifle Geometries
  const gRifleRec    = new THREE.BoxGeometry(0.09, 0.14, 0.54);
  const gRifleStock  = new THREE.BoxGeometry(0.07, 0.13, 0.26);
  const gRifleGuard  = new THREE.BoxGeometry(0.08, 0.09, 0.32);
  const gRifleBarrel = new THREE.CylinderGeometry(0.02, 0.022, 0.42, 7);
  const gRifleMag    = new THREE.BoxGeometry(0.06, 0.22, 0.09);
  const gRifleScope  = new THREE.CylinderGeometry(0.032, 0.036, 0.22, 8);
  const gFlash       = new THREE.SphereGeometry(0.16, 6, 6);

  function buildModernRifle() {
    const gun = new THREE.Group();
    const rec = new THREE.Mesh(gRifleRec, sharedGunM);
    const stock = new THREE.Mesh(gRifleStock, sharedGunAccM);
    stock.position.set(0, -0.02, -0.34);
    const guard = new THREE.Mesh(gRifleGuard, sharedGunAccM);
    guard.position.set(0, 0.01, 0.36);
    const barrel = new THREE.Mesh(gRifleBarrel, sharedGunM);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, 0.62);
    const mag = new THREE.Mesh(gRifleMag, sharedGunAccM);
    mag.position.set(0, -0.15, 0.12);
    mag.rotation.x = 0.22;
    const scope = new THREE.Mesh(gRifleScope, sharedGunAccM);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.11, 0.02);
    const flash = new THREE.Mesh(gFlash, sharedFlashM);
    flash.position.set(0, 0.02, 0.88);
    flash.visible = false;

    gun.add(rec, stock, guard, barrel, mag, scope, flash);
    return { gun, flash };
  }

  function createArticulatedSoldier(dress, isPlayer, labelText) {
    const root = new THREE.Group();
    const camoTex = makeCamoTex(dress.c1, dress.c2, dress.c3);
    const camoM = new THREE.MeshStandardMaterial({ map: camoTex, roughness: 0.78 });
    const vestM = new THREE.MeshStandardMaterial({ color: dress.vest, roughness: 0.72 });
    const helmM = new THREE.MeshStandardMaterial({ color: dress.helm, roughness: 0.45, metalness: 0.18 });
    const packM = new THREE.MeshStandardMaterial({ color: dress.pack, roughness: 0.82 });

    const body = new THREE.Group();
    root.add(body);

    // Pelvis & Tactical Belt
    const pelvis = new THREE.Mesh(gPelvis, camoM); pelvis.position.y = 1.00; body.add(pelvis);
    const belt = new THREE.Mesh(gBelt, sharedBootM); belt.position.y = 1.13; body.add(belt);

    // Torso & Plate-Carrier Tactical Vest
    const torso = new THREE.Mesh(gTorso, camoM); torso.position.y = 1.48; body.add(torso);
    const vest = new THREE.Mesh(gVest, vestM); vest.position.y = 1.50; body.add(vest);

    // 3 Front Magazine Pouches
    for (let p = -1; p <= 1; p++) {
      const pouch = new THREE.Mesh(gPouch, sharedPadM);
      pouch.position.set(p * 0.17, 1.38, 0.24);
      body.add(pouch);
    }

    // Tactical Backpack + Flap + Radio Antenna
    const pack = new THREE.Mesh(gPack, packM); pack.position.set(0, 1.50, -0.32); body.add(pack);
    const packTop = new THREE.Mesh(gPackTop, vestM); packTop.position.set(0, 1.78, -0.32); body.add(packTop);
    const ant = new THREE.Mesh(gAntenna, sharedGunM); ant.position.set(-0.18, 2.05, -0.32); body.add(ant);

    // Neck, Head, Tactical Helmet, NVG Mount & Glossy Visor
    const neck = new THREE.Mesh(gNeck, sharedSkinM); neck.position.y = 1.90; body.add(neck);
    const head = new THREE.Mesh(gHead, sharedSkinM); head.position.y = 2.08; body.add(head);
    const helm = new THREE.Mesh(gHelm, helmM); helm.position.y = 2.12; body.add(helm);
    const nvg = new THREE.Mesh(gNvgMount, sharedPadM); nvg.position.set(0, 2.27, 0.21); body.add(nvg);
    const visor = new THREE.Mesh(gVisor, sharedVisorM); visor.position.set(0, 2.12, 0.17); body.add(visor);

    // Articulated Legs with Knee Pads & Combat Boots
    function makeLeg(side) {
      const hip = new THREE.Group();
      hip.position.set(side * 0.18, 0.94, 0);
      const thigh = new THREE.Mesh(gThigh, camoM); thigh.position.y = -0.22; hip.add(thigh);
      const knee = new THREE.Mesh(gKneePad, sharedPadM); knee.position.set(0, -0.45, 0.06); hip.add(knee);
      const shin = new THREE.Mesh(gShin, camoM); shin.position.y = -0.65; hip.add(shin);
      const boot = new THREE.Mesh(gBoot, sharedBootM); boot.position.set(0, -0.86, 0.05); hip.add(boot);
      body.add(hip);
      return hip;
    }
    const leftLeg = makeLeg(-1), rightLeg = makeLeg(1);

    // Articulated Arms with Rounded Shoulder Pads & Gloves
    function makeArm(side) {
      const sh = new THREE.Group();
      sh.position.set(side * 0.42, 1.76, 0);
      const pad = new THREE.Mesh(gShoulder, vestM); sh.add(pad);
      const upper = new THREE.Mesh(gUpperArm, camoM); upper.position.y = -0.20; sh.add(upper);
      const fore = new THREE.Mesh(gForeArm, camoM);
      fore.position.set(0, -0.44, 0.16); fore.rotation.x = -0.78; sh.add(fore);
      const hand = new THREE.Mesh(gHand, sharedGloveM);
      hand.position.set(0, -0.54, 0.30); sh.add(hand);
      body.add(sh);
      return sh;
    }
    const leftArm = makeArm(-1), rightArm = makeArm(1);

    // Modern Rifle attached to Right Arm
    const { gun, flash } = buildModernRifle();
    gun.position.set(-0.16, -0.50, 0.42);
    rightArm.add(gun);

    // Player Parachute
    let chute = null;
    if (isPlayer) {
      chute = new THREE.Mesh(
        new THREE.SphereGeometry(2.6, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
        new THREE.MeshStandardMaterial({ color: 0xf97316, side: THREE.DoubleSide })
      );
      chute.position.y = 4.6;
      chute.visible = false;
      root.add(chute);
    }

    // Bot Name & HP Bar Sprite
    let hpSprite = null, hpCtx = null, hpTex = null;
    if (!isPlayer && labelText) {
      const c = document.createElement('canvas'); c.width = 256; c.height = 68;
      hpCtx = c.getContext('2d'); hpTex = new THREE.CanvasTexture(c);
      hpSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: hpTex, transparent: true }));
      hpSprite.scale.set(3.4, 0.9, 1); hpSprite.position.set(0, 3.05, 0); hpSprite.visible = false;
      root.add(hpSprite);
    }

    function updateBotBar(hp, healing) {
      if (!hpCtx) return;
      hpCtx.clearRect(0, 0, 256, 68);
      hpCtx.fillStyle = 'rgba(0,0,0,0.72)'; hpCtx.fillRect(14, 4, 228, 56);
      hpCtx.fillStyle = healing ? '#4ade80' : '#fde047';
      hpCtx.font = 'bold 21px "Noto Sans Devanagari", sans-serif';
      hpCtx.textAlign = 'center';
      hpCtx.fillText(healing ? `🩹 हीलिंग... (${labelText})` : labelText, 128, 28);
      hpCtx.fillStyle = '#334155'; hpCtx.fillRect(32, 40, 192, 12);
      hpCtx.fillStyle = hp > 45 ? '#22c55e' : '#ef4444';
      hpCtx.fillRect(32, 40, Math.max(0, (hp / 100) * 192), 12);
      hpTex.needsUpdate = true;
    }

    return { root, body, leftLeg, rightLeg, leftArm, rightArm, flash, chute, hpSprite, updateBotBar, animPhase: 0, flashT: 0 };
  }

  function animateSoldier(av, speed, crouching, dt) {
    if (av.flashT > 0) { av.flashT -= dt; av.flash.visible = av.flashT > 0; }
    const baseBodyY = crouching ? -0.40 : 0;
    if (speed > 0.08) {
      av.animPhase += dt * (crouching ? 7.5 : 12.5);
      const sw = Math.sin(av.animPhase) * (crouching ? 0.35 : 0.65);
      av.leftLeg.rotation.x = sw;
      av.rightLeg.rotation.x = -sw;
      av.leftArm.rotation.x = -0.52 - sw * 0.22;
      av.rightArm.rotation.x = -0.52 + sw * 0.10;
      av.body.position.y = baseBodyY + Math.abs(Math.sin(av.animPhase)) * 0.05;
    } else {
      av.leftLeg.rotation.x *= 0.85;
      av.rightLeg.rotation.x *= 0.85;
      av.leftArm.rotation.x = -0.52;
      av.rightArm.rotation.x = -0.52;
      av.body.position.y = baseBodyY;
    }
  }

  function createFpvGun() {
    const g = new THREE.Group();
    const fRec = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.14, 0.52), sharedGunM);
    const fScope = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.22, 8), sharedGunAccM);
    fScope.rotation.x = Math.PI / 2; fScope.position.set(0, 0.11, -0.02);
    const fBar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.48, 8), sharedGunM);
    fBar.rotation.x = Math.PI / 2; fBar.position.set(0, 0.03, -0.46);
    const fHand = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.10, 0.22), sharedGloveM);
    fHand.position.set(-0.02, -0.09, 0.08);
    const fSleeve = new THREE.Mesh(
      new THREE.BoxGeometry(0.13, 0.12, 0.32),
      new THREE.MeshStandardMaterial({ map: makeCamoTex(PLAYER_DRESS.c1, PLAYER_DRESS.c2, PLAYER_DRESS.c3), roughness: 0.8 })
    );
    fSleeve.position.set(-0.02, -0.10, 0.32);
    const fFlash = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 6), sharedFlashM);
    fFlash.position.set(0, 0.03, -0.74); fFlash.visible = false;

    g.add(fRec, fScope, fBar, fHand, fSleeve, fFlash);
    g.position.set(0.28, -0.24, -0.42);
    g.userData.flash = fFlash;
    g.visible = false;
    return g;
  }

  window.PlayerModels = {
    BOT_DRESSES,
    PLAYER_DRESS,
    createArticulatedSoldier,
    animateSoldier,
    createFpvGun
  };
})();
