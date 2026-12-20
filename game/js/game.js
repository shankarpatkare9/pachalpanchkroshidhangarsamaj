(function () {
  'use strict';

  // =========================================================================
  // 1. GOOGLE SHEETS API CONFIG, PAGE 1 & PAGE 2 FLOW, 10-DIGIT ACCOUNTS
  // =========================================================================
  const SHEET_API_URL = 'https://script.google.com/macros/s/AKfycbyOePqxa0pCJiZTTe6iP9mPik9s5ljs5VVd16BmOJyho2QcWCFXuo7pXAROP_kWxS6c/exec';

  const LS_PLAYERS_DB  = 'pachal_players_db_v1';
  const LS_LAST_MOBILE = 'pachal_last_mobile';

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

  if (typeof window.THREE === 'undefined' || !window.PlayerModels || !window.GameMap || !window.GameControls || !window.GameEngine) {
    const errBox = document.getElementById('engine-error');
    if (errBox) {
      errBox.style.display = 'block';
      errBox.textContent = '⚠️ 3D इंजिन किंवा गेम फाईल्स लोड होऊ शकल्या नाहीत. कृपया इंटरनेट तपासा आणि रिफ्रेश करा.';
    }
    return;
  }

  const VILLAGES = window.GameMap.VILLAGES;

  // Page 1, Page 2 & Edit Modal DOM Refs
  const lobbyPage1 = document.getElementById('lobby-page-1');
  const lobbyPage2 = document.getElementById('lobby-page-2');
  const inpMobile  = document.getElementById('inp-mobile');
  const p1NewBox   = document.getElementById('p1-new-box');
  const p1Name     = document.getElementById('p1-name');
  const p1Village  = document.getElementById('p1-village');
  const inpName    = document.getElementById('inp-name');
  const inpVillage = document.getElementById('inp-village');
  const p1Status   = document.getElementById('p1-status');
  const acctStatus = document.getElementById('acct-status');
  const p2MobileDisplay = document.getElementById('p2-mobile-display');
  const p2NameVillage   = document.getElementById('p2-name-village');
  const lobbySyncChip   = document.getElementById('lobby-sync-chip');

  const editProfileModal = document.getElementById('edit-profile-modal');
  const editMobile       = document.getElementById('edit-mobile');
  const editName         = document.getElementById('edit-name');
  const editVillage      = document.getElementById('edit-village');
  const editStatus       = document.getElementById('edit-profile-status');

  VILLAGES.forEach(v => {
    if (inpVillage) {
      const opt = document.createElement('option');
      opt.value = v.name; opt.textContent = v.name;
      inpVillage.appendChild(opt);
    }
    if (p1Village) {
      const opt1 = document.createElement('option');
      opt1.value = v.name; opt1.textContent = v.name;
      p1Village.appendChild(opt1);
    }
    if (editVillage) {
      const optE = document.createElement('option');
      optE.value = v.name; optE.textContent = v.name;
      editVillage.appendChild(optE);
    }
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

  const currentProfile = {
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

    // वरच्या प्रोफाइल बॉक्समध्ये नाव, गाव आणि मोबाईल नंबर दाखवणे
    if (p2NameVillage) {
      p2NameVillage.textContent = `👤 ${currentProfile.name || 'खेळाडू'} • 🏡 ${currentProfile.village || VILLAGES[0].name}`;
    }
    if (p2MobileDisplay && currentProfile.mobile) {
      p2MobileDisplay.textContent = `📱 ${currentProfile.mobile}`;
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

  let profileUnlocked = false;
  const btnEditInline = document.getElementById('btn-edit-profile-inline');

  function setProfileEditState(editable) {
    profileUnlocked = !!editable;
    if (inpName) {
      inpName.readOnly = !profileUnlocked;
      inpName.style.opacity = profileUnlocked ? '1' : '0.88';
    }
    if (inpVillage) {
      inpVillage.disabled = !profileUnlocked;
      inpVillage.style.opacity = profileUnlocked ? '1' : '0.88';
    }
  }

  if (btnEditInline) {
    btnEditInline.addEventListener('click', () => openEditProfileModal());
  }

  function applyAccountToLobby(rec, isExisting) {
    Object.assign(currentProfile, {
      mobile: rec.mobile,
      name: rec.name || '',
      village: rec.village || VILLAGES[0].name,
      matches: Math.max(0, Number(rec.matches) || 0),
      kills: Math.max(0, Number(rec.kills) || 0),
      wins: Math.max(0, Number(rec.wins) || 0),
      bestRank: Math.max(0, Number(rec.bestRank) || 0),
      updatedAt: rec.updatedAt || ''
    });
    currentProfile.rankIdx = computeRankIdx(currentProfile.matches, currentProfile.kills);
    currentProfile.profileRank = PROFILE_RANKS[currentProfile.rankIdx].name;

    if (inpName) inpName.value = currentProfile.name;
    if (inpVillage && VILLAGES.some(v => v.name === currentProfile.village)) {
      inpVillage.value = currentProfile.village;
    }

    safeSet(LS_LAST_MOBILE, currentProfile.mobile);
    updateLobbyRankUI();
    setProfileEditState(false);

    if (isExisting) {
      acctStatus.style.display = 'block';
      acctStatus.className = 'acct-status found';
      acctStatus.textContent = '✅ जुने खाते सापडले! जुने स्टॅट्स व रँक पुन्हा उघडले.';
    } else if (currentProfile.name) {
      acctStatus.style.display = 'block';
      acctStatus.className = 'acct-status found';
      acctStatus.textContent = '✅ नवीन खाते तयार झाले! आता खेळ सुरू करा.';
    } else {
      acctStatus.style.display = 'block';
      acctStatus.className = 'acct-status new';
      acctStatus.textContent = '🆕 कृपया "✏️ प्रोफाइल बदला" मधून नाव आणि गाव टाका.';
    }
  }

  function parseDateNum(str) {
    const t = Date.parse(str || '');
    return isNaN(t) ? 0 : t;
  }

  function normalizeRemotePlayer(mobile, data) {
    const p = (data && data.player && typeof data.player === 'object') ? data.player : data;
    return {
      mobile,
      name: String((p && (p.name || p.playerName)) || '').trim(),
      village: String((p && (p.village || p.gaon)) || VILLAGES[0].name).trim() || VILLAGES[0].name,
      matches: Math.max(0, Number(p && p.matches) || 0),
      kills: Math.max(0, Number(p && p.kills) || 0),
      wins: Math.max(0, Number(p && p.wins) || 0),
      bestRank: Math.max(0, Number(p && p.bestRank) || 0),
      updatedAt: (p && p.updatedAt) || new Date().toISOString()
    };
  }

  async function lookupAccountByMobile(mobileRaw) {
    const mobile = cleanMobile(mobileRaw);
    inpMobile.value = mobile;

    if (mobile.length !== 10) {
      p1Status.style.display = 'block';
      p1Status.className = 'acct-status warn';
      p1Status.textContent = '⚠️ कृपया अचूक १०-अंकी मोबाईल नंबर टाका.';
      if (p1NewBox) p1NewBox.classList.add('hidden');
      inpMobile.focus();
      return;
    }

    if (p1NewBox && !p1NewBox.classList.contains('hidden')) {
      const n = (p1Name && p1Name.value.trim()) || '';
      const v = (p1Village && p1Village.value) || VILLAGES[0].name;
      if (!n) {
        p1Status.style.display = 'block';
        p1Status.className = 'acct-status warn';
        p1Status.textContent = '⚠️ नंबर नोंदवलेला नाही — कृपया नाव लिहा.';
        if (p1Name) p1Name.focus();
        return;
      }
      const newRec = {
        mobile, name: n, village: v,
        matches: 0, kills: 0, wins: 0, bestRank: 0,
        profileRank: PROFILE_RANKS[0].name,
        updatedAt: new Date().toISOString()
      };
      const db = loadPlayersDB();
      db[mobile] = newRec;
      savePlayersDB(db);
      applyAccountToLobby(newRec, false);
      p1NewBox.classList.add('hidden');
      p1Status.style.display = 'none';
      lobbySyncChip.textContent = '💾 नवीन नोंद तयार (पहिल्या मॅचनंतर शीटवर सेव्ह होईल)';
      showLobbyPage(2);
      return;
    }

    p1Status.style.display = 'block';
    p1Status.className = 'acct-status new';
    p1Status.textContent = '⏳ खाते तपासत आहे...';

    const db = loadPlayersDB();
    let rec = db[mobile] || null;
    let foundOnSheet = false;

    const url = getActiveSheetUrl();
    if (url) {
      try {
        lobbySyncChip.textContent = '⏳ Google Sheet सिंक होत आहे...';
        const resp = await fetch(`${url}?action=get&mobile=${encodeURIComponent(mobile)}`, { method: 'GET' });
        const data = await resp.json();
        const hasRemote = Boolean(data && (data.found || (data.ok && data.player)) && (data.player || data.name));
        if (hasRemote) {
          foundOnSheet = true;
          const rem = normalizeRemotePlayer(mobile, data);
          const chooseRemote = !rec ||
            rem.matches > (Number(rec.matches) || 0) ||
            (rem.matches === (Number(rec.matches) || 0) && parseDateNum(rem.updatedAt) >= parseDateNum(rec.updatedAt)) ||
            (!rec.name && rem.name);
          if (chooseRemote) {
            rem.profileRank = PROFILE_RANKS[computeRankIdx(rem.matches, rem.kills)].name;
            rec = rem;
            db[mobile] = rec;
            savePlayersDB(db);
          }
          lobbySyncChip.textContent = '✅ Google Sheet खात्याशी जोडलेले';
        } else {
          lobbySyncChip.textContent = '✅ Google Sheet सिंक तयार';
        }
      } catch (e) {
        lobbySyncChip.textContent = '💾 डिव्हाइसवरून तपासले (शीट ऑफलाइन)';
      }
    } else {
      lobbySyncChip.textContent = '💾 डिव्हाइस स्टोरेजशी जोडलेले';
    }

    if (rec && rec.name) {
      applyAccountToLobby(rec, true);
      if (p1NewBox) p1NewBox.classList.add('hidden');
      p1Status.style.display = 'none';
      showLobbyPage(2);
    } else {
      if (p1NewBox) {
        p1NewBox.classList.remove('hidden');
        if (p1Name) { p1Name.value = ''; p1Name.focus(); }
        if (p1Village) p1Village.value = VILLAGES[0].name;
        p1Status.className = 'acct-status new';
        p1Status.textContent = foundOnSheet
          ? '🆕 नाव पूर्ण नाही — खाली नाव व गाव टाकून पुन्हा पुढे जा दाबा.'
          : '🆕 नंबर नोंदवलेला नाही — खाली नाव व गाव टाकून पुन्हा पुढे जा दाबा.';
      } else {
        applyAccountToLobby({
          mobile, name: '', village: VILLAGES[0].name,
          matches: 0, kills: 0, wins: 0, bestRank: 0, updatedAt: ''
        }, false);
        p1Status.style.display = 'none';
        showLobbyPage(2);
      }
    }
  }

  async function persistAccount(isEnd, won, matchKills, rankAchieved) {
    const mobile = cleanMobile(inpMobile.value || currentProfile.mobile);
    if (mobile.length !== 10) return '💾 डिव्हाइसवर सेव्ह झाले';

    currentProfile.mobile = mobile;
    currentProfile.name = (currentProfile.name || (inpName && inpName.value) || 'खेळाडू').trim();
    currentProfile.village = (currentProfile.village || (inpVillage && inpVillage.value) || VILLAGES[0].name).trim();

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
        if (j && j.ok) syncStatus = '☁️ Google Sheet वर सेव्ह झाले';
      } catch (e) {
        syncStatus = '💾 डिव्हाइसवर सेव्ह झाले (शीट ऑफलाइन)';
      }
    }

    // मॅच सेव्ह होताच लॉबीवरील सिंक चिप अपडेट करा आणि जुनी "नवीन खाते" पट्टी लपवा
    if (lobbySyncChip) lobbySyncChip.textContent = syncStatus;
    if (isEnd && acctStatus) acctStatus.style.display = 'none';

    return syncStatus;
  }

  // Edit Profile Modal handlers
  function openEditProfileModal() {
    if (!editProfileModal) return;
    editMobile.value = cleanMobile(currentProfile.mobile || inpMobile.value);
    editName.value = (currentProfile.name || (inpName && inpName.value) || '').trim();
    const vNow = currentProfile.village || (inpVillage && inpVillage.value) || VILLAGES[0].name;
    if (editVillage) {
      editVillage.value = VILLAGES.some(v => v.name === vNow) ? vNow : VILLAGES[0].name;
    }
    if (editStatus) editStatus.style.display = 'none';
    editProfileModal.style.display = 'flex';
    editName.focus();
  }

  function closeEditProfileModal() {
    if (editProfileModal) editProfileModal.style.display = 'none';
  }

  const btnOpenEditModal = document.getElementById('btn-edit-profile-modal');
  if (btnOpenEditModal) btnOpenEditModal.onclick = openEditProfileModal;
  const btnCloseEditModal = document.getElementById('btn-close-edit-modal');
  if (btnCloseEditModal) btnCloseEditModal.onclick = closeEditProfileModal;
  const btnCancelEditModal = document.getElementById('btn-cancel-profile-modal');
  if (btnCancelEditModal) btnCancelEditModal.onclick = closeEditProfileModal;

  if (editMobile) {
    editMobile.addEventListener('input', () => {
      const cleaned = cleanMobile(editMobile.value);
      if (editMobile.value !== cleaned) editMobile.value = cleaned;
    });
  }

  const btnSaveEditModal = document.getElementById('btn-save-profile-modal');
  if (btnSaveEditModal) {
    btnSaveEditModal.onclick = async () => {
      const newMobile = cleanMobile(editMobile.value);
      const newName = (editName.value || '').trim();
      const newVillage = (editVillage && editVillage.value) ? editVillage.value.trim() : VILLAGES[0].name;

      if (newMobile.length !== 10) {
        if (editStatus) {
          editStatus.style.display = 'block';
          editStatus.className = 'acct-status warn';
          editStatus.textContent = '⚠️ कृपया अचूक १०-अंकी मोबाईल नंबर टाका.';
        }
        editMobile.focus();
        return;
      }
      if (!newName) {
        if (editStatus) {
          editStatus.style.display = 'block';
          editStatus.className = 'acct-status warn';
          editStatus.textContent = '⚠️ कृपया खेळाडूचे नाव लिहा.';
        }
        editName.focus();
        return;
      }

      const oldMobile = cleanMobile(currentProfile.mobile || inpMobile.value);
      const db = loadPlayersDB();
      const targetExisting = db[newMobile] || null;

      if (oldMobile && oldMobile !== newMobile && db[oldMobile] && !targetExisting) {
        const moved = Object.assign({}, db[oldMobile], {
          mobile: newMobile,
          name: newName,
          village: newVillage,
          updatedAt: new Date().toISOString()
        });
        db[newMobile] = moved;
        delete db[oldMobile];
        savePlayersDB(db);
        currentProfile.mobile = newMobile;
        currentProfile.name = newName;
        currentProfile.village = newVillage;
      } else if (targetExisting && oldMobile !== newMobile) {
        Object.assign(currentProfile, targetExisting, {
          mobile: newMobile,
          name: newName,
          village: newVillage
        });
      } else {
        currentProfile.mobile = newMobile;
        currentProfile.name = newName;
        currentProfile.village = newVillage;
      }

      inpMobile.value = newMobile;
      if (inpName) inpName.value = newName;
      if (inpVillage) inpVillage.value = newVillage;
      safeSet(LS_LAST_MOBILE, newMobile);

      if (editStatus) {
        editStatus.style.display = 'block';
        editStatus.className = 'acct-status new';
        editStatus.textContent = '⏳ सेव्ह होत आहे...';
      }

      const syncStatus = await persistAccount(false, false, 0, 0);
      lobbySyncChip.textContent = syncStatus;
      acctStatus.style.display = 'block';
      acctStatus.className = 'acct-status found';
      acctStatus.textContent = '✅ प्रोफाइल अपडेट झाले!';
      setProfileEditState(false);
      closeEditProfileModal();
    };
  }

  const savedLastMob = cleanMobile(safeGet(LS_LAST_MOBILE, ''));
  if (savedLastMob.length === 10) inpMobile.value = savedLastMob;

  inpMobile.addEventListener('input', () => {
    const cleaned = cleanMobile(inpMobile.value);
    if (inpMobile.value !== cleaned) inpMobile.value = cleaned;
    if (p1NewBox) p1NewBox.classList.add('hidden');
    if (cleaned.length < 10) p1Status.style.display = 'none';
  });
  inpMobile.addEventListener('keydown', e => {
    if (e.key === 'Enter') lookupAccountByMobile(inpMobile.value);
  });
  if (p1Name) {
    p1Name.addEventListener('keydown', e => {
      if (e.key === 'Enter') lookupAccountByMobile(inpMobile.value);
    });
  }
  document.getElementById('btn-lookup').onclick = () => lookupAccountByMobile(inpMobile.value);

  document.getElementById('btn-switch-acct').onclick = () => {
    inpMobile.value = '';
    if (inpName) inpName.value = '';
    if (p1Name) p1Name.value = '';
    if (p1Village) p1Village.value = VILLAGES[0].name;
    if (p1NewBox) p1NewBox.classList.add('hidden');
    p1Status.style.display = 'none';
    acctStatus.style.display = 'none';
    Object.assign(currentProfile, {
      mobile: '', name: '', village: VILLAGES[0].name,
      matches: 0, kills: 0, wins: 0, bestRank: 0, profileRank: 'सभासद', rankIdx: 0, updatedAt: ''
    });
    updateLobbyRankUI();
    setProfileEditState(false);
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

  // =========================================================================
  // 2. WEB AUDIO SFX ENGINE
  // =========================================================================
  let audioCtx = null;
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
    if (!G.soundOn || !audioCtx) return;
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
  // 3. THREE.JS SCENE & SHARED GAME STATE
  // =========================================================================
  let scene, camera, renderer, sunLight;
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

    scene.add(new THREE.HemisphereLight(0xdff4ff, 0x2f5e2e, 0.95));
    sunLight = new THREE.DirectionalLight(0xfff5d6, 1.15);
    sunLight.position.set(240, 340, 180);
    scene.add(sunLight);
  } catch (err) {
    const errBox = document.getElementById('engine-error');
    errBox.style.display = 'block';
    errBox.textContent = '⚠️ WebGL सुरू करता आले नाही: ' + err.message;
    return;
  }

  window.GameMap.buildWorld(scene);

  const playerAvatar = window.PlayerModels.createArticulatedSoldier(window.PlayerModels.PLAYER_DRESS, true);
  scene.add(playerAvatar.root);

  const G = {
    scene, camera, renderer, sunLight,
    gameState: 'lobby',
    isEvening: false,
    soundOn: true,
    pendingInteract: null,
    currentProfile,
    playerAvatar,
    player: {
      x: 0, y: 20, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: -0.1,
      hp: 100, armor: 0, medkits: 1, kills: 0,
      crouching: false, grounded: true, parachuting: false,
      slots: [null, null], activeSlot: 0, fireCd: 0
    },
    BOTS: [],
    LOOT: [],
    zone: { cx: 0, cz: 0, r: 470, startR: 470, tx: 0, tz: 0, tr: 300, phase: 0, timer: 34, shrinking: false, shrinkElapsed: 0 },
    redZone: { active: false, bombing: false, x: 0, z: 0, r: 60, timer: 24, bombTick: 0 },
    safeGet, safeSet, getRankScaling,
    initAudio, playTone, playShot, playBoom, playHit, playLoot,
    endMatch
  };

  // =========================================================================
  // 4. MATCH START, END & CONFETTI
  // =========================================================================
  function startMatchNow() {
    const mobile = cleanMobile(currentProfile.mobile || inpMobile.value);
    const name = (currentProfile.name || (inpName && inpName.value) || '').trim();
    const village = (currentProfile.village || (inpVillage && inpVillage.value) || '').trim();

    if (mobile.length !== 10) {
      showLobbyPage(1);
      p1Status.style.display = 'block';
      p1Status.className = 'acct-status warn';
      p1Status.textContent = '⚠️ खेळ सुरू करण्यासाठी १०-अंकी मोबाईल नंबर आवश्यक आहे!';
      inpMobile.focus();
      return;
    }
    if (!name || !village) {
      openEditProfileModal();
      return;
    }

    initAudio();
    persistAccount(false, false, 0, 0);
    window.GameEngine.resetMatchEntities();

    document.getElementById('lobby-screen').style.display = 'none';
    document.getElementById('end-modal').style.display = 'none';
    document.getElementById('hud').style.display = 'block';
    document.getElementById('hud-player').textContent = `👤 ${currentProfile.name} (${currentProfile.village})`;
    const rkNow = PROFILE_RANKS[currentProfile.rankIdx];
    document.getElementById('hud-rank').textContent = `${rkNow.icon} ${rkNow.name} (${rkNow.num}/१०)`;
    window.GameControls.updateHUD();
    G.gameState = 'playing';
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
    if (G.gameState !== 'playing') return;
    G.gameState = 'ended';
    window.GameControls.setScopeLevel(0);
    window.GameControls.updateScopeUI();
    document.getElementById('btn-cut-chute').style.display = 'none';
    const aliveBots = G.BOTS.filter(b => b.alive).length;
    const rankNum = won ? 1 : aliveBots + 1;

    if (won) playVictoryChime();
    const syncTextPromise = persistAccount(true, won, G.player.kills, rankNum);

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
    document.getElementById('end-kills').textContent = G.player.kills;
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

  document.getElementById('btn-start').onclick = () => startMatchNow();
  document.getElementById('btn-replay').onclick = () => { startConfetti(false); startMatchNow(); };
  document.getElementById('btn-lobby').onclick = () => {
    startConfetti(false); G.gameState = 'lobby';
    document.getElementById('end-modal').style.display = 'none';
    document.getElementById('hud').style.display = 'none';
    document.getElementById('lobby-screen').style.display = 'flex';
    if (acctStatus) acctStatus.style.display = 'none';
    if (currentProfile.matches > 0 && lobbySyncChip && lobbySyncChip.textContent.includes('पहिल्या मॅचनंतर')) {
      lobbySyncChip.textContent = '✅ खाते सेव्ह व सिंक आहे';
    }
    showLobbyPage(2);
    updateLobbyRankUI();
  };

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // Initialize Controls & Engine
  window.GameControls.init(G);
  window.GameEngine.init(G);
})();
