(function () {
  'use strict';

  // =========================================================================
  // 1. GOOGLE SHEETS API CONFIG, PAGE 1 & PAGE 2 FLOW, 10-DIGIT ACCOUNTS
  // =========================================================================
  const SHEET_API_URL = 'https://script.google.com/macros/s/AKfycbyOePqxa0pCJiZTTe6iP9mPik9s5ljs5VVd16BmOJyho2QcWCFXuo7pXAROP_kWxS6c/exec';

  const LS_PLAYERS_DB  = 'pachal_players_db_v1';
  const LS_LAST_MOBILE = 'pachal_last_mobile';
  const LS_LAYOUT      = 'pachal_hud_layout_v11';

  function safeGet(key, fallback) {
    try { const v = window.localStorage.getItem(key); return v !== null ? v : fallback; } catch (e) { return fallback; }
  }
  function safeSet(key, val) {
    try { window.localStorage.setItem(key, val); } catch (e) {}
  }
  function getActiveSheetUrl() {
    return (SHEET_API_URL && SHEET_API_URL.trim().startsWith('http')) ? SHEET_API_URL.trim() : '';
  }
  function cleanMobile(val) {
    let digits = String(val || '').replace(/\D/g, '');
    if (digits.length > 10) digits = digits.slice(-10);
    return digits;
  }
  function loadPlayersDB() {
    try {
      const raw = safeGet(LS_PLAYERS_DB, '');
      const parsed = raw ? JSON.parse(raw) : {};
      return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) { return {}; }
  }
  function savePlayersDB(db) {
    safeSet(LS_PLAYERS_DB, JSON.stringify(db));
  }

  const PROFILE_RANKS = [
    { name: 'सभासद',      icon: '🪪', num: '१',  minMatches: 0,   minKills: 0    },
    { name: 'सदस्य १',    icon: '🛡️', num: '२',  minMatches: 3,   minKills: 25   },
    { name: 'सदस्य २',    icon: '🔰', num: '३',  minMatches: 5,   minKills: 50   },
    { name: 'उपखजिनदार',  icon: '💠', num: '४',  minMatches: 10,  minKills: 100  },
    { name: 'खजिनदार',    icon: '👑', num: '५',  minMatches: 20,  minKills: 200  },
    { name: 'उपसचिव',     icon: '🎖️', num: '६',  minMatches: 40,  minKills: 400  },
    { name: 'कार्याध्यक्ष', icon: '⭐', num: '७',  minMatches: 80,  minKills: 800  },
    { name: 'सचिव',       icon: '🏅', num: '८',  minMatches: 160, minKills: 1600 },
    { name: 'उपाध्यक्ष',   icon: '🏆', num: '९',  minMatches: 320, minKills: 3200 },
    { name: 'अध्यक्ष',     icon: '🌟', num: '१०', minMatches: 640, minKills: 6400 }
  ];

  function computeRankIdx(matches, kills) {
    const m = Math.max(0, Number(matches) || 0);
    const k = Math.max(0, Number(kills) || 0);
    for (let i = PROFILE_RANKS.length - 1; i >= 0; i--) {
      if (m >= PROFILE_RANKS[i].minMatches && k >= PROFILE_RANKS[i].minKills) return i;
    }
    return 0;
  }

  function getRankScaling(rankIdx) {
    const r = Math.max(0, Math.min(PROFILE_RANKS.length - 1, Number(rankIdx) || 0));
    return {
      playerSpdMult: 1 + r * 0.025,
      playerRateMult: 1 - r * 0.02,
      playerDmgMult: 1 + r * 0.022,
      botSpdMult: 1 + r * 0.032,
      botFireCdMult: 1 - r * 0.04,
      botAccBonus: r * 0.02,
      botDetectBonus: r * 5.0,
      botHealDur: Math.max(1.4, 2.5 - r * 0.1)
    };
  }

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

  // Page 1 & Page 2 DOM Refs
  const lobbyPage1 = document.getElementById('lobby-page-1');
  const lobbyPage2 = document.getElementById('lobby-page-2');
  const inpMobile  = document.getElementById('inp-mobile');
  const inpName    = document.getElementById('inp-name');
  const inpVillage = document.getElementById('inp-village');
  const p1Status   = document.getElementById('p1-status');
  const acctStatus = document.getElementById('acct-status');
  const p2MobileDisplay = document.getElementById('p2-mobile-display');
  const lobbySyncChip   = document.getElementById('lobby-sync-chip');

  VILLAGES.forEach(v => {
    const opt = document.createElement('option');
    opt.value = v.name; opt.textContent = v.name;
    inpVillage.appendChild(opt);
  });

  function showLobbyPage(pageNum) {
    if (pageNum === 2) {
      lobbyPage1.classList.add('hidden');
      lobbyPage2.classList.remove('hidden');
    } else {
      lobbyPage2.classList.add('hidden');
      lobbyPage1.classList.remove('hidden');
    }
    document.getElementById('lobby-screen').scrollTop = 0;
  }

  let currentProfile = {
    mobile: '', name: '', village: VILLAGES[0].name,
    matches: 0, kills: 0, wins: 0, bestRank: 0,
    profileRank: 'सभासद', rankIdx: 0, updatedAt: ''
  };

  function toMarathiDigits(str) {
    const d = ['०','१','२','३','४','५','६','७','८','९'];
    return String(str).replace(/\d/g, ch => d[ch]);
  }

  function updateLobbyRankUI() {
    const rIdx = computeRankIdx(currentProfile.matches, currentProfile.kills);
    currentProfile.rankIdx = rIdx;
    currentProfile.profileRank = PROFILE_RANKS[rIdx].name;
    const rk = PROFILE_RANKS[rIdx];
    document.getElementById('lobby-rank-badge').textContent = `${rk.icon} प्रोफाइल रँक: ${rk.name} (${rk.num}/१०)`;
    document.getElementById('lb-matches').textContent = currentProfile.matches;
    document.getElementById('lb-kills').textContent = currentProfile.kills;
    document.getElementById('lb-wins').textContent = currentProfile.wins;
    document.getElementById('lb-best').textContent = currentProfile.bestRank > 0 ? `#${currentProfile.bestRank}` : '--';

    if (currentProfile.mobile) {
      p2MobileDisplay.textContent = `📱 ${toMarathiDigits(currentProfile.mobile)} (${currentProfile.mobile})`;
    }

    const nextRk = PROFILE_RANKS[rIdx + 1];
    const fill = document.getElementById('lobby-prog-fill');
    if (nextRk) {
      const mPct = Math.min(1, currentProfile.matches / nextRk.minMatches);
      const kPct = Math.min(1, currentProfile.kills / nextRk.minKills);
      fill.style.width = Math.round(((mPct + kPct) / 2) * 100) + '%';
      document.getElementById('lobby-next-req').textContent =
        `पुढील रँक (${nextRk.name}): मॅच ${currentProfile.matches}/${nextRk.minMatches} • किल्स ${currentProfile.kills}/${nextRk.minKills}`;
    } else {
      fill.style.width = '100%';
      document.getElementById('lobby-next-req').textContent = '🌟 सर्वोच्च अध्यक्ष पद प्राप्त!';
    }
  }

  let profileUnlocked = true;
  const btnEditInline = document.getElementById('btn-edit-profile-inline');

  function setProfileEditState(editable) {
    profileUnlocked = !!editable;
    inpName.readOnly = !profileUnlocked;
    inpVillage.disabled = false;
    inpName.style.opacity = profileUnlocked ? '1' : '0.88';
    inpVillage.style.opacity = '1';
    if (profileUnlocked) inpName.focus();
  }

  if (btnEditInline) {
    btnEditInline.addEventListener('click', () => {
      setProfileEditState(!profileUnlocked);
      acctStatus.className = 'acct-status new';
      acctStatus.textContent = profileUnlocked
        ? '✏️ नाव आणि गाव बदलता येईल; नंतर खेळ सुरू करा दाबा.'
        : '🔒 नाव व गाव लॉक केले आहे.';
    });
  }

  function applyAccountToLobby(rec, isExisting) {
    currentProfile = {
      mobile: rec.mobile,
      name: rec.name || '',
      village: rec.village || VILLAGES[0].name,
      matches: Math.max(0, Number(rec.matches) || 0),
      kills: Math.max(0, Number(rec.kills) || 0),
      wins: Math.max(0, Number(rec.wins) || 0),
      bestRank: Math.max(0, Number(rec.bestRank) || 0),
      updatedAt: rec.updatedAt || ''
    };
    currentProfile.rankIdx = computeRankIdx(currentProfile.matches, currentProfile.kills);
    currentProfile.profileRank = PROFILE_RANKS[currentProfile.rankIdx].name;

    inpName.value = currentProfile.name;
    if (VILLAGES.some(v => v.name === currentProfile.village)) {
      inpVillage.value = currentProfile.village;
    }

    safeSet(LS_LAST_MOBILE, currentProfile.mobile);
    updateLobbyRankUI();

    if (isExisting) {
      acctStatus.className = 'acct-status found';
      acctStatus.textContent = '✅ जुने खाते सापडले! जुने स्टॅट्स व रँक पुन्हा उघडले.';
      setProfileEditState(false);
    } else {
      acctStatus.className = 'acct-status new';
      acctStatus.textContent = '🆕 नवीन खाते — कृपया तुमचे नाव आणि गाव निवडा.';
      setProfileEditState(true);
    }
  }

  function parseDateNum(str) {
    const t = Date.parse(str || '');
    return isNaN(t) ? 0 : t;
  }

  async function lookupAccountByMobile(mobileRaw) {
    const mobile = cleanMobile(mobileRaw);
    inpMobile.value = mobile;
    if (mobile.length !== 10) {
      p1Status.className = 'acct-status warn';
      p1Status.textContent = '⚠️ कृपया अचूक १०-अंकी मोबाईल नंबर टाका.';
      inpMobile.focus();
      return;
    }

    p1Status.className = 'acct-status new';
    p1Status.textContent = '⏳ Google Sheet वर खाते तपासत आहे...';

    const db = loadPlayersDB();
    const localRec = db[mobile] || null;
    if (localRec) {
      applyAccountToLobby(localRec, true);
    } else {
      applyAccountToLobby({
        mobile, name: '', village: VILLAGES[0].name,
        matches: 0, kills: 0, wins: 0, bestRank: 0, updatedAt: ''
      }, false);
    }

    p1Status.style.display = 'none';
    showLobbyPage(2);

    const url = getActiveSheetUrl();
    if (!url) {
      lobbySyncChip.textContent = '💾 डिव्हाइस स्टोरेजशी जोडलेले';
      return;
    }

    try {
      lobbySyncChip.textContent = '⏳ Google Sheet सिंक होत आहे...';
      const resp = await fetch(`${url}?action=get&mobile=${encodeURIComponent(mobile)}`, { method: 'GET' });
      const data = await resp.json();
      if (data && data.ok && data.found && data.player) {
        const rem = data.player;
        const chooseRemote = !localRec ||
          (Number(rem.matches) || 0) > (Number(localRec.matches) || 0) ||
          ((Number(rem.matches) || 0) === (Number(localRec.matches) || 0) && parseDateNum(rem.updatedAt) >= parseDateNum(localRec.updatedAt));
        if (chooseRemote) {
          const merged = {
            mobile,
            name: rem.name || (localRec ? localRec.name : ''),
            village: rem.village || (localRec ? localRec.village : VILLAGES[0].name),
            matches: Math.max(0, Number(rem.matches) || 0),
            kills: Math.max(0, Number(rem.kills) || 0),
            wins: Math.max(0, Number(rem.wins) || 0),
            bestRank: Math.max(0, Number(rem.bestRank) || 0),
            updatedAt: rem.updatedAt || new Date().toISOString()
          };
          merged.profileRank = PROFILE_RANKS[computeRankIdx(merged.matches, merged.kills)].name;
          db[mobile] = merged;
          savePlayersDB(db);
          applyAccountToLobby(merged, true);
        }
        lobbySyncChip.textContent = '✅ Google Sheet खात्याशी जोडलेले';
      } else {
        lobbySyncChip.textContent = '✅ Google Sheet सिंक तयार';
      }
    } catch (e) {
      lobbySyncChip.textContent = '💾 डिव्हाइसवरून लोड झाले (शीट ऑफलाइन)';
    }
  }

  async function persistAccount(isEnd, won, matchKills, rankAchieved) {
    const mobile = cleanMobile(inpMobile.value || currentProfile.mobile);
    if (mobile.length !== 10) return '💾 डिव्हाइसवर सेव्ह झाले';

    currentProfile.mobile = mobile;
    currentProfile.name = inpName.value.trim() || currentProfile.name || 'खेळाडू';
    currentProfile.village = inpVillage.value || currentProfile.village || VILLAGES[0].name;

    if (isEnd) {
      currentProfile.matches += 1;
      if (won) currentProfile.wins += 1;
      currentProfile.kills = Math.max(0, (Number(currentProfile.kills) || 0) + matchKills - (won ? 0 : 1));
      if (rankAchieved > 0) {
        currentProfile.bestRank = currentProfile.bestRank > 0
          ? Math.min(currentProfile.bestRank, rankAchieved)
          : rankAchieved;
      }
    }

    currentProfile.rankIdx = computeRankIdx(currentProfile.matches, currentProfile.kills);
    currentProfile.profileRank = PROFILE_RANKS[currentProfile.rankIdx].name;
    currentProfile.updatedAt = new Date().toISOString();

    const db = loadPlayersDB();
    db[mobile] = {
      mobile: currentProfile.mobile,
      name: currentProfile.name,
      village: currentProfile.village,
      matches: currentProfile.matches,
      kills: currentProfile.kills,
      wins: currentProfile.wins,
      bestRank: currentProfile.bestRank,
      profileRank: currentProfile.profileRank,
      updatedAt: currentProfile.updatedAt
    };
    savePlayersDB(db);
    safeSet(LS_LAST_MOBILE, mobile);
    updateLobbyRankUI();

    let syncStatus = '💾 डिव्हाइसवर सेव्ह झाले';
    const url = getActiveSheetUrl();
    if (url) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(db[mobile])
        });
        const j = await res.json();
        if (j && j.ok) syncStatus = '☁️ शीटवर सेव्ह झाले';
      } catch (e) {
        syncStatus = '💾 डिव्हाइसवर सेव्ह झाले (शीट ऑफलाइन)';
      }
    }
    return syncStatus;
  }

  const savedLastMob = cleanMobile(safeGet(LS_LAST_MOBILE, ''));
  if (savedLastMob.length === 10) inpMobile.value = savedLastMob;

  inpMobile.addEventListener('input', () => {
    const cleaned = cleanMobile(inpMobile.value);
    if (inpMobile.value !== cleaned) inpMobile.value = cleaned;
    if (cleaned.length < 10) p1Status.style.display = 'none';
  });
  inpMobile.addEventListener('keydown', e => {
    if (e.key === 'Enter') lookupAccountByMobile(inpMobile.value);
  });
  document.getElementById('btn-lookup').onclick = () => lookupAccountByMobile(inpMobile.value);

  document.getElementById('btn-switch-acct').onclick = () => {
    inpMobile.value = '';
    inpName.value = '';
    p1Status.style.display = 'none';
    acctStatus.style.display = 'none';
    currentProfile = {
      mobile: '', name: '', village: VILLAGES[0].name,
      matches: 0, kills: 0, wins: 0, bestRank: 0, profileRank: 'सभासद', rankIdx: 0, updatedAt: ''
    };
    updateLobbyRankUI();
    setProfileEditState(true);
    showLobbyPage(1);
    inpMobile.focus();
  };

  // Leaderboard Modal
  const lbModal = document.getElementById('leaderboard-modal');
  async function openLeaderboard() {
    lbModal.style.display = 'flex';
    const tbody = document.getElementById('lb-tbody');
    const note = document.getElementById('lb-source-note');
    tbody.innerHTML = '';
    note.textContent = '⏳ लीडरबोर्ड लोड होत आहे...';

    let rows = [];
    const url = getActiveSheetUrl();
    let usedSheet = false;
    if (url) {
      try {
        const res = await fetch(`${url}?action=leaderboard`);
        const data = await res.json();
        if (data && data.ok && Array.isArray(data.leaderboard)) {
          rows = data.leaderboard;
          usedSheet = true;
        }
      } catch (e) {}
    }
    if (!usedSheet) {
      const db = loadPlayersDB();
      rows = Object.values(db).sort((a, b) =>
        ((b.kills || 0) - (a.kills || 0)) ||
        ((b.wins || 0) - (a.wins || 0)) ||
        ((b.matches || 0) - (a.matches || 0))
      ).slice(0, 20);
    }

    note.textContent = usedSheet ? '☁️ Google Sheet लाइव्ह रँकिंग' : '💾 या डिव्हाइसवरील खेळाडू रँकिंग';
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#94a3b8;padding:14px;">अजून कोणतीही नोंद नाही</td></tr>';
      return;
    }
    rows.forEach((p, idx) => {
      const tr = document.createElement('tr');
      const rName = p.profileRank || PROFILE_RANKS[computeRankIdx(p.matches, p.kills)].name;
      tr.innerHTML = `<td><b>${idx + 1}</b></td><td>${p.name || 'खेळाडू'}<br><span style="font-size:10px;color:#94a3b8;">${p.village || ''}</span></td><td>${rName}</td><td style="color:#fde047;font-weight:900;">${p.kills || 0}</td><td>${p.wins || 0}</td><td>${p.matches || 0}</td>`;
      tbody.appendChild(tr);
    });
  }
  document.getElementById('btn-open-leaderboard-1').onclick = openLeaderboard;
  document.getElementById('btn-open-leaderboard-2').onclick = openLeaderboard;
  document.getElementById('btn-close-leaderboard').onclick = () => { lbModal.style.display = 'none'; };

  // Verify Three.js & PlayerModels loaded cleanly
  if (typeof window.THREE === 'undefined' || !window.PlayerModels) {
    const errBox = document.getElementById('engine-error');
    errBox.style.display = 'block';
    errBox.textContent = '⚠️ 3D इंजिन लोड होऊ शकले नाही. कृपया इंटरनेट तपासा आणि रिफ्रेश करा.';
    return;
  }
  const { BOT_DRESSES, PLAYER_DRESS, createArticulatedSoldier, animateSoldier, createFpvGun } = window.PlayerModels;

  // =========================================================================
  // 2. WEB AUDIO SFX ENGINE
  // =========================================================================
  let soundOn = true, audioCtx = null;
  function initAudio() {
    try {
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) audioCtx = new AC();
      }
      if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    } catch (e) {}
  }
  function playTone(freq, dur, type = 'sawtooth', vol = 0.1) {
    if (!soundOn || !audioCtx) return;
    try {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, audioCtx.currentTime);
      o.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.25), audioCtx.currentTime + dur);
      g.gain.setValueAtTime(vol, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(); o.stop(audioCtx.currentTime + dur);
    } catch (e) {}
  }
  function playShot(heavy) { playTone(heavy ? 135 : 260, heavy ? 0.13 : 0.08, 'sawtooth', heavy ? 0.16 : 0.11); }
  function playBoom() { playTone(82, 0.45, 'triangle', 0.2); }
  function playHit() { playTone(780, 0.06, 'sine', 0.12); }
  function playLoot() { playTone(620, 0.1, 'sine', 0.1); }
  function playVictoryChime() {
    playTone(523, 0.16, 'triangle', 0.14);
    setTimeout(() => playTone(659, 0.16, 'triangle', 0.14), 140);
    setTimeout(() => playTone(784, 0.28, 'triangle', 0.16), 280);
  }

  // =========================================================================
  // 3. TERRAIN, ROADBED CARVING & 20 VILLAGES (900m x 900m)
  // =========================================================================
  const MAP_SIZE = 900, HALF = MAP_SIZE / 2;
  const BALUMAMA_BHAVAN = { x: -24, z: 26 };
  const KARAK_HOSPITAL = { x: 262, z: -8 };
  const BOT_NAMES = [
    'पिके', 'आपला माणूस', 'जेडी', '3G', 'लाल्या',
    'मुत्या', 'चणा', 'कलमबाई', 'ज्येष्ठ', 'थरथर्या',
    'लांड्या मालक', 'चुळ्या', 'हरभरा वकील', 'काळया', 'डिलिट कुमार',
    'राजीनामा बादशहा', 'आडगे बंधू', 'बिर्यानी थोडके', 'बारक्या', 'बाबू',
    'पांढऱ्या', 'नारू रोगी', 'हाबु', 'शारदाबाई', 'गंप्या'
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

  // =========================================================================
  // 4. THREE.JS SCENE, 160x160 TERRAIN & 5-POINT EMBANKMENT ROADS
  // =========================================================================
  let scene, camera, renderer, hemiLight, sunLight;
  try {
    const wrap = document.getElementById('game-wrap');
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x7cc6eb);
    scene.fog = new THREE.FogExp2(0x8ecbe8, 0.00105);

    camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.25, 1600);
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = false;
    wrap.appendChild(renderer.domElement);

    hemiLight = new THREE.HemisphereLight(0xdff4ff, 0x2f5e2e, 0.95);
    scene.add(hemiLight);
    sunLight = new THREE.DirectionalLight(0xfff5d6, 1.15);
    sunLight.position.set(240, 340, 180);
    scene.add(sunLight);
  } catch (err) {
    const errBox = document.getElementById('engine-error');
    errBox.style.display = 'block';
    errBox.textContent = '⚠️ WebGL सुरू करता आले नाही: ' + err.message;
    return;
  }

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

  // =========================================================================
  // 5. LANDMARKS, HOUSES, TREES & SLIDING COLLISION
  // =========================================================================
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

  // =========================================================================
  // 6. CAMERA, FPP WEAPON & WEAPONS CONFIG
  // =========================================================================
  const fpvGunGroup = createFpvGun();
  camera.add(fpvGunGroup);
  scene.add(camera);

  const CAM_MODES = ['TPP', 'TPS', 'FPP'];
  let camModeIdx = 0, fpvBobT = 0, fpvRecoil = 0;
  function updateCamViewUI() {
    const btn = document.getElementById('btnCamView');
    if (btn) btn.textContent = `👁️ ${CAM_MODES[camModeIdx]}`;
    updateScopeUI();
  }
  function cycleCamView() { camModeIdx = (camModeIdx + 1) % CAM_MODES.length; updateCamViewUI(); }

  const WEAPONS = {
    pistol: { id: 'pistol', name: 'पेस्तूल',     dmg: 18, mag: 15, reserve: 60,  rate: 0.32, range: 95,  heavy: false },
    akm:    { id: 'akm',    name: 'AKM',        dmg: 32, mag: 30, reserve: 120, rate: 0.13, range: 175, heavy: true  },
    m416:   { id: 'm416',   name: 'M416',       dmg: 28, mag: 30, reserve: 120, rate: 0.11, range: 185, heavy: false },
    awm:    { id: 'awm',    name: 'AWM स्नायपर', dmg: 85, mag: 5,  reserve: 25,  rate: 0.95, range: 320, heavy: true  },
    s12k:   { id: 's12k',   name: 'S12K शॉटगन', dmg: 52, mag: 8,  reserve: 40,  rate: 0.48, range: 55,  heavy: true  }
  };

  const safeRingMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 140, 48, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false })
  );
  scene.add(safeRingMesh);

  const redZoneMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 95, 32, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })
  );
  redZoneMesh.visible = false;
  scene.add(redZoneMesh);

  const playerAvatar = createArticulatedSoldier(PLAYER_DRESS, true);
  scene.add(playerAvatar.root);

  let gameState = 'lobby', isEvening = false, scopeLevel = 0;
  const player = {
    x: 0, y: 20, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: -0.1,
    hp: 100, armor: 0, medkits: 1, kills: 0,
    crouching: false, grounded: true, parachuting: false,
    slots: [null, null], activeSlot: 0, fireCd: 0
  };

  let BOTS = [], LOOT = [], BULLETS = [];
  const lootGroup = new THREE.Group(), bulletGroup = new THREE.Group();
  scene.add(lootGroup, bulletGroup);

  const lootBoxGeo = new THREE.BoxGeometry(1.15, 0.78, 1.15);
  const deathBeamGeo = new THREE.CylinderGeometry(0.18, 0.45, 16, 8, 1, true);
  const deathBeamMat = new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.36, side: THREE.DoubleSide, depthWrite: false });
  const lootMats = {
    med: new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.35 }),
    armor: new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.35 }),
    weapon: new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.35 }),
    awm: new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.45 }),
    death: new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0xfacc15, emissiveIntensity: 0.55 })
  };

  const ZONE_WAIT = [34, 28, 28, 28, 28, 28];
  const ZONE_SHRINK = [27, 25, 21, 17, 13, 10];
  const ZONE_RADII = [470, 300, 170, 97, 56, 34, 20];
  const zone = { cx: 0, cz: 0, r: 470, startR: 470, tx: 0, tz: 0, tr: 300, phase: 0, timer: 34, shrinking: false, shrinkElapsed: 0 };
  const redZone = { active: false, bombing: false, x: 0, z: 0, r: 60, timer: 24, bombTick: 0 };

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

  function spawnLootItem(x, z, type, weaponId, isDeath, ownerName) {
    const safePos = resolveCollisions(x, z, 0.9);
    const y = getGroundY(safePos.x, safePos.z) + 0.45;
    const g = new THREE.Group(); g.position.set(safePos.x, y, safePos.z);
    const mat = isDeath ? lootMats.death : (type === 'med' ? lootMats.med : type === 'armor' ? lootMats.armor : (weaponId === 'awm' ? lootMats.awm : lootMats.weapon));
    g.add(new THREE.Mesh(lootBoxGeo, mat));
    if (isDeath) { const beam = new THREE.Mesh(deathBeamGeo, deathBeamMat); beam.position.y = 8; g.add(beam); }
    lootGroup.add(g);
    LOOT.push({ x: safePos.x, y, z: safePos.z, type, weaponId, isDeath: !!isDeath, ownerName: ownerName || '', mesh: g, taken: false });
  }
  function dropDeathCrate(bot) { spawnLootItem(bot.x, bot.z, 'death', bot.weaponId || 'akm', true, bot.name); }

  // =========================================================================
  // 7. CUSTOMIZABLE HUD LAYOUT EDITOR
  // =========================================================================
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
  let hudLayout = JSON.parse(JSON.stringify(DEFAULT_LAYOUT));
  try {
    const saved = safeGet(LS_LAYOUT, '');
    if (saved) hudLayout = { ...DEFAULT_LAYOUT, ...JSON.parse(saved) };
  } catch (e) {}

  let isEditingLayout = false, selectedCtrlKey = null;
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

  function openLayoutEditor() {
    isEditingLayout = true;
    document.getElementById('lobby-screen').style.display = 'none';
    document.getElementById('hud').style.display = 'block';
    document.getElementById('layout-bar').style.display = 'flex';
    ctrlEls.forEach(el => el.classList.add('editing'));
    selectCtrl('fire');
  }
  function closeLayoutEditor(save) {
    if (save) safeSet(LS_LAYOUT, JSON.stringify(hudLayout));
    isEditingLayout = false;
    document.getElementById('layout-bar').style.display = 'none';
    ctrlEls.forEach(el => { el.classList.remove('editing'); el.classList.remove('selected'); });
    if (gameState === 'lobby') {
      document.getElementById('hud').style.display = 'none';
      document.getElementById('lobby-screen').style.display = 'flex';
    }
  }
  function selectCtrl(key) {
    selectedCtrlKey = key;
    ctrlEls.forEach(el => el.classList.toggle('selected', el.dataset.key === key));
    const cfg = hudLayout[key] || DEFAULT_LAYOUT[key];
    document.getElementById('sl-size').value = cfg.s;
    document.getElementById('lbl-size').textContent = cfg.s + '%';
    document.getElementById('sl-op').value = cfg.o;
    document.getElementById('lbl-op').textContent = cfg.o + '%';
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
  document.getElementById('btn-layout-reset').onclick = () => { hudLayout = JSON.parse(JSON.stringify(DEFAULT_LAYOUT)); applyLayout(); if (selectedCtrlKey) selectCtrl(selectedCtrlKey); };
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

  // =========================================================================
  // 8. MATCH START & END
  // =========================================================================
  function startMatchNow() {
    const mobile = cleanMobile(inpMobile.value || currentProfile.mobile);
    const name = inpName.value.trim();
    if (mobile.length !== 10) {
      showLobbyPage(1);
      p1Status.className = 'acct-status warn';
      p1Status.textContent = '⚠️ खेळ सुरू करण्यासाठी १०-अंकी मोबाईल नंबर आवश्यक आहे!';
      inpMobile.focus();
      return;
    }
    if (!name) {
      setProfileEditState(true);
      acctStatus.className = 'acct-status warn';
      acctStatus.textContent = '⚠️ कृपया खेळाडूचे नाव लिहा!';
      inpName.focus();
      return;
    }
    const village = (inpVillage.value || '').trim();
    if (!village) {
      setProfileEditState(true);
      acctStatus.className = 'acct-status warn';
      acctStatus.textContent = '⚠️ कृपया गावाचे नाव निवडा (उदा. ओझर)!';
      inpVillage.focus();
      return;
    }

    initAudio();
    persistAccount(false, false, 0, 0);

    BOTS.forEach(b => scene.remove(b.av.root)); BOTS = [];
    while (lootGroup.children.length) lootGroup.remove(lootGroup.children[0]); LOOT = [];
    while (bulletGroup.children.length) bulletGroup.remove(bulletGroup.children[0]); BULLETS = [];

    const spawnV = VILLAGES[Math.floor(Math.random() * VILLAGES.length)];
    const startPos = resolveCollisions(spawnV.x + (Math.random() - 0.5) * 28, spawnV.z + (Math.random() - 0.5) * 28, 1.0);
    const groundY = getGroundY(startPos.x, startPos.z);
    player.x = startPos.x;
    player.z = startPos.z;
    player.y = groundY + 34;
    player.vx = 0; player.vy = 0; player.vz = 0;
    player.yaw = Math.random() * Math.PI * 2;
    player.pitch = -0.18;
    player.hp = 100; player.armor = 0; player.medkits = 1; player.kills = 0;
    player.crouching = false; player.grounded = false; player.parachuting = true;
    player.slots = [{ ...WEAPONS.pistol, ammo: WEAPONS.pistol.mag }, null];
    player.activeSlot = 0;
    scopeLevel = 0; camModeIdx = 0;
    if (playerAvatar.chute) playerAvatar.chute.visible = true;
    updateCamViewUI();

    const endV = VILLAGES[Math.floor(Math.random() * VILLAGES.length)];
    zone.phase = 0; zone.cx = 0; zone.cz = 0; zone.r = ZONE_RADII[0]; zone.startR = ZONE_RADII[0];
    zone.tx = endV.x * 0.4; zone.tz = endV.z * 0.4; zone.tr = ZONE_RADII[1];
    zone.timer = ZONE_WAIT[0]; zone.shrinking = false; zone.shrinkElapsed = 0;

    redZone.active = false; redZone.bombing = false; redZone.timer = 20 + Math.random() * 12;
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
      if (Math.hypot(hv.x - player.x, hv.z - player.z) < 95) {
        let farthestIdx = homeIdx, maxD = -1;
        for (let k = 0; k < VILLAGES.length; k++) {
          const d = Math.hypot(VILLAGES[k].x - player.x, VILLAGES[k].z - player.z);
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
      scene.add(av.root);
      BOTS.push({
        name: BOT_NAMES[i], av, homeVillageIdx: homeIdx,
        x: bp.x, z: bp.z, y: by, yaw: Math.random() * 6.28,
        hp: 100, armor: 20, medkits: 2, alive: true, weaponId: wPool[i % 4],
        tx: bp.x, tz: bp.z, fireCd: 1.2 + Math.random() * 1.5, moveT: 0,
        strafeT: 1, strafeDir: 1, coverT: 0, healT: 0,
        stuckTimer: 0, lastCheckX: bp.x, lastCheckZ: bp.z, unstuckT: 0
      });
    }

    document.getElementById('lobby-screen').style.display = 'none';
    document.getElementById('end-modal').style.display = 'none';
    document.getElementById('hud').style.display = 'block';
    document.getElementById('hud-player').textContent = `👤 ${currentProfile.name} (${currentProfile.village})`;
    const rkNow = PROFILE_RANKS[currentProfile.rankIdx];
    document.getElementById('hud-rank').textContent = `${rkNow.icon} ${rkNow.name} (${rkNow.num}/१०)`;
    updateHUD();
    showBanner(`🪂 लँडिंग: ${spawnV.name} • २५ बॉट्स सर्व २० गावांत सज्ज!`, 'rgba(13, 148, 136, 0.94)');
    gameState = 'playing';
  }

  let confettiAnim = null;
  function startConfetti(active) {
    const cv = document.getElementById('confetti-canvas');
    if (!cv) return;
    if (confettiAnim) { cancelAnimationFrame(confettiAnim); confettiAnim = null; }
    const ctx = cv.getContext('2d');
    cv.width = cv.offsetWidth || 400; cv.height = cv.offsetHeight || 540;
    ctx.clearRect(0, 0, cv.width, cv.height);
    if (!active) return;

    const cols = ['#fde047', '#f59e0b', '#fb923c', '#ffffff', '#facc15', '#34d399'];
    const parts = Array.from({ length: 54 }, () => ({
      x: Math.random() * cv.width, y: Math.random() * -cv.height,
      w: 5 + Math.random() * 5, h: 7 + Math.random() * 6,
      vy: 1.6 + Math.random() * 2.2, vx: (Math.random() - 0.5) * 1.2,
      rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.14,
      c: cols[Math.floor(Math.random() * cols.length)]
    }));
    function tick() {
      ctx.clearRect(0, 0, cv.width, cv.height);
      for (const p of parts) {
        p.x += p.vx; p.y += p.vy; p.rot += p.vr;
        if (p.y > cv.height + 10) { p.y = -12; p.x = Math.random() * cv.width; }
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      confettiAnim = requestAnimationFrame(tick);
    }
    tick();
  }

  function renderProfileRankStrip(activeIdx) {
    const strip = document.getElementById('end-rank-strip');
    strip.innerHTML = '';
    PROFILE_RANKS.forEach((rk, i) => {
      const node = document.createElement('div');
      node.className = 'vr-node' + (i === activeIdx ? ' active' : i < activeIdx ? ' unlocked' : '');
      node.innerHTML = `<div class="vr-badge">${rk.icon}</div><div class="vr-lbl">${rk.name}</div>`;
      strip.appendChild(node);
      if (i < PROFILE_RANKS.length - 1) {
        const arr = document.createElement('div');
        arr.className = 'vr-arrow' + (i < activeIdx ? ' lit' : '');
        arr.textContent = '➔';
        strip.appendChild(arr);
      }
    });
  }

  async function endMatch(won, killerName) {
    if (gameState !== 'playing') return;
    gameState = 'ended';
    scopeLevel = 0; updateScopeUI();
    document.getElementById('btn-cut-chute').style.display = 'none';
    const aliveBots = BOTS.filter(b => b.alive).length;
    const rankNum = won ? 1 : aliveBots + 1;

    if (won) playVictoryChime();
    const syncTextPromise = persistAccount(true, won, player.kills, rankNum);

    const rIdx = currentProfile.rankIdx;
    const rk = PROFILE_RANKS[rIdx];
    const banner = document.getElementById('wwcd-banner');
    document.getElementById('wwcd-stars').style.display = won ? 'block' : 'none';
    banner.textContent = won ? '🍗 WINNER WINNER CHICKEN DINNER! 🍗' : '💀 आपण बाद झालात';
    banner.classList.toggle('defeat', !won);

    document.getElementById('end-player-heading').innerHTML = won
      ? `<span>${currentProfile.name}</span>, आपण विजयी झालात!`
      : `<span>${currentProfile.name}</span>, पुन्हा प्रयत्न करा!`;
    document.getElementById('end-laurel-main').textContent = won
      ? '🌿 आपल्याला Winner Winner चिकन डिनर घोषित करण्यात येत आहे! 🌿'
      : `मारले गेले: ${killerName || 'शत्रू'}`;
    document.getElementById('end-sub').textContent = `गाव: ${currentProfile.village} • ⏳ सेव्ह होत आहे...`;
    document.getElementById('end-penalty-badge').style.display = won ? 'none' : 'inline-block';
    document.getElementById('end-rank').textContent = '#' + rankNum;
    document.getElementById('end-kills').textContent = player.kills;
    document.getElementById('end-wins').textContent = currentProfile.wins;
    document.getElementById('end-matches').textContent = currentProfile.matches;
    document.getElementById('end-rank-pill').textContent = `${rk.icon} ${rk.name} (स्तर ${rk.num}/१०)`;

    const nextRk = PROFILE_RANKS[rIdx + 1];
    document.getElementById('end-rank-prog').textContent = nextRk
      ? `एकूण किल्स ${currentProfile.kills} • मॅचेस ${currentProfile.matches}/${nextRk.minMatches} • किल्स ${currentProfile.kills}/${nextRk.minKills}`
      : `एकूण किल्स ${currentProfile.kills} • मॅचेस ${currentProfile.matches} • सर्वोच्च अध्यक्ष पद!`;

    renderProfileRankStrip(rIdx);
    document.getElementById('end-modal').style.display = 'flex';
    startConfetti(won);

    const syncStatus = await syncTextPromise;
    document.getElementById('end-sub').textContent = `गाव: ${currentProfile.village} • ${syncStatus}`;
  }

  // =========================================================================
  // 9. COMBAT, SCOPE & MULTI-TOUCH
  // =========================================================================
  function hasTerrainCover(x1, y1, z1, x2, y2, z2) {
    for (let i = 1; i < 8; i++) {
      const t = i / 8;
      if (getGroundY(x1 + (x2 - x1) * t, z1 + (z2 - z1) * t) > (y1 + (y2 - y1) * t) + 0.65) return true;
    }
    return false;
  }
  function spawnTracer(from, to, color) {
    const g = new THREE.BufferGeometry().setFromPoints([from, to]);
    const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color }));
    bulletGroup.add(line);
    BULLETS.push({ line, ttl: 0.08 });
  }

  function firePlayerWeapon() {
    if (gameState !== 'playing' || isEditingLayout || player.parachuting) return;
    const w = player.slots[player.activeSlot];
    if (!w || player.fireCd > 0) return;
    if (w.ammo <= 0) { reloadWeapon(); return; }

    const rs = getRankScaling(currentProfile.rankIdx);
    w.ammo--;
    player.fireCd = Math.max(0.06, w.rate * rs.playerRateMult);
    playerAvatar.flashT = 0.07; fpvRecoil = 0.09;
    if (fpvGunGroup.userData.flash) {
      fpvGunGroup.userData.flash.visible = true;
      setTimeout(() => { if (fpvGunGroup.userData.flash) fpvGunGroup.userData.flash.visible = false; }, 55);
    }
    playShot(w.heavy); updateHUD();

    const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
    const origin = camera.position.clone();
    const endPt = origin.clone().addScaledVector(dir, w.range);

    let bestBot = null, bestDist = w.range;
    for (const b of BOTS) {
      if (!b.alive) continue;
      const bCenter = new THREE.Vector3(b.x, b.y + 1.45, b.z);
      const toB = bCenter.clone().sub(origin);
      const proj = toB.dot(dir);
      if (proj > 1 && proj < bestDist) {
        const perp = toB.sub(dir.clone().multiplyScalar(proj)).length();
        if (perp < 1.38 && !hasTerrainCover(origin.x, origin.y, origin.z, bCenter.x, bCenter.y, bCenter.z)) {
          bestDist = proj; bestBot = b;
        }
      }
    }
    spawnTracer(new THREE.Vector3(player.x, player.y + 1.55, player.z), bestBot ? new THREE.Vector3(bestBot.x, bestBot.y + 1.5, bestBot.z) : endPt, 0xfef08a);

    if (bestBot) {
      const dmg = w.dmg * rs.playerDmgMult;
      const soak = Math.min(bestBot.armor, dmg * 0.35);
      bestBot.armor = Math.max(0, bestBot.armor - soak);
      bestBot.hp -= (dmg - soak);
      if (bestBot.hp < 65) bestBot.coverT = 3.2;
      bestBot.av.hpSprite.visible = true; bestBot.av.updateBotBar(bestBot.hp, false);
      playHit();
      const hm = document.getElementById('hit-marker');
      hm.style.opacity = 1; setTimeout(() => { hm.style.opacity = 0; }, 120);
      if (bestBot.hp <= 0) {
        bestBot.alive = false; scene.remove(bestBot.av.root); dropDeathCrate(bestBot);
        player.kills++;
        addKillFeed(`${currentProfile.name} ने ${bestBot.name} ला ठार केले`);
        updateHUD();
        if (BOTS.filter(b => b.alive).length === 0) endMatch(true);
      }
    }
  }

  function reloadWeapon() {
    const w = player.slots[player.activeSlot];
    if (!w || w.reserve <= 0 || w.ammo >= w.mag) return;
    const need = Math.min(w.mag - w.ammo, w.reserve);
    w.ammo += need; w.reserve -= need;
    playTone(440, 0.1, 'square', 0.08); updateHUD();
  }
  function useMedkit() {
    if (player.medkits <= 0 || player.hp >= 100) return;
    player.medkits--; player.hp = Math.min(100, player.hp + 45);
    playTone(560, 0.18, 'sine', 0.12); updateHUD();
  }
  function damagePlayer(amt, source, isZone) {
    if (gameState !== 'playing') return;
    const soak = Math.min(player.armor, amt * 0.45);
    player.armor = Math.max(0, player.armor - soak);
    player.hp = Math.max(0, player.hp - (amt - soak));
    const df = document.getElementById('damage-flash');
    df.style.boxShadow = 'inset 0 0 85px rgba(220,38,38,0.75)';
    setTimeout(() => { df.style.boxShadow = 'inset 0 0 85px rgba(220,38,38,0)'; }, 180);
    updateHUD();
    if (player.hp <= 0) {
      addKillFeed(isZone ? `${currentProfile.name} ${source}मध्ये बाद झाला` : `${source} ने ${currentProfile.name} ला ठार केले`);
      endMatch(false, source);
    }
  }

  function updateScopeUI() {
    const ov = document.getElementById('scope-overlay');
    const lbl = document.getElementById('scope-lbl');
    const ch = document.getElementById('crosshair');
    const sb = document.getElementById('btn-scope');
    const mode = CAM_MODES[camModeIdx];
    const baseFov = mode === 'FPP' ? 68 : mode === 'TPS' ? 54 : 62;

    if (scopeLevel === 0) {
      camera.fov = baseFov; ov.style.display = 'none'; ch.style.display = 'block';
      lbl.textContent = '1x'; sb.classList.remove('scope-on');
    } else if (scopeLevel === 1) {
      camera.fov = 26; ov.style.display = 'block'; ch.style.display = 'none';
      document.getElementById('scope-tag').textContent = '4x स्कोप'; lbl.textContent = '4x'; sb.classList.add('scope-on');
    } else {
      camera.fov = 13; ov.style.display = 'block'; ch.style.display = 'none';
      document.getElementById('scope-tag').textContent = '8x स्कोप'; lbl.textContent = '8x'; sb.classList.add('scope-on');
    }
    camera.updateProjectionMatrix();
  }

  function updateHUD() {
    document.getElementById('hud-alive').textContent = BOTS.filter(b => b.alive).length + 1;
    document.getElementById('hud-kills').textContent = player.kills;
    document.getElementById('hud-hp').textContent = Math.ceil(player.hp);
    document.getElementById('hud-armor').textContent = Math.ceil(player.armor);
    document.getElementById('hud-med').textContent = player.medkits;
    const fill = document.getElementById('hp-fill');
    fill.style.width = player.hp + '%';
    fill.style.background = player.hp > 40 ? 'linear-gradient(90deg,#22c55e,#4ade80)' : '#ef4444';
    [0, 1].forEach(i => {
      const el = document.getElementById('slot-' + i), w = player.slots[i];
      el.classList.toggle('active', player.activeSlot === i);
      el.querySelector('.wn').textContent = w ? w.name : 'रिकामा स्लॉट';
      el.querySelector('.wa').textContent = w ? `${w.ammo} / ${w.reserve}` : '--';
    });
  }

  const joy = { x: 0, y: 0, touchId: null };
  const joyBase = document.getElementById('joy-base'), joyKnob = document.getElementById('joy-knob');
  function updateJoyFromPoint(cx, cy) {
    const r = joyBase.getBoundingClientRect();
    let dx = cx - (r.left + r.width / 2), dy = cy - (r.top + r.height / 2);
    const maxR = 40, d = Math.hypot(dx, dy);
    if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
    joyKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    joy.x = dx / maxR; joy.y = dy / maxR;
  }
  function resetJoy() { joy.touchId = null; joy.x = 0; joy.y = 0; joyKnob.style.transform = 'translate(-50%, -50%)'; }

  joyBase.addEventListener('touchstart', e => {
    if (isEditingLayout || gameState !== 'playing') return;
    e.preventDefault(); initAudio();
    joy.touchId = e.changedTouches[0].identifier;
    updateJoyFromPoint(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
  }, { passive: false });
  joyBase.addEventListener('touchmove', e => {
    if (joy.touchId === null) return;
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === joy.touchId) updateJoyFromPoint(e.changedTouches[i].clientX, e.changedTouches[i].clientY);
    }
  }, { passive: false });
  joyBase.addEventListener('touchend', e => {
    for (let i = 0; i < e.changedTouches.length; i++) if (e.changedTouches[i].identifier === joy.touchId) resetJoy();
  });
  joyBase.addEventListener('touchcancel', resetJoy);

  let lookTouchId = null, lookMouse = false, lx = 0, ly = 0;
  renderer.domElement.addEventListener('touchstart', e => {
    if (gameState !== 'playing' || isEditingLayout) return;
    initAudio();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (lookTouchId === null && t.identifier !== joy.touchId) { lookTouchId = t.identifier; lx = t.clientX; ly = t.clientY; }
    }
  }, { passive: true });
  renderer.domElement.addEventListener('touchmove', e => {
    if (lookTouchId === null || gameState !== 'playing' || isEditingLayout) return;
    const sens = scopeLevel === 2 ? 0.0012 : scopeLevel === 1 ? 0.0022 : 0.0048;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === lookTouchId) {
        player.yaw -= (t.clientX - lx) * sens;
        player.pitch = Math.max(-0.85, Math.min(0.65, player.pitch - (t.clientY - ly) * sens));
        lx = t.clientX; ly = t.clientY;
      }
    }
  }, { passive: true });
  renderer.domElement.addEventListener('touchend', e => {
    for (let i = 0; i < e.changedTouches.length; i++) if (e.changedTouches[i].identifier === lookTouchId) lookTouchId = null;
  });
  renderer.domElement.addEventListener('mousedown', e => {
    if (gameState !== 'playing' || isEditingLayout) return;
    initAudio();
    if (e.button === 2) { scopeLevel = (scopeLevel + 1) % 3; updateScopeUI(); return; }
    lookMouse = true; lx = e.clientX; ly = e.clientY;
  });
  renderer.domElement.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('mousemove', e => {
    if (!lookMouse || gameState !== 'playing' || isEditingLayout) return;
    const sens = scopeLevel === 2 ? 0.0012 : scopeLevel === 1 ? 0.0022 : 0.0045;
    player.yaw -= (e.clientX - lx) * sens;
    player.pitch = Math.max(-0.85, Math.min(0.65, player.pitch - (e.clientY - ly) * sens));
    lx = e.clientX; ly = e.clientY;
  });
  window.addEventListener('mouseup', () => { lookMouse = false; });

  let firingHeld = false, fireTouchId = null;
  const fBtn = document.getElementById('btn-fire');
  fBtn.addEventListener('touchstart', e => {
    if (isEditingLayout) return;
    e.preventDefault(); initAudio();
    fireTouchId = e.changedTouches[0].identifier;
    firingHeld = true; firePlayerWeapon();
  }, { passive: false });
  fBtn.addEventListener('touchend', e => {
    for (let i = 0; i < e.changedTouches.length; i++) if (e.changedTouches[i].identifier === fireTouchId) { fireTouchId = null; firingHeld = false; }
  });
  fBtn.addEventListener('mousedown', () => { if (!isEditingLayout) { firingHeld = true; firePlayerWeapon(); } });
  window.addEventListener('mouseup', () => { firingHeld = false; });

  const keys = {};
  const bigMapModal = document.getElementById('bigmap-modal');
  window.addEventListener('keydown', e => {
    keys[e.code] = true;
    if (gameState !== 'playing') return;
    if (e.code === 'KeyR') reloadWeapon();
    if (e.code === 'KeyH') useMedkit();
    if (e.code === 'KeyC') player.crouching = !player.crouching;
    if (e.code === 'KeyV') cycleCamView();
    if (e.code === 'KeyQ') { scopeLevel = (scopeLevel + 1) % 3; updateScopeUI(); }
    if (e.code === 'KeyF' || e.code === 'KeyE') document.getElementById('btn-interact').click();
    if (e.code === 'Space' && player.grounded) { player.vy = 8.4; player.grounded = false; }
    if (e.code === 'KeyM') {
      const open = bigMapModal.style.display === 'flex';
      if (!open) drawMapCanvas(document.getElementById('bigmap-canvas'), true);
      bigMapModal.style.display = open ? 'none' : 'flex';
    }
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });

  document.getElementById('btn-start').onclick = () => startMatchNow();
  document.getElementById('btn-replay').onclick = () => { startConfetti(false); startMatchNow(); };
  document.getElementById('btn-lobby').onclick = () => {
    startConfetti(false); gameState = 'lobby';
    document.getElementById('end-modal').style.display = 'none';
    document.getElementById('hud').style.display = 'none';
    document.getElementById('lobby-screen').style.display = 'flex';
    showLobbyPage(2);
    updateLobbyRankUI();
  };
  document.getElementById('btn-scope').onclick = () => { if (!isEditingLayout) { scopeLevel = (scopeLevel + 1) % 3; updateScopeUI(); } };
  document.getElementById('btn-med').onclick = () => { if (!isEditingLayout) useMedkit(); };
  document.getElementById('btn-reload').onclick = () => { if (!isEditingLayout) reloadWeapon(); };
  document.getElementById('btn-jump').onclick = () => { if (!isEditingLayout && player.grounded) { player.vy = 8.4; player.grounded = false; } };
  document.getElementById('btn-crouch').onclick = () => { if (!isEditingLayout) player.crouching = !player.crouching; };
  document.getElementById('btnCamView').onclick = () => { if (!isEditingLayout) cycleCamView(); };
  document.getElementById('btn-sound').onclick = e => { soundOn = !soundOn; e.target.textContent = soundOn ? '🔊' : '🔇'; };
  document.getElementById('btn-day').onclick = e => {
    isEvening = !isEvening;
    scene.background.setHex(isEvening ? 0x2a1b3d : 0x7cc6eb);
    scene.fog.color.setHex(isEvening ? 0x45283d : 0x8ecbe8);
    sunLight.color.setHex(isEvening ? 0xff8c42 : 0xfff5d6);
    e.target.textContent = isEvening ? '🌅' : '☀️';
  };
  document.getElementById('btn-cut-chute').onclick = () => {
    player.parachuting = false;
    player.y = getGroundY(player.x, player.z);
    player.vy = 0; player.grounded = true;
    if (playerAvatar.chute) playerAvatar.chute.visible = false;
    document.getElementById('btn-cut-chute').style.display = 'none';
  };
  document.getElementById('slot-0').onclick = () => { if (!isEditingLayout && player.slots[0]) { player.activeSlot = 0; updateHUD(); } };
  document.getElementById('slot-1').onclick = () => { if (!isEditingLayout && player.slots[1]) { player.activeSlot = 1; updateHUD(); } };

  let pendingInteract = null;
  document.getElementById('btn-interact').onclick = () => {
    if (!pendingInteract) return;
    const it = pendingInteract.obj;
    it.taken = true; it.mesh.visible = false;
    if (it.isDeath) {
      player.medkits++; player.armor = Math.min(100, player.armor + 40);
      const w = { ...WEAPONS[it.weaponId || 'akm'], ammo: WEAPONS[it.weaponId || 'akm'].mag };
      if (!player.slots[1]) { player.slots[1] = w; player.activeSlot = 1; } else player.slots[player.activeSlot] = w;
    } else if (it.type === 'med') player.medkits++;
    else if (it.type === 'armor') player.armor = Math.min(100, player.armor + 50);
    else if (it.type === 'weapon') {
      const w = { ...WEAPONS[it.weaponId], ammo: WEAPONS[it.weaponId].mag };
      if (!player.slots[1]) { player.slots[1] = w; player.activeSlot = 1; } else player.slots[player.activeSlot] = w;
    }
    playLoot(); updateHUD();
  };

  document.getElementById('minimap-wrap').onclick = () => { drawMapCanvas(document.getElementById('bigmap-canvas'), true); bigMapModal.style.display = 'flex'; };
  document.getElementById('btn-close-bigmap').onclick = () => { bigMapModal.style.display = 'none'; };

  // =========================================================================
  // 10. MINIMAP & FULL-SCREEN STRATEGIC MAP
  // =========================================================================
  function drawMapCanvas(canvas, showNames) {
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

  // =========================================================================
  // 11. MAIN GAME LOOP
  // =========================================================================
  let lastT = performance.now(), frame = 0;
  const miniCanvas = document.getElementById('minimap-canvas');

  function loop(now) {
    requestAnimationFrame(loop);
    try {
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now; frame++;

      if (gameState === 'lobby') {
        const a = now * 0.00018;
        camera.position.set(Math.cos(a) * 260, 145, Math.sin(a) * 260);
        camera.lookAt(0, 18, 0);
        renderer.render(scene, camera);
        return;
      }

      if (gameState === 'playing') {
        if (player.fireCd > 0) player.fireCd -= dt;
        if (firingHeld) firePlayerWeapon();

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

        const rsP = getRankScaling(currentProfile.rankIdx);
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

        const mode = CAM_MODES[camModeIdx];
        const inScope = scopeLevel > 0;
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
          camera.position.set(player.x, player.y + eyeH, player.z);
          camera.lookAt(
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
          camera.position.set(camX, camY, camZ);
          camera.lookAt(
            player.x - Math.sin(player.yaw) * 18 + Math.cos(player.yaw) * (mode === 'TPS' ? 0.65 : 0),
            player.y + (mode === 'TPS' ? 1.5 : 1.7) + Math.sin(player.pitch) * 16,
            player.z - Math.cos(player.yaw) * 18 - Math.sin(player.yaw) * (mode === 'TPS' ? 0.65 : 0)
          );
        }

        const iBtn = document.getElementById('btn-interact');
        pendingInteract = null;
        if (!player.parachuting) {
          for (const it of LOOT) {
            if (!it.taken && Math.hypot(player.x - it.x, player.z - it.z) < 4.8) {
              pendingInteract = { kind: 'loot', obj: it };
              iBtn.textContent = it.isDeath ? `💀 ${it.ownerName} चा लूट बॉक्स` : (it.type === 'med' ? '🩹 मेडकिट घ्या' : it.type === 'armor' ? '🛡️ आर्मर घ्या' : `🔫 ${WEAPONS[it.weaponId].name} घ्या`);
              break;
            }
          }
        }
        iBtn.style.display = pendingInteract ? 'block' : 'none';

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
            redZone.bombTick = 1.4; playBoom();
            if (Math.hypot(player.x - redZone.x, player.z - redZone.z) < redZone.r && !isIndoors(player.x, player.z) && Math.random() < 0.35) {
              damagePlayer(22, 'रेड झोन', true);
            }
            for (const b of BOTS) {
              if (b.alive && Math.hypot(b.x - redZone.x, b.z - redZone.z) < redZone.r && !isIndoors(b.x, b.z) && Math.random() < 0.25) {
                b.hp -= 35;
                if (b.hp <= 0) {
                  b.alive = false; scene.remove(b.av.root); dropDeathCrate(b);
                  addKillFeed(`${b.name} रेड झोनमध्ये बाद झाला`); updateHUD();
                  if (BOTS.filter(x => x.alive).length === 0) endMatch(true);
                }
              }
            }
          }
          if (redZone.timer <= 0) {
            redZone.active = false; redZone.bombing = false; redZoneMesh.visible = false;
            redZone.timer = 26 + Math.random() * 18;
          }
        }

        const rsAI = getRankScaling(currentProfile.rankIdx);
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
                  targetObj.alive = false; scene.remove(targetObj.av.root); dropDeathCrate(targetObj);
                  addKillFeed(`${b.name} ने ${targetObj.name} ला ठार केले`); updateHUD();
                  if (BOTS.filter(x => x.alive).length === 0) endMatch(true);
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
              b.alive = false; scene.remove(b.av.root); dropDeathCrate(b);
              addKillFeed(`${b.name} झोनमध्ये बाद झाला`); updateHUD();
              if (BOTS.filter(x => x.alive).length === 0) endMatch(true);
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
          drawMapCanvas(miniCanvas, false);
        }
      }

      renderer.render(scene, camera);
    } catch (e) {}
  }

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  window.onload = function () {
    requestAnimationFrame(loop);
  };
})();
