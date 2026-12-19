(function () {
  'use strict';

  const MAP_SIZE = 900;
  const HALF = MAP_SIZE / 2;
  const BALUMAMA_BHAVAN = { x: -24, z: 26 };
  const KARAK_HOSPITAL = { x: 262, z: -8 };

  const VILLAGES = [
    { id: 'pachal',        name: 'पाचल',        x: 0,    z: 0,    houses: 7 },
    { id: 'talwade',       name: 'तळवडे',       x: -280, z: 30,   houses: 5 },
    { id: 'tamhane',       name: 'ताम्हाणे',     x: -180, z: -140, houses: 6 },
    { id: 'ajivali',       name: 'अजिवली',      x: 170,  z: -150, houses: 6 },
    { id: 'milad',         name: 'मिंलद',        x: 280,  z: 20,   houses: 6 },
    { id: 'kajirda',       name: 'काजिर्डा',     x: -120, z: 175,  houses: 5 },
    { id: 'kolamb',        name: 'कोळंब',       x: 150,  z: 185,  houses: 5 },
    { id: 'walwad',        name: 'वाळवड',       x: -320, z: -240, houses: 5 },
    { id: 'mur',           name: 'मूर',          x: 310,  z: -230, houses: 5 },
    { id: 'karak',         name: 'करक',         x: -40,  z: -295, houses: 5 },
    { id: 'pangri_khurd',  name: 'पांगरी खुर्द',  x: 85,   z: -310, houses: 4 },
    { id: 'karavali',      name: 'कारवली',      x: -330, z: 210,  houses: 5 },
    { id: 'yerdav',        name: 'येरडव',       x: 325,  z: 220,  houses: 5 },
    { id: 'kondge',        name: 'कोंडगे',       x: -15,  z: 315,  houses: 5 },
    { id: 'kurang',        name: 'कुरंग',       x: -205, z: 315,  houses: 4 },
    { id: 'ringne',        name: 'रिंगणे',      x: 200,  z: 320,  houses: 4 },
    { id: 'parule',        name: 'परुळे',       x: -20,  z: -145, houses: 5 },
    { id: 'ozar',          name: 'ओझर',        x: 115,  z: 45,   houses: 5 },
    { id: 'kolwankhadi',   name: 'कोळवणखडी',   x: -125, z: -20,  houses: 5 },
    { id: 'jharye',        name: 'झर्ये',        x: 30,   z: 155,  houses: 5 }
  ];

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const mapRand = mulberry32(20261218);

  function sstep(e0, e1, x) {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  }

  function getRawTerrainHeight(x, z) {
    let h = 14.0;
    h += Math.sin(x * 0.0085) * Math.cos(z * 0.0085) * 10.5;
    h += Math.sin(x * 0.019 + 1.1) * Math.sin(z * 0.017 + 0.5) * 4.8;
    h += Math.cos((x + z) * 0.006) * 4.0;
    const r = Math.hypot(x, z);
    if (r > 340) h += sstep(340, 470, r) * 16.0;
    return Math.max(5.5, h);
  }

  const ROAD_DEFS = [
    { isMain: true,  hw: 5.2, pts: [[-320,-240],[-180,-140],[-20,-145],[170,-150],[310,-230]] },
    { isMain: true,  hw: 5.2, pts: [[-280,30],[-125,-20],[0,0],[115,45],[280,20]] },
    { isMain: true,  hw: 5.2, pts: [[-330,210],[-120,175],[30,155],[150,185],[325,220]] },
    { isMain: true,  hw: 5.2, pts: [[-40,-295],[-20,-145],[0,0],[30,155],[-15,315]] },
    { isMain: false, hw: 3.4, pts: [[-40,-295],[85,-310],[170,-150]] },
    { isMain: false, hw: 3.4, pts: [[-320,-240],[-280,30],[-330,210],[-205,315],[-15,315],[200,320],[325,220],[280,20],[310,-230]] },
    { isMain: false, hw: 3.4, pts: [[-180,-140],[-125,-20],[-120,175],[-205,315]] },
    { isMain: false, hw: 3.4, pts: [[170,-150],[115,45],[150,185],[200,320]] }
  ];

  function sampleAndSmoothRoad(road, spacing) {
    const out = [];
    for (let i = 0; i < road.pts.length - 1; i++) {
      const ax = road.pts[i][0], az = road.pts[i][1];
      const bx = road.pts[i + 1][0], bz = road.pts[i + 1][1];
      const len = Math.hypot(bx - ax, bz - az);
      const steps = Math.max(2, Math.ceil(len / spacing));
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        out.push({ x, z, y: getRawTerrainHeight(x, z) });
      }
    }
    const last = road.pts[road.pts.length - 1];
    out.push({ x: last[0], z: last[1], y: getRawTerrainHeight(last[0], last[1]) });
    for (let p = 0; p < 4; p++) {
      const ny = out.map(pt => pt.y);
      for (let i = 1; i < out.length - 1; i++) ny[i] = out[i - 1].y * 0.25 + out[i].y * 0.5 + out[i + 1].y * 0.25;
      for (let i = 0; i < out.length; i++) out[i].y = ny[i];
    }
    return out;
  }

  const ROAD_SAMPLES = ROAD_DEFS.map(r => ({ isMain: r.isMain, hw: r.hw, pts: sampleAndSmoothRoad(r, 3.5) }));
  const ROAD_SEGS = [];
  ROAD_SAMPLES.forEach(r => {
    for (let i = 0; i < r.pts.length - 1; i++) {
      const a = r.pts[i], b = r.pts[i + 1];
      ROAD_SEGS.push({ ax: a.x, az: a.z, ay: a.y, bx: b.x, bz: b.z, by: b.y, hw: r.hw });
    }
  });

  const GRID_CELL = 30, GRID_COUNT = Math.ceil(MAP_SIZE / GRID_CELL);
  const segGrid = Array.from({ length: GRID_COUNT * GRID_COUNT }, () => []);
  ROAD_SEGS.forEach((s, idx) => {
    const pad = s.hw + 9.0;
    const minGx = Math.max(0, Math.floor((Math.min(s.ax, s.bx) - pad + HALF) / GRID_CELL));
    const maxGx = Math.min(GRID_COUNT - 1, Math.floor((Math.max(s.ax, s.bx) + pad + HALF) / GRID_CELL));
    const minGz = Math.max(0, Math.floor((Math.min(s.az, s.bz) - pad + HALF) / GRID_CELL));
    const maxGz = Math.min(GRID_COUNT - 1, Math.floor((Math.max(s.az, s.bz) + pad + HALF) / GRID_CELL));
    for (let gz = minGz; gz <= maxGz; gz++) {
      for (let gx = minGx; gx <= maxGx; gx++) segGrid[gz * GRID_COUNT + gx].push(idx);
    }
  });

  function getRoadInfo(x, z) {
    const gx = Math.max(0, Math.min(GRID_COUNT - 1, Math.floor((x + HALF) / GRID_CELL)));
    const gz = Math.max(0, Math.min(GRID_COUNT - 1, Math.floor((z + HALF) / GRID_CELL)));
    const list = segGrid[gz * GRID_COUNT + gx];
    let bestD = Infinity, bestHW = 3.4, bestY = 0;
    for (let i = 0; i < list.length; i++) {
      const s = ROAD_SEGS[list[i]];
      const dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz;
      const t = l2 > 1e-6 ? Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / l2)) : 0;
      const d = Math.hypot(x - (s.ax + t * dx), z - (s.az + t * dz));
      if (d < bestD) { bestD = d; bestHW = s.hw; bestY = s.ay + t * (s.by - s.ay); }
    }
    return { dist: bestD, hw: bestHW, roadY: bestY };
  }

  function getTerrainHeight(x, z) {
    const raw = getRawTerrainHeight(x, z);
    const info = getRoadInfo(x, z);
    const inner = info.hw + 2.2, outer = info.hw + 7.5;
    if (info.dist <= outer) {
      const carved = info.roadY - 0.85;
      if (info.dist <= inner) return carved;
      const blend = sstep(inner, outer, info.dist);
      return carved * (1 - blend) + raw * blend;
    }
    return raw;
  }

  function getGroundY(x, z) {
    const th = getTerrainHeight(x, z);
    const info = getRoadInfo(x, z);
    if (info.dist <= info.hw + 0.4) return Math.max(th, info.roadY + 0.14);
    return th;
  }

  function getVillageAt(x, z) {
    let best = VILLAGES[0], bd = Infinity;
    for (let i = 0; i < VILLAGES.length; i++) {
      const d = (x - VILLAGES[i].x) ** 2 + (z - VILLAGES[i].z) ** 2;
      if (d < bd) { bd = d; best = VILLAGES[i]; }
    }
    return best;
  }

  const INDOOR_ZONES = [], HOUSES = [], AABB_COLLIDERS = [], TREE_COLLIDERS = [];

  function addBoxCollider(cx, cz, hw, hd) {
    AABB_COLLIDERS.push({ minX: cx - hw, maxX: cx + hw, minZ: cz - hd, maxZ: cz + hd });
  }

  function resolveCollisions(x, z, radius) {
    let rx = Math.max(-HALF + 14, Math.min(HALF - 14, x));
    let rz = Math.max(-HALF + 14, Math.min(HALF - 14, z));
    for (let i = 0; i < AABB_COLLIDERS.length; i++) {
      const b = AABB_COLLIDERS[i];
      if (rx + radius < b.minX || rx - radius > b.maxX || rz + radius < b.minZ || rz - radius > b.maxZ) continue;
      const nearX = Math.max(b.minX, Math.min(rx, b.maxX));
      const nearZ = Math.max(b.minZ, Math.min(rz, b.maxZ));
      const dx = rx - nearX, dz = rz - nearZ, d2 = dx * dx + dz * dz;
      if (d2 < radius * radius) {
        if (d2 > 1e-6) {
          const d = Math.sqrt(d2), push = radius - d;
          rx += (dx / d) * push; rz += (dz / d) * push;
        } else {
          const dl = Math.abs(rx - b.minX), dr = Math.abs(b.maxX - rx);
          const dt = Math.abs(rz - b.minZ), db = Math.abs(b.maxZ - rz);
          const m = Math.min(dl, dr, dt, db);
          if (m === dl) rx = b.minX - radius;
          else if (m === dr) rx = b.maxX + radius;
          else if (m === dt) rz = b.minZ - radius;
          else rz = b.maxZ + radius;
        }
      }
    }
    for (let i = 0; i < TREE_COLLIDERS.length; i++) {
      const t = TREE_COLLIDERS[i];
      const dx = rx - t.x, dz = rz - t.z, minD = radius + t.r, d2 = dx * dx + dz * dz;
      if (d2 < minD * minD && d2 > 1e-6) {
        const d = Math.sqrt(d2), push = minD - d;
        rx += (dx / d) * push; rz += (dz / d) * push;
      }
    }
    return { x: rx, z: rz };
  }

  function isIndoors(x, z) {
    for (let i = 0; i < INDOOR_ZONES.length; i++) {
      if (Math.hypot(x - INDOOR_ZONES[i].x, z - INDOOR_ZONES[i].z) < INDOOR_ZONES[i].r) return true;
    }
    return false;
  }

  function findNearestCover(x, z) {
    let best = null, bd = 120;
    for (let i = 0; i < INDOOR_ZONES.length; i++) {
      const d = Math.hypot(x - INDOOR_ZONES[i].x, z - INDOOR_ZONES[i].z);
      if (d < bd) { bd = d; best = INDOOR_ZONES[i]; }
    }
    return best;
  }

  function hasTerrainCover(x1, y1, z1, x2, y2, z2) {
    for (let i = 1; i < 8; i++) {
      const t = i / 8;
      if (getGroundY(x1 + (x2 - x1) * t, z1 + (z2 - z1) * t) > (y1 + (y2 - y1) * t) + 0.65) return true;
    }
    return false;
  }

  function buildWorld(scene) {
    function buildTerrainTex() {
      const sz = 512, c = document.createElement('canvas'); c.width = sz; c.height = sz;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#3d853a'; ctx.fillRect(0, 0, sz, sz);
      for (let i = 0; i < 320; i++) {
        ctx.fillStyle = ['#337231', '#489342', '#529c45', '#2d662c'][Math.floor(mapRand() * 4)];
        ctx.globalAlpha = 0.26;
        ctx.beginPath(); ctx.arc(mapRand() * sz, mapRand() * sz, 12 + mapRand() * 32, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(7, 7);
      return tex;
    }

    const terrainGeo = new THREE.PlaneGeometry(MAP_SIZE, MAP_SIZE, 160, 160);
    terrainGeo.rotateX(-Math.PI / 2);
    const posAttr = terrainGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) posAttr.setY(i, getTerrainHeight(posAttr.getX(i), posAttr.getZ(i)));
    terrainGeo.computeVertexNormals();
    scene.add(new THREE.Mesh(terrainGeo, new THREE.MeshStandardMaterial({ map: buildTerrainTex(), roughness: 0.92 })));

    function makeAsphaltTex() {
      const c = document.createElement('canvas'); c.width = 512; c.height = 512;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#252a31'; ctx.fillRect(0, 0, 512, 512);
      ctx.fillStyle = 'rgba(10,12,16,0.24)';
      ctx.fillRect(105, 0, 62, 512); ctx.fillRect(345, 0, 62, 512);
      for (let i = 0; i < 2400; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.14)';
        ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
      }
      ctx.fillStyle = '#635340'; ctx.fillRect(0, 0, 22, 512); ctx.fillRect(490, 0, 22, 512);
      ctx.fillStyle = '#f1f5f9'; ctx.fillRect(32, 0, 12, 512); ctx.fillRect(468, 0, 12, 512);
      ctx.fillStyle = '#facc15';
      for (let y = 16; y < 512; y += 96) ctx.fillRect(249, y, 14, 54);
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.ClampToEdgeWrapping; tex.wrapT = THREE.RepeatWrapping;
      return tex;
    }

    function makeVillageRoadTex() {
      const c = document.createElement('canvas'); c.width = 512; c.height = 512;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#7e6a56'; ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 2400; i++) {
        ctx.fillStyle = i % 3 === 0 ? 'rgba(194,165,135,0.22)' : 'rgba(58,42,30,0.18)';
        ctx.fillRect(Math.random() * 512, Math.random() * 512, 4, 4);
      }
      ctx.fillStyle = 'rgba(55,40,28,0.3)';
      ctx.fillRect(108, 0, 52, 512); ctx.fillRect(352, 0, 52, 512);
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.ClampToEdgeWrapping; tex.wrapT = THREE.RepeatWrapping;
      return tex;
    }

    const asphaltMat = new THREE.MeshStandardMaterial({
      map: makeAsphaltTex(), roughness: 0.84, metalness: 0.06,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4
    });
    const villageRoadMat = new THREE.MeshStandardMaterial({
      map: makeVillageRoadTex(), roughness: 0.94,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4
    });

    function buildRoadRibbon(rSample, mat) {
      const pts = rSample.pts, hw = rSample.hw, skirtW = hw + 1.4;
      const pos = [], uvs = [], idx = [];
      let dist = 0;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i], pr = pts[Math.max(0, i - 1)], nx = pts[Math.min(pts.length - 1, i + 1)];
        if (i > 0) dist += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
        const dx = nx.x - pr.x, dz = nx.z - pr.z, l = Math.hypot(dx, dz) || 1;
        const px = -dz / l, pz = dx / l;
        const v = dist / 18;
        pos.push(
          p.x + px * skirtW, p.y - 1.6,  p.z + pz * skirtW,
          p.x + px * hw,     p.y + 0.08, p.z + pz * hw,
          p.x,               p.y + 0.14, p.z,
          p.x - px * hw,     p.y + 0.08, p.z - pz * hw,
          p.x - px * skirtW, p.y - 1.6,  p.z - pz * skirtW
        );
        uvs.push(0.0, v, 0.06, v, 0.5, v, 0.94, v, 1.0, v);
        if (i < pts.length - 1) {
          const a = i * 5, b = (i + 1) * 5;
          for (let s = 0; s < 4; s++) idx.push(a + s, b + s, a + s + 1, a + s + 1, b + s, b + s + 1);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat);
      m.renderOrder = 2;
      return m;
    }
    ROAD_SAMPLES.forEach(r => scene.add(buildRoadRibbon(r, r.isMain ? asphaltMat : villageRoadMat)));

    function makeSignTex(t1, t2, bg) {
      const c = document.createElement('canvas'); c.width = 512; c.height = 140;
      const ctx = c.getContext('2d');
      ctx.fillStyle = bg || '#7f1d1d'; ctx.fillRect(0, 0, 512, 140);
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 10; ctx.strokeRect(8, 8, 496, 124);
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 34px "Noto Sans Devanagari", system-ui, sans-serif';
      ctx.fillText(t1, 256, t2 ? 50 : 70);
      if (t2) { ctx.fillStyle = '#fde047'; ctx.font = 'bold 28px "Noto Sans Devanagari", system-ui, sans-serif'; ctx.fillText(t2, 256, 98); }
      return new THREE.CanvasTexture(c);
    }

    // Balumama Bhavan
    (function () {
      const g = new THREE.Group(), y = getGroundY(BALUMAMA_BHAVAN.x, BALUMAMA_BHAVAN.z);
      g.position.set(BALUMAMA_BHAVAN.x, y, BALUMAMA_BHAVAN.z);
      const pl = new THREE.Mesh(new THREE.BoxGeometry(16, 4.5, 12), new THREE.MeshStandardMaterial({ color: 0xd6cfc2 })); pl.position.y = -2.2; g.add(pl);
      const bk = new THREE.Mesh(new THREE.BoxGeometry(14, 7.2, 0.8), new THREE.MeshStandardMaterial({ color: 0xfef3c7 })); bk.position.set(0, 3.6, -5); g.add(bk);
      const rf = new THREE.Mesh(new THREE.ConeGeometry(11.5, 4, 4), new THREE.MeshStandardMaterial({ color: 0xc2410c })); rf.rotation.y = Math.PI / 4; rf.position.set(0, 9.2, 0); g.add(rf);
      const brd = new THREE.Mesh(new THREE.BoxGeometry(11, 2.5, 0.35), new THREE.MeshBasicMaterial({ map: makeSignTex('पाचल पंचक्रोशी धनगर समाज', '( बाळूमामा भवन )') }));
      brd.position.set(0, 7.5, 5.2); g.add(brd);
      scene.add(g);
      INDOOR_ZONES.push({ x: BALUMAMA_BHAVAN.x, z: BALUMAMA_BHAVAN.z, r: 9.5 });
    })();

    // Karak Hospital
    (function () {
      const g = new THREE.Group(), y = getGroundY(KARAK_HOSPITAL.x, KARAK_HOSPITAL.z);
      g.position.set(KARAK_HOSPITAL.x, y, KARAK_HOSPITAL.z);
      const pl = new THREE.Mesh(new THREE.BoxGeometry(14, 4, 10), new THREE.MeshStandardMaterial({ color: 0xd1d5db })); pl.position.y = -2; g.add(pl);
      const bk = new THREE.Mesh(new THREE.BoxGeometry(12.5, 6.5, 0.7), new THREE.MeshStandardMaterial({ color: 0xf8fafc })); bk.position.set(0, 3.2, -4.4); g.add(bk);
      const rf = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.8, 10.2), new THREE.MeshStandardMaterial({ color: 0xdc2626 })); rf.position.set(0, 6.8, 0); g.add(rf);
      const brd = new THREE.Mesh(new THREE.BoxGeometry(9.5, 2.1, 0.3), new THREE.MeshBasicMaterial({ map: makeSignTex('करक हॉस्पिटल', 'आरोग्य केंद्र', '#b91c1c') }));
      brd.position.set(0, 8.2, 4.8); g.add(brd);
      scene.add(g);
      INDOOR_ZONES.push({ x: KARAK_HOSPITAL.x, z: KARAK_HOSPITAL.z, r: 8.5 });
    })();

    // Konkan Houses
    const hWallM = [0xfdf8ed, 0xfef3c7, 0xf1f5f9, 0xffedd5].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 }));
    const hRoofM = [0xc2410c, 0xb45309, 0x9a3412].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.78 }));
    const plinthM = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.95 });
    const gPlinth = new THREE.BoxGeometry(8.2, 5, 7.4), gBody = new THREE.BoxGeometry(7.4, 4.2, 6.6), gRoof = new THREE.ConeGeometry(6.2, 2.8, 4);

    VILLAGES.forEach(v => {
      let placed = 0, tries = 0;
      while (placed < v.houses && tries < 320) {
        tries++;
        const rad = 14 + mapRand() * 34, ang = mapRand() * Math.PI * 2;
        const hx = v.x + Math.cos(ang) * rad, hz = v.z + Math.sin(ang) * rad;
        if (Math.abs(hx) > HALF - 26 || Math.abs(hz) > HALF - 26) continue;
        const ri = getRoadInfo(hx, hz);
        if (ri.dist < ri.hw + 8.5) continue;
        if (Math.hypot(hx - BALUMAMA_BHAVAN.x, hz - BALUMAMA_BHAVAN.z) < 22) continue;
        if (Math.hypot(hx - KARAK_HOSPITAL.x, hz - KARAK_HOSPITAL.z) < 18) continue;
        if (HOUSES.some(h => Math.hypot(hx - h.x, hz - h.z) < 12.5)) continue;
        const y = getGroundY(hx, hz);
        const g = new THREE.Group(); g.position.set(hx, y, hz);
        const pl = new THREE.Mesh(gPlinth, plinthM); pl.position.y = -2.3; g.add(pl);
        const bd = new THREE.Mesh(gBody, hWallM[placed % 4]); bd.position.y = 2.3; g.add(bd);
        const rf = new THREE.Mesh(gRoof, hRoofM[placed % 3]); rf.rotation.y = Math.PI / 4; rf.position.y = 5.75; g.add(rf);
        scene.add(g);
        addBoxCollider(hx, hz, 3.85, 3.45);
        HOUSES.push({ x: hx, y, z: hz, village: v.name });
        INDOOR_ZONES.push({ x: hx, z: hz, r: 7.5 });
        placed++;
      }
    });

    // Instanced Konkan Trees
    const treeN = 320;
    const trGeo = new THREE.CylinderGeometry(0.42, 0.65, 6.2, 6); trGeo.translate(0, 3.1, 0);
    const crGeo = new THREE.IcosahedronGeometry(3.6, 1); crGeo.translate(0, 7.6, 0);
    const trInst = new THREE.InstancedMesh(trGeo, new THREE.MeshStandardMaterial({ color: 0x5c3a21 }), treeN);
    const crInst = new THREE.InstancedMesh(crGeo, new THREE.MeshStandardMaterial({ color: 0x2a7531 }), treeN);
    const dm = new THREE.Object3D();
    let tC = 0, tTry = 0;
    while (tC < treeN && tTry < 2600) {
      tTry++;
      const tx = (mapRand() - 0.5) * (MAP_SIZE - 30), tz = (mapRand() - 0.5) * (MAP_SIZE - 30);
      const ri = getRoadInfo(tx, tz);
      if (ri.dist < ri.hw + 7.5) continue;
      if (HOUSES.some(h => Math.hypot(tx - h.x, tz - h.z) < 9.5)) continue;
      const ty = getGroundY(tx, tz), s = 0.78 + mapRand() * 0.55;
      dm.position.set(tx, ty - 0.4, tz); dm.rotation.set(0, mapRand() * 6.28, 0); dm.scale.set(s, s, s); dm.updateMatrix();
      trInst.setMatrixAt(tC, dm.matrix); crInst.setMatrixAt(tC, dm.matrix);
      TREE_COLLIDERS.push({ x: tx, z: tz, r: 0.72 * s });
      tC++;
    }
    trInst.count = crInst.count = tC;
    scene.add(trInst, crInst);
  }

  // Minimap & Full-Screen Strategic Map Renderer
  function drawMapCanvas(canvas, showNames, state) {
    const { player, zone, redZone, LOOT, BOTS } = state;
    const ctx = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
    const tx = x => ((x + HALF) / MAP_SIZE) * W, ty = z => ((z + HALF) / MAP_SIZE) * H;
    ctx.fillStyle = '#14301c'; ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = showNames ? 2.4 : 1.1;
    ROAD_DEFS.forEach(r => {
      ctx.beginPath();
      r.pts.forEach((pt, i) => i ? ctx.lineTo(tx(pt[0]), ty(pt[1])) : ctx.moveTo(tx(pt[0]), ty(pt[1])));
      ctx.stroke();
    });

    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(tx(zone.cx), ty(zone.cz), (zone.r / MAP_SIZE) * W, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.arc(tx(zone.tx), ty(zone.tz), (zone.tr / MAP_SIZE) * W, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);

    if (redZone.active) {
      ctx.fillStyle = 'rgba(239,68,68,0.35)';
      ctx.beginPath(); ctx.arc(tx(redZone.x), ty(redZone.z), (redZone.r / MAP_SIZE) * W, 0, Math.PI * 2); ctx.fill();
    }

    for (let i = 0; i < LOOT.length; i++) {
      const it = LOOT[i]; if (it.taken) continue;
      if (!showNames && Math.hypot(it.x - player.x, it.z - player.z) > 190) continue;
      const lx = tx(it.x), ly = ty(it.z);
      if (it.isDeath) {
        ctx.fillStyle = '#34d399'; ctx.fillRect(lx - 3, ly - 3, 6, 6);
        ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1; ctx.strokeRect(lx - 3, ly - 3, 6, 6);
      } else {
        ctx.fillStyle = '#facc15';
        ctx.beginPath(); ctx.arc(lx, ly, showNames ? 2.5 : 2.0, 0, Math.PI * 2); ctx.fill();
      }
    }

    const pulse = (Math.sin(performance.now() * 0.008) + 1) * 0.5;
    for (let i = 0; i < BOTS.length; i++) {
      const b = BOTS[i]; if (!b.alive) continue;
      const d = Math.hypot(b.x - player.x, b.z - player.z);
      if (!showNames && d > 210) continue;
      const bx = tx(b.x), by = ty(b.z);
      if (d < 45) {
        ctx.strokeStyle = `rgba(239,68,68,${0.9 - pulse * 0.55})`; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(bx, by, 4 + pulse * 6, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.arc(bx, by, showNames ? 4.4 : 3.2, 0, Math.PI * 2); ctx.fill();
    }

    if (showNames) {
      ctx.fillStyle = '#fef9c3'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2.6;
      ctx.font = 'bold 12px "Noto Sans Devanagari", sans-serif'; ctx.textAlign = 'center';
      VILLAGES.forEach(v => {
        ctx.strokeText(v.name, tx(v.x), ty(v.z) - 6);
        ctx.fillText(v.name, tx(v.x), ty(v.z) - 6);
      });
    }

    const px = tx(player.x), py = ty(player.z);
    const mapAngle = -player.yaw;
    ctx.save(); ctx.translate(px, py); ctx.rotate(mapAngle);
    ctx.fillStyle = 'rgba(56,189,248,0.25)';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, showNames ? 28 : 20, -Math.PI / 2 - 0.45, -Math.PI / 2 + 0.45); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#38bdf8'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6;
    const s = showNames ? 8 : 6;
    ctx.beginPath(); ctx.moveTo(0, -s * 1.35); ctx.lineTo(s * 0.9, s); ctx.lineTo(0, s * 0.4); ctx.lineTo(-s * 0.9, s); ctx.closePath();
    ctx.fill(); ctx.stroke(); ctx.restore();
  }

  window.GameMap = {
    MAP_SIZE, HALF, BALUMAMA_BHAVAN, KARAK_HOSPITAL, VILLAGES,
    HOUSES, INDOOR_ZONES,
    getRoadInfo, getTerrainHeight, getGroundY, getVillageAt,
    resolveCollisions, isIndoors, findNearestCover, hasTerrainCover,
    buildWorld, drawMapCanvas
  };
})();
