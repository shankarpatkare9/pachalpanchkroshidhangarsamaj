(function () {
  'use strict';

  const LS_LAYOUT = 'pachal_hud_layout_v11';

  const CAM_MODES = ['TPP', 'TPS', 'FPP'];

  const AMMO_INFO = {
    '9mm':    { label: '9mm गोळ्या (पेस्तूल)', short: '9mm',    dropStep: 15 },
    '7.62mm': { label: '7.62mm गोळ्या (AKM)', short: '7.62mm', dropStep: 20 },
    '5.56mm': { label: '5.56mm गोळ्या (M416)', short: '5.56mm', dropStep: 20 },
    '300':    { label: '.300 गोळ्या (AWM)',   short: '.300',   dropStep: 5  },
    '12g':    { label: '12G शेल (S12K)',      short: '12G',    dropStep: 8  }
  };

  const WEAPONS = {
    pistol: { id: 'pistol', name: 'पेस्तूल',     dmg: 18, mag: 15, reserve: 60,  rate: 0.32, range: 95,  heavy: false, ammoType: '9mm',    tier: 1 },
    akm:    { id: 'akm',    name: 'AKM',        dmg: 32, mag: 30, reserve: 120, rate: 0.13, range: 175, heavy: true,  ammoType: '7.62mm', tier: 3 },
    m416:   { id: 'm416',   name: 'M416',       dmg: 28, mag: 30, reserve: 120, rate: 0.11, range: 185, heavy: false, ammoType: '5.56mm', tier: 4 },
    awm:    { id: 'awm',    name: 'AWM स्नायपर', dmg: 85, mag: 5,  reserve: 25,  rate: 0.95, range: 320, heavy: true,  ammoType: '300',    tier: 5 },
    s12k:   { id: 's12k',   name: 'S12K शॉटगन', dmg: 52, mag: 8,  reserve: 40,  rate: 0.48, range: 55,  heavy: true,  ammoType: '12g',    tier: 2 }
  };

  const SCOPES = {
    '1x': { label: '1x', fov: 46, sens: 0.0036, tag: '1x रेड डॉट', rank: 1 },
    '2x': { label: '2x', fov: 34, sens: 0.0028, tag: '2x स्कोप',   rank: 2 },
    '4x': { label: '4x', fov: 22, sens: 0.0020, tag: '4x स्कोप',   rank: 3 },
    '6x': { label: '6x', fov: 15, sens: 0.0014, tag: '6x स्कोप',   rank: 4 },
    '8x': { label: '8x', fov: 11, sens: 0.0010, tag: '8x स्कोप',   rank: 5 }
  };

  // २ बॅग सिस्टीम: खिसा (80) -> लेव्हल १ बॅग (150) -> लेव्हल २ बॅग (250)
  const BAG_CAPACITIES = [80, 150, 250];
  const BAG_NAMES = ['खिसा (बॅग नाही)', 'लेव्हल १ बॅग', 'लेव्हल २ बॅग'];
  const SCOPE_ORDER = ['1x', '2x', '4x', '6x', '8x'];

  const DEFAULT_LAYOUT = {
    joy:       { x: 18, y: 82, s: 100, o: 100 },
    status:    { x: 50, y: 88, s: 94,  o: 100 },
    scope:     { x: 73, y: 69, s: 96,  o: 100 },
    med:       { x: 85, y: 69, s: 96,  o: 100 },
    reload:    { x: 71, y: 81, s: 96,  o: 100 },
    jump:      { x: 93, y: 74, s: 94,  o: 100 },
    crouch:    { x: 74, y: 92, s: 94,  o: 100 },
    fire:      { x: 88, y: 86, s: 100, o: 100 },
    bag:       { x: 10, y: 64, s: 94,  o: 100 },
    scopedrop: { x: 88, y: 58, s: 96,  o: 100 }
  };

  let G = null;
  let camModeIdx = 0;
  let scopeLevel = 0; // 0 = OFF, 1 = ON
  let selectedScope = '1x';
  let isEditingLayout = false;
  let selectedCtrlKey = null;
  let firingHeld = false;
  let openLootCrate = null;
  let uidCounter = 1;
  const joy = { x: 0, y: 0, touchId: null };
  const keys = {};

  let hudLayout = JSON.parse(JSON.stringify(DEFAULT_LAYOUT));

  function nextUid() {
    return 'it_' + (uidCounter++);
  }

  function createEmptyAmmoBag() {
    return { '9mm': 0, '7.62mm': 0, '5.56mm': 0, '300': 0, '12g': 0 };
  }

  function makeWeaponInstance(weaponId, ammo, scope) {
    const base = WEAPONS[weaponId] || WEAPONS.pistol;
    return {
      ...base,
      ammo: typeof ammo === 'number' ? ammo : base.mag,
      scope: (scope && SCOPES[scope]) ? scope : '1x'
    };
  }

  function ensureEntityInventory(ent) {
    if (!ent) return;
    if (typeof ent.bagLevel !== 'number') ent.bagLevel = 0;
    if (!ent.ammoBag) ent.ammoBag = createEmptyAmmoBag();
    Object.keys(AMMO_INFO).forEach(k => {
      if (typeof ent.ammoBag[k] !== 'number') ent.ammoBag[k] = 0;
    });
    if (!Array.isArray(ent.bagScopes)) ent.bagScopes = [];
    if (!Array.isArray(ent.slots)) ent.slots = [null, null];
    if (typeof ent.activeSlot !== 'number') ent.activeSlot = 0;
    if (typeof ent.medkits !== 'number') ent.medkits = 0;
    if (typeof ent.armor !== 'number') ent.armor = 0;
    ent.slots.forEach(w => {
      if (w && !w.scope) w.scope = '1x';
      if (w && !w.ammoType && WEAPONS[w.id]) w.ammoType = WEAPONS[w.id].ammoType;
    });
  }

  function getBagCapacity(ent) {
    ensureEntityInventory(ent);
    return BAG_CAPACITIES[Math.max(0, Math.min(2, ent.bagLevel || 0))];
  }

  function getTotalAmmo(ent) {
    ensureEntityInventory(ent);
    let total = 0;
    Object.keys(AMMO_INFO).forEach(k => { total += Math.max(0, ent.ammoBag[k] || 0); });
    return total;
  }

  // वजन नियम: बंदूक व आर्मर = 0 | 10 गोळ्या = 5 pts | 1 मेडकिट = 10 pts | 1 एक्स्ट्रा स्कोप = 15 pts
  function calcBagWeight(ent) {
    ensureEntityInventory(ent);
    const ammoW = Math.ceil(getTotalAmmo(ent) * 0.5);
    const medW = Math.max(0, ent.medkits || 0) * 10;
    const scopeW = ent.bagScopes.length * 15;
    return ammoW + medW + scopeW;
  }

  function getItemWeight(item) {
    if (!item) return 0;
    if (item.type === 'ammo') return Math.ceil((item.count || 0) * 0.5);
    if (item.type === 'med') return (item.count || 1) * 10;
    if (item.type === 'scope') return item.scope === '1x' ? 0 : 15;
    return 0;
  }

  function getWeaponReserve(ent, w) {
    if (!ent || !w) return 0;
    ensureEntityInventory(ent);
    return ent.ammoBag[w.ammoType] || 0;
  }

  function formatLootItemTitle(item) {
    if (!item) return '';
    if (item.type === 'weapon') {
      const wb = WEAPONS[item.weaponId] || WEAPONS.pistol;
      const scTxt = (item.scope && item.scope !== '1x') ? ` + ${item.scope}` : '';
      return `🔫 ${wb.name}${scTxt}`;
    }
    if (item.type === 'ammo') {
      const ai = AMMO_INFO[item.ammoType] || { label: item.ammoType };
      return `🔸 ${ai.label} × ${item.count}`;
    }
    if (item.type === 'scope') return `🔭 ${item.scope} स्कोप`;
    if (item.type === 'med') return `🩹 मेडकिट${item.count > 1 ? ' × ' + item.count : ''}`;
    if (item.type === 'armor') return `🛡️ आर्मर (${Math.ceil(item.value)})`;
    if (item.type === 'bag') return `🎒 ${BAG_NAMES[item.level] || 'बॅग'} (${BAG_CAPACITIES[item.level] || 150})`;
    return '📦 वस्तू';
  }

  function formatLootItemSub(item) {
    if (!item) return '';
    if (item.type === 'weapon') return `मॅगझीन: ${item.ammo} गोळ्या • वजन: 0`;
    if (item.type === 'ammo') return `वजन: ${getItemWeight(item)} pts`;
    if (item.type === 'scope') return `बंदुकीवर: 0 • बॅगेत: 15 pts`;
    if (item.type === 'med') return `HP +45 • वजन: ${getItemWeight(item)} pts`;
    if (item.type === 'armor') return `संरक्षण • वजन: 0`;
    if (item.type === 'bag') return `बॅग क्षमता: ${BAG_CAPACITIES[item.level]} pts`;
    return '';
  }

  function syncActiveWeaponScope() {
    if (!G || !G.player) return;
    ensureEntityInventory(G.player);
    const w = G.player.slots[G.player.activeSlot];
    selectedScope = (w && w.scope && SCOPES[w.scope]) ? w.scope : '1x';
    updateScopeUI();
  }

  // खेळाडू व बॉट्स दोघांसाठी समान उचलण्याचे नियम
  function tryPickupItem(ent, crate, idx, isPlayer) {
    if (!ent || !crate || crate.taken || !Array.isArray(crate.items)) return { ok: false };
    const item = crate.items[idx];
    if (!item) return { ok: false };
    ensureEntityInventory(ent);

    if (item.type === 'bag') {
      const curLv = ent.bagLevel || 0;
      if (item.level <= curLv) {
        return { ok: false, msg: 'तुमच्याकडे आधीच मोठी किंवा समान बॅग आहे!' };
      }
      ent.bagLevel = item.level;
      crate.items.splice(idx, 1);
      // लेव्हल १ वरून लेव्हल २ घेतली तर जुनी लेव्हल १ बॅग बॉक्समध्ये पडेल
      if (curLv >= 1) {
        crate.items.push({ uid: nextUid(), type: 'bag', level: curLv });
      }
      return { ok: true, msg: `🎒 ${BAG_NAMES[ent.bagLevel]} घेतली! (क्षमता ${getBagCapacity(ent)})` };
    }

    if (item.type === 'armor') {
      if ((ent.armor || 0) >= item.value) {
        return { ok: false, msg: 'तुमच्याकडे आधीच चांगला आर्मर आहे!' };
      }
      ent.armor = Math.min(100, item.value);
      crate.items.splice(idx, 1);
      return { ok: true, msg: `🛡️ आर्मर घातला (${Math.ceil(ent.armor)})` };
    }

    if (item.type === 'med') {
      const qty = item.count || 1;
      const free = getBagCapacity(ent) - calcBagWeight(ent);
      const canTake = Math.min(qty, Math.floor(free / 10));
      if (canTake <= 0) {
        return { ok: false, full: true, msg: 'बॅग फुल आहे! आधी काही वस्तू ड्रॉप करा' };
      }
      ent.medkits += canTake;
      const rem = qty - canTake;
      if (rem <= 0) crate.items.splice(idx, 1);
      else item.count = rem;
      return { ok: true, partial: rem > 0, msg: `🩹 मेडकिट (+${canTake}) घेतले` };
    }

    if (item.type === 'ammo') {
      const cap = getBagCapacity(ent);
      const nonAmmoW = (ent.medkits || 0) * 10 + ent.bagScopes.length * 15;
      const curAmmoTotal = getTotalAmmo(ent);
      const maxTotalAmmo = Math.max(0, (cap - nonAmmoW) * 2);
      const canTake = Math.min(item.count || 0, Math.max(0, maxTotalAmmo - curAmmoTotal));
      if (canTake <= 0) {
        return { ok: false, full: true, msg: 'बॅग फुल आहे! आधी काही वस्तू ड्रॉप करा' };
      }
      ent.ammoBag[item.ammoType] = (ent.ammoBag[item.ammoType] || 0) + canTake;
      item.count -= canTake;
      if (item.count <= 0) crate.items.splice(idx, 1);
      const shortNm = (AMMO_INFO[item.ammoType] && AMMO_INFO[item.ammoType].short) || item.ammoType;
      return { ok: true, partial: item.count > 0, msg: `🔸 ${shortNm} (+${canTake}) घेतल्या` };
    }

    if (item.type === 'scope') {
      const sc = item.scope;
      if (!SCOPES[sc] || sc === '1x') {
        crate.items.splice(idx, 1);
        return { ok: true };
      }
      const activeW = ent.slots[ent.activeSlot];
      // अ‍ॅक्टिव्ह बंदुकीवर 1x असेल तर थेट बंदुकीला लागेल (बॅगेत 0 वजन)
      if (activeW && (!activeW.scope || activeW.scope === '1x')) {
        activeW.scope = sc;
        crate.items.splice(idx, 1);
        if (isPlayer) syncActiveWeaponScope();
        return { ok: true, msg: `🔭 ${sc} स्कोप ${activeW.name} ला लावला!` };
      }
      const free = getBagCapacity(ent) - calcBagWeight(ent);
      if (free < 15) {
        // दुसऱ्या स्लॉटवरील बंदुकीला 1x असेल तर तिला लावता येईल (0 वजन)
        const otherIdx = ent.activeSlot === 0 ? 1 : 0;
        const otherW = ent.slots[otherIdx];
        if (otherW && (!otherW.scope || otherW.scope === '1x')) {
          otherW.scope = sc;
          crate.items.splice(idx, 1);
          return { ok: true, msg: `🔭 ${sc} स्कोप ${otherW.name} ला लावला!` };
        }
        return { ok: false, full: true, msg: 'बॅग फुल आहे! आधी काही वस्तू ड्रॉप करा' };
      }
      ent.bagScopes.push(sc);
      ent.bagScopes.sort((a, b) => SCOPE_ORDER.indexOf(a) - SCOPE_ORDER.indexOf(b));
      crate.items.splice(idx, 1);
      return { ok: true, msg: `🔭 ${sc} स्कोप बॅगेत घेतला` };
    }

    if (item.type === 'weapon') {
      const newW = makeWeaponInstance(item.weaponId, item.ammo, item.scope || '1x');
      crate.items.splice(idx, 1);

      if (!ent.slots[0]) {
        ent.slots[0] = newW;
        ent.activeSlot = 0;
      } else if (!ent.slots[1]) {
        ent.slots[1] = newW;
        ent.activeSlot = 1;
      } else {
        const oldW = ent.slots[ent.activeSlot];
        // जुन्या बंदुकीवरील एक्स्ट्रा स्कोप हरवणार नाही — नवीन बंदुकीला लागेल किंवा बॅगेत राहील
        if (oldW && oldW.scope && oldW.scope !== '1x') {
          if (newW.scope === '1x') {
            newW.scope = oldW.scope;
            oldW.scope = '1x';
          } else if (getBagCapacity(ent) - calcBagWeight(ent) >= 15) {
            ent.bagScopes.push(oldW.scope);
            ent.bagScopes.sort((a, b) => SCOPE_ORDER.indexOf(a) - SCOPE_ORDER.indexOf(b));
            oldW.scope = '1x';
          }
        }
        ent.slots[ent.activeSlot] = newW;
        if (oldW) {
          crate.items.push({
            uid: nextUid(),
            type: 'weapon',
            weaponId: oldW.id,
            ammo: oldW.ammo,
            scope: oldW.scope || '1x'
          });
        }
      }
      if (isPlayer) syncActiveWeaponScope();
      return { ok: true, msg: `🔫 ${newW.name} घेतली!` };
    }

    return { ok: false };
  }

  function getAvailableScopesForDropdown() {
    if (!G || !G.player) return ['1x'];
    ensureEntityInventory(G.player);
    const set = new Set(['1x']);
    const w = G.player.slots[G.player.activeSlot];
    if (w && w.scope && SCOPES[w.scope]) set.add(w.scope);
    G.player.bagScopes.forEach(sc => { if (SCOPES[sc]) set.add(sc); });
    return Array.from(set).sort((a, b) => SCOPE_ORDER.indexOf(a) - SCOPE_ORDER.indexOf(b));
  }

  function equipScopeOnActive(sc, bagIdx) {
    if (!G || !G.player) return;
    ensureEntityInventory(G.player);
    const w = G.player.slots[G.player.activeSlot];
    if (!w) {
      selectedScope = '1x';
      updateScopeUI();
      return;
    }
    const cur = w.scope || '1x';
    if (cur === sc) {
      syncActiveWeaponScope();
      renderBagModal();
      return;
    }
    if (sc === '1x') {
      if (cur !== '1x') {
        if (getBagCapacity(G.player) - calcBagWeight(G.player) < 15) {
          window.GameEngine.showBanner('बॅग फुल आहे! स्कोप काढण्यासाठी आधी जागा करा', 'rgba(185, 28, 28, 0.94)');
          return;
        }
        G.player.bagScopes.push(cur);
        G.player.bagScopes.sort((a, b) => SCOPE_ORDER.indexOf(a) - SCOPE_ORDER.indexOf(b));
      }
      w.scope = '1x';
    } else {
      const idx = (typeof bagIdx === 'number' && G.player.bagScopes[bagIdx] === sc)
        ? bagIdx
        : G.player.bagScopes.indexOf(sc);
      if (idx === -1) return;
      G.player.bagScopes.splice(idx, 1);
      if (cur !== '1x') {
        G.player.bagScopes.push(cur);
      }
      G.player.bagScopes.sort((a, b) => SCOPE_ORDER.indexOf(a) - SCOPE_ORDER.indexOf(b));
      w.scope = sc;
    }
    G.playTone(520, 0.08, 'sine', 0.08);
    syncActiveWeaponScope();
    updateHUD();
  }

  function dropWeaponFromSlot(slotIdx) {
    if (!G || !G.player) return;
    ensureEntityInventory(G.player);
    const w = G.player.slots[slotIdx];
    if (!w) return;

    let dropScope = w.scope || '1x';
    if (dropScope !== '1x' && getBagCapacity(G.player) - calcBagWeight(G.player) >= 15) {
      G.player.bagScopes.push(dropScope);
      G.player.bagScopes.sort((a, b) => SCOPE_ORDER.indexOf(a) - SCOPE_ORDER.indexOf(b));
      dropScope = '1x';
    }

    G.player.slots[slotIdx] = null;
    if (G.player.activeSlot === slotIdx) {
      const other = slotIdx === 0 ? 1 : 0;
      if (G.player.slots[other]) G.player.activeSlot = other;
      if (scopeLevel !== 0) scopeLevel = 0;
    }

    if (window.GameEngine && window.GameEngine.dropItemToGround) {
      window.GameEngine.dropItemToGround(
        G.player.x,
        G.player.z,
        { uid: nextUid(), type: 'weapon', weaponId: w.id, ammo: w.ammo, scope: dropScope },
        openLootCrate
      );
    }
    G.playTone(300, 0.09, 'triangle', 0.09);
    syncActiveWeaponScope();
    updateHUD();
    refreshLootPopup();
  }

  function dropScopeFromBag(bagIdx) {
    if (!G || !G.player) return;
    ensureEntityInventory(G.player);
    if (bagIdx < 0 || bagIdx >= G.player.bagScopes.length) return;
    const sc = G.player.bagScopes.splice(bagIdx, 1)[0];
    if (window.GameEngine && window.GameEngine.dropItemToGround) {
      window.GameEngine.dropItemToGround(
        G.player.x,
        G.player.z,
        { uid: nextUid(), type: 'scope', scope: sc },
        openLootCrate
      );
    }
    G.playTone(300, 0.08, 'triangle', 0.08);
    updateHUD();
    refreshLootPopup();
  }

  function dropAmmoFromBag(ammoType, amt) {
    if (!G || !G.player) return;
    ensureEntityInventory(G.player);
    const cur = G.player.ammoBag[ammoType] || 0;
    if (cur <= 0) return;
    const step = amt || (AMMO_INFO[ammoType] && AMMO_INFO[ammoType].dropStep) || 15;
    const dropCnt = Math.min(cur, step);
    G.player.ammoBag[ammoType] = cur - dropCnt;
    if (window.GameEngine && window.GameEngine.dropItemToGround) {
      window.GameEngine.dropItemToGround(
        G.player.x,
        G.player.z,
        { uid: nextUid(), type: 'ammo', ammoType, count: dropCnt },
        openLootCrate
      );
    }
    G.playTone(300, 0.08, 'triangle', 0.08);
    updateHUD();
    refreshLootPopup();
  }

  function dropMedkitFromBag() {
    if (!G || !G.player || G.player.medkits <= 0) return;
    G.player.medkits--;
    if (window.GameEngine && window.GameEngine.dropItemToGround) {
      window.GameEngine.dropItemToGround(
        G.player.x,
        G.player.z,
        { uid: nextUid(), type: 'med', count: 1 },
        openLootCrate
      );
    }
    G.playTone(300, 0.08, 'triangle', 0.08);
    updateHUD();
    refreshLootPopup();
  }

  // ==================== छोटा पारदर्शक लूट पॉपअप ====================
  function openLootPopup(crate) {
    if (!crate || crate.taken || !crate.items || crate.items.length === 0) {
      closeLootPopup();
      return;
    }
    openLootCrate = crate;
    const pop = document.getElementById('loot-popup');
    if (pop) pop.style.display = 'flex';
    refreshLootPopup();
  }

  function closeLootPopup() {
    openLootCrate = null;
    const pop = document.getElementById('loot-popup');
    if (pop) pop.style.display = 'none';
  }

  function refreshLootPopup() {
    const pop = document.getElementById('loot-popup');
    if (!pop || !openLootCrate) return;
    if (openLootCrate.taken || !openLootCrate.items || openLootCrate.items.length === 0) {
      closeLootPopup();
      return;
    }
    if (pop.style.display !== 'flex') return;

    const titleEl = document.getElementById('loot-pop-title');
    if (titleEl) {
      if (openLootCrate.isDeath) titleEl.textContent = `💀 ${openLootCrate.ownerName} चा बॉक्स (${openLootCrate.items.length})`;
      else if (openLootCrate.kind === 'drop') titleEl.textContent = `🎒 जमिनीवरील सामान (${openLootCrate.items.length})`;
      else titleEl.textContent = `📦 लूट बॉक्स (${openLootCrate.items.length})`;
    }

    const capEl = document.getElementById('loot-pop-cap');
    if (capEl && G && G.player) {
      const used = calcBagWeight(G.player);
      const cap = getBagCapacity(G.player);
      capEl.textContent = `🎒 ${BAG_NAMES[G.player.bagLevel || 0]}: ${used} / ${cap}`;
    }

    const listEl = document.getElementById('loot-pop-list');
    if (!listEl) return;
    listEl.innerHTML = '';

    openLootCrate.items.forEach((item, idx) => {
      const row = document.createElement('div');
      row.className = 'loot-row';

      const info = document.createElement('div');
      info.className = 'loot-row-info';

      const nm = document.createElement('div');
      nm.className = 'loot-row-name';
      nm.textContent = formatLootItemTitle(item);

      const sub = document.createElement('div');
      sub.className = 'loot-row-sub';
      sub.textContent = formatLootItemSub(item);

      info.appendChild(nm);
      info.appendChild(sub);

      const takeBtn = document.createElement('button');
      takeBtn.type = 'button';
      takeBtn.className = 'btn-loot-take';
      takeBtn.textContent = 'घ्या';

      const onTake = e => {
        e.stopPropagation();
        if (!openLootCrate) return;
        const res = tryPickupItem(G.player, openLootCrate, idx, true);
        if (res.ok) {
          G.playLoot();
          if (res.partial) {
            window.GameEngine.showBanner('बॅग फुल झाली! उरलेल्या गोळ्या बॉक्समध्येच राहिल्या', 'rgba(217, 119, 6, 0.94)');
          }
        } else if (res.msg) {
          window.GameEngine.showBanner(res.msg, 'rgba(185, 28, 28, 0.94)');
        }
        if (window.GameEngine && window.GameEngine.checkCrateEmpty) {
          window.GameEngine.checkCrateEmpty(openLootCrate);
        }
        updateHUD();
        refreshLootPopup();
      };

      row.onclick = onTake;
      takeBtn.onclick = onTake;

      row.appendChild(info);
      row.appendChild(takeBtn);
      listEl.appendChild(row);
    });
  }

  function takeAllFromOpenCrate() {
    if (!G || !G.player || !openLootCrate || openLootCrate.taken) return;
    ensureEntityInventory(G.player);
    let tookAny = false;
    let hitFull = false;

    // क्रम: आधी मोठी बॅग -> आर्मर -> रिकाम्या स्लॉटमध्ये बंदूक -> स्कोप -> मेडकिट -> गोळ्या
    const passes = ['bag', 'armor', 'weapon', 'scope', 'med', 'ammo'];
    passes.forEach(kind => {
      let safety = 30;
      for (let i = 0; i < openLootCrate.items.length && safety-- > 0; i++) {
        const it = openLootCrate.items[i];
        if (!it || it.type !== kind) continue;
        // 'सगळं घ्या' मध्ये दोन्ही स्लॉट भरलेले असल्यास चालू बंदूक आपोआप बदलणार नाही (मॅन्युअली सिलेक्ट करून बदलता येईल)
        if (kind === 'weapon' && G.player.slots[0] && G.player.slots[1]) continue;

        const beforeLen = openLootCrate.items.length;
        const res = tryPickupItem(G.player, openLootCrate, i, true);
        if (res.ok) {
          tookAny = true;
          if (res.partial) hitFull = true;
          if (openLootCrate.items.length < beforeLen) i--;
        } else if (res.full) {
          hitFull = true;
        }
      }
    });

    if (tookAny) G.playLoot();
    if (hitFull) {
      window.GameEngine.showBanner('बॅग फुल आहे! उरलेल्या वस्तू बॉक्समध्येच राहिल्या', 'rgba(185, 28, 28, 0.94)');
    } else if (!tookAny) {
      window.GameEngine.showBanner('बॉक्समधून आपोआप घेण्यासारखी जागा नाही — वस्तूवर टॅप करून निवडा', 'rgba(217, 119, 6, 0.94)');
    }

    if (window.GameEngine && window.GameEngine.checkCrateEmpty) {
      window.GameEngine.checkCrateEmpty(openLootCrate);
    }
    updateHUD();
    refreshLootPopup();
  }

  // ==================== स्कोप व बॅग UI ====================
  function renderScopeDropdown() {
    const menu = document.getElementById('scope-drop-menu');
    const lbl = document.getElementById('scope-drop-lbl');
    if (lbl) lbl.textContent = selectedScope;
    if (!menu) return;
    const list = getAvailableScopesForDropdown();
    menu.innerHTML = '';
    list.forEach(sc => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'scope-opt' + (sc === selectedScope ? ' active' : '');
      btn.textContent = sc;
      btn.onclick = e => {
        e.stopPropagation();
        menu.style.display = 'none';
        equipScopeOnActive(sc);
      };
      menu.appendChild(btn);
    });
  }

  function updateScopeUI() {
    if (!G) return;
    const ov = document.getElementById('scope-overlay');
    const lbl = document.getElementById('scope-lbl');
    const dropLbl = document.getElementById('scope-drop-lbl');
    const ch = document.getElementById('crosshair');
    const sb = document.getElementById('btn-scope');
    const tag = document.getElementById('scope-tag');
    const mode = CAM_MODES[camModeIdx];
    const baseFov = mode === 'FPP' ? 68 : mode === 'TPS' ? 54 : 62;
    const cfg = SCOPES[selectedScope] || SCOPES['1x'];

    if (dropLbl) dropLbl.textContent = cfg.label;

    if (scopeLevel === 0) {
      G.camera.fov = baseFov;
      if (ov) ov.style.display = 'none';
      if (ch) ch.style.display = 'block';
      if (lbl) lbl.textContent = cfg.label;
      if (sb) sb.classList.remove('scope-on');
    } else {
      G.camera.fov = cfg.fov;
      if (ov) ov.style.display = 'block';
      if (ch) ch.style.display = 'none';
      if (tag) tag.textContent = cfg.tag;
      if (lbl) lbl.textContent = 'बंद';
      if (sb) sb.classList.add('scope-on');
    }
    G.camera.updateProjectionMatrix();
  }

  function renderBagModal() {
    if (!G || !G.player) return;
    const modal = document.getElementById('bag-modal');
    if (!modal || modal.style.display !== 'flex') return;
    ensureEntityInventory(G.player);

    // १) बॅग क्षमता बार
    const used = calcBagWeight(G.player);
    const cap = getBagCapacity(G.player);
    const pct = Math.min(100, Math.round((used / cap) * 100));
    const lvEl = document.getElementById('bag-level-name');
    const txtEl = document.getElementById('bag-cap-text');
    const fillEl = document.getElementById('bag-cap-fill');
    if (lvEl) lvEl.textContent = `🎒 ${BAG_NAMES[G.player.bagLevel || 0]}`;
    if (txtEl) txtEl.textContent = `${used} / ${cap}`;
    if (fillEl) {
      fillEl.style.width = pct + '%';
      fillEl.style.background = pct >= 90
        ? '#ef4444'
        : pct >= 70
          ? 'linear-gradient(90deg,#f59e0b,#facc15)'
          : 'linear-gradient(90deg,#22c55e,#4ade80)';
    }

    // २) बंदुकीचे २ फ्लेक्सिबल स्लॉट्स + टाका बटण
    [0, 1].forEach(i => {
      const card = document.getElementById('bag-slot-' + i);
      const w = G.player.slots[i];
      if (!card) return;
      card.classList.toggle('active', G.player.activeSlot === i);
      const nEl = document.getElementById(`bag-w${i}-name`);
      const sEl = document.getElementById(`bag-w${i}-scope`);
      const aEl = document.getElementById(`bag-w${i}-ammo`);
      const dBtn = document.getElementById(`btn-drop-w${i}`);
      if (nEl) nEl.textContent = w ? w.name : 'रिकामा स्लॉट';
      if (sEl) sEl.textContent = w ? (w.scope || '1x') : '--';
      if (aEl) aEl.textContent = w ? `${w.ammo} / ${getWeaponReserve(G.player, w)}` : '--';
      if (dBtn) dBtn.style.display = w ? 'inline-block' : 'none';
    });

    // ३) बॅगेतील स्कोप्स (लावणे / टाकणे)
    const scList = document.getElementById('bag-scopes-list');
    if (scList) {
      scList.innerHTML = '';
      const activeW = G.player.slots[G.player.activeSlot];
      const activeSc = (activeW && activeW.scope) || '1x';

      // 1x नेहमी उपलब्ध
      const defChip = document.createElement('button');
      defChip.type = 'button';
      defChip.className = 'bag-chip' + (activeSc === '1x' ? ' active' : '');
      defChip.textContent = '🔭 1x (डिफॉल्ट)';
      defChip.onclick = () => equipScopeOnActive('1x');
      scList.appendChild(defChip);

      if (activeW && activeSc !== '1x') {
        const eqChip = document.createElement('button');
        eqChip.type = 'button';
        eqChip.className = 'bag-chip active';
        eqChip.textContent = `🔭 ${activeSc} (${activeW.name} वर)`;
        scList.appendChild(eqChip);
      }

      G.player.bagScopes.forEach((sc, idx) => {
        const wrap = document.createElement('div');
        wrap.className = 'bag-scope-wrap';

        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'bag-chip';
        chip.textContent = `🔭 ${sc} लावा`;
        chip.onclick = () => equipScopeOnActive(sc, idx);

        const dBtn = document.createElement('button');
        dBtn.type = 'button';
        dBtn.className = 'btn-drop-sm';
        dBtn.textContent = 'टाका';
        dBtn.onclick = e => {
          e.stopPropagation();
          dropScopeFromBag(idx);
        };

        wrap.appendChild(chip);
        wrap.appendChild(dBtn);
        scList.appendChild(wrap);
      });
    }

    // ४) बॅगेतील गोळ्या (Ammo + Drop)
    const ammoList = document.getElementById('bag-ammo-list');
    if (ammoList) {
      ammoList.innerHTML = '';
      let anyAmmo = false;
      Object.keys(AMMO_INFO).forEach(k => {
        const cnt = G.player.ammoBag[k] || 0;
        if (cnt <= 0) return;
        anyAmmo = true;
        const info = AMMO_INFO[k];
        const row = document.createElement('div');
        row.className = 'bag-item-row';

        const left = document.createElement('span');
        left.textContent = `🔸 ${info.label}: ${cnt} (${Math.ceil(cnt * 0.5)} pts)`;

        const btns = document.createElement('div');
        btns.className = 'bag-row-btns';

        const dStep = document.createElement('button');
        dStep.type = 'button';
        dStep.className = 'btn-drop-sm';
        dStep.textContent = `-${Math.min(cnt, info.dropStep)} टाका`;
        dStep.onclick = () => dropAmmoFromBag(k, info.dropStep);

        const dAll = document.createElement('button');
        dAll.type = 'button';
        dAll.className = 'btn-drop-sm';
        dAll.textContent = 'सर्व टाका';
        dAll.onclick = () => dropAmmoFromBag(k, cnt);

        btns.appendChild(dStep);
        if (cnt > info.dropStep) btns.appendChild(dAll);
        row.appendChild(left);
        row.appendChild(btns);
        ammoList.appendChild(row);
      });
      if (!anyAmmo) {
        const note = document.createElement('div');
        note.className = 'bag-empty-note';
        note.textContent = 'बॅगेत अतिरिक्त गोळ्या नाहीत';
        ammoList.appendChild(note);
      }
    }

    // ५) उपचार व संरक्षण (मेडकिट वापरा/टाका + आर्मर)
    const itList = document.getElementById('bag-items-list');
    if (itList) {
      itList.innerHTML = '';

      const medRow = document.createElement('div');
      medRow.className = 'bag-item-row';
      const medLeft = document.createElement('span');
      medLeft.textContent = `🩹 मेडकिट: ${G.player.medkits} (${G.player.medkits * 10} pts)`;
      const medBtns = document.createElement('div');
      medBtns.className = 'bag-row-btns';

      const useBtn = document.createElement('button');
      useBtn.type = 'button';
      useBtn.className = 'btn-use-sm';
      useBtn.textContent = 'वापरा';
      useBtn.onclick = () => { useMedkit(); renderBagModal(); };

      const dropMedBtn = document.createElement('button');
      dropMedBtn.type = 'button';
      dropMedBtn.className = 'btn-drop-sm';
      dropMedBtn.textContent = '१ टाका';
      dropMedBtn.onclick = () => dropMedkitFromBag();

      if (G.player.medkits > 0) {
        medBtns.appendChild(useBtn);
        medBtns.appendChild(dropMedBtn);
      }
      medRow.appendChild(medLeft);
      medRow.appendChild(medBtns);
      itList.appendChild(medRow);

      const armRow = document.createElement('div');
      armRow.className = 'bag-item-row';
      const armLeft = document.createElement('span');
      armLeft.textContent = `🛡️ आर्मर: ${Math.ceil(G.player.armor)} / 100 (वजन: 0)`;
      armRow.appendChild(armLeft);
      itList.appendChild(armRow);
    }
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
    if (!G || !G.player) return;
    ensureEntityInventory(G.player);
    document.getElementById('hud-alive').textContent = G.BOTS.filter(b => b.alive).length + 1;
    document.getElementById('hud-kills').textContent = G.player.kills;
    document.getElementById('hud-hp').textContent = Math.ceil(G.player.hp);
    document.getElementById('hud-armor').textContent = Math.ceil(G.player.armor);
    document.getElementById('hud-med').textContent = G.player.medkits;

    const bagLbl = document.getElementById('bag-hud-lbl');
    if (bagLbl) {
      bagLbl.textContent = G.player.bagLevel === 2 ? 'बॅग 2' : (G.player.bagLevel === 1 ? 'बॅग 1' : 'बॅग');
    }

    const fill = document.getElementById('hp-fill');
    fill.style.width = G.player.hp + '%';
    fill.style.background = G.player.hp > 40 ? 'linear-gradient(90deg,#22c55e,#4ade80)' : '#ef4444';

    [0, 1].forEach(i => {
      const el = document.getElementById('slot-' + i), w = G.player.slots[i];
      el.classList.toggle('active', G.player.activeSlot === i);
      el.querySelector('.wn').textContent = w ? w.name : 'रिकामा स्लॉट';
      const res = w ? getWeaponReserve(G.player, w) : 0;
      if (w) w.reserve = res;
      el.querySelector('.wa').textContent = w ? `${w.ammo} / ${res}` : '--';
    });

    renderScopeDropdown();
    renderBagModal();
    refreshLootPopup();
  }

  function reloadWeapon() {
    if (!G || !G.player) return;
    ensureEntityInventory(G.player);
    const w = G.player.slots[G.player.activeSlot];
    if (!w) return;
    const avail = G.player.ammoBag[w.ammoType] || 0;
    if (avail <= 0 || w.ammo >= w.mag) return;
    if (scopeLevel !== 0) { scopeLevel = 0; updateScopeUI(); }
    const need = Math.min(w.mag - w.ammo, avail);
    w.ammo += need;
    G.player.ammoBag[w.ammoType] = avail - need;
    w.reserve = G.player.ammoBag[w.ammoType];
    G.playTone(440, 0.1, 'square', 0.08);
    updateHUD();
  }

  function useMedkit() {
    if (!G || !G.player) return;
    if (G.player.medkits <= 0 || G.player.hp >= 100) return;
    G.player.medkits--;
    G.player.hp = Math.min(100, G.player.hp + 45);
    G.playTone(560, 0.18, 'sine', 0.12);
    updateHUD();
  }

  // Multi-touch सुरक्षित बाइंडिंग (जॉयस्टिक + फायर सोबत इतर बटणे लगेच चालण्यासाठी)
  function bindMultiTouch(el, handler) {
    if (!el) return;
    let lastTouchTime = 0;
    el.addEventListener('touchstart', e => {
      if (isEditingLayout) return;
      e.preventDefault();
      e.stopPropagation();
      lastTouchTime = Date.now();
      if (G) G.initAudio();
      handler(e);
    }, { passive: false });
    el.addEventListener('click', e => {
      if (isEditingLayout) return;
      if (Date.now() - lastTouchTime < 400) return;
      handler(e);
    });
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
        const k = el.dataset.key;
        if (!hudLayout[k] && DEFAULT_LAYOUT[k]) hudLayout[k] = { ...DEFAULT_LAYOUT[k] };
        const cfg = hudLayout[k] || DEFAULT_LAYOUT[k];
        if (!cfg) return;
        el.style.left = cfg.x + '%';
        el.style.top = cfg.y + '%';
        el.style.right = 'auto';
        el.style.bottom = 'auto';
        el.style.transform = `translate(-50%, -50%) scale(${(cfg.s || 100) / 100})`;
        el.style.opacity = (cfg.o || 100) / 100;
      });
    }
    applyLayout();

    function selectCtrl(key) {
      selectedCtrlKey = key;
      ctrlEls.forEach(el => el.classList.toggle('selected', el.dataset.key === key));
      const cfg = hudLayout[key] || DEFAULT_LAYOUT[key];
      if (!cfg) return;
      document.getElementById('sl-size').value = cfg.s;
      document.getElementById('lbl-size').textContent = cfg.s + '%';
      document.getElementById('sl-op').value = cfg.o;
      document.getElementById('lbl-op').textContent = cfg.o + '%';
    }

    function openLayoutEditor() {
      isEditingLayout = true;
      closeLootPopup();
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
      if (!selectedCtrlKey || !hudLayout[selectedCtrlKey]) return;
      hudLayout[selectedCtrlKey].s = Number(e.target.value);
      document.getElementById('lbl-size').textContent = e.target.value + '%';
      applyLayout();
    });
    document.getElementById('sl-op').addEventListener('input', e => {
      if (!selectedCtrlKey || !hudLayout[selectedCtrlKey]) return;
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
    const btnInGameLayout = document.getElementById('btn-hud-layout-ingame');
    if (btnInGameLayout) btnInGameLayout.onclick = () => openLayoutEditor();

    let dragCtrl = null;
    ctrlEls.forEach(el => {
      el.addEventListener('pointerdown', e => {
        if (!isEditingLayout) return;
        e.stopPropagation(); dragCtrl = el.dataset.key; selectCtrl(dragCtrl);
      });
    });
    window.addEventListener('pointermove', e => {
      if (!isEditingLayout || !dragCtrl || !hudLayout[dragCtrl]) return;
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
      const cfg = SCOPES[selectedScope] || SCOPES['1x'];
      const sens = scopeLevel ? cfg.sens : 0.0048;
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
    G.renderer.domElement.addEventListener('touchcancel', () => { lookTouchId = null; });
    G.renderer.domElement.addEventListener('mousedown', e => {
      if (G.gameState !== 'playing' || isEditingLayout) return;
      G.initAudio();
      if (e.button === 2) { scopeLevel = scopeLevel ? 0 : 1; updateScopeUI(); return; }
      lookMouse = true; lx = e.clientX; ly = e.clientY;
    });
    G.renderer.domElement.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('mousemove', e => {
      if (!lookMouse || G.gameState !== 'playing' || isEditingLayout) return;
      const cfg = SCOPES[selectedScope] || SCOPES['1x'];
      const sens = scopeLevel ? cfg.sens : 0.0045;
      G.player.yaw -= (e.clientX - lx) * sens;
      G.player.pitch = Math.max(-0.85, Math.min(0.65, G.player.pitch - (e.clientY - ly) * sens));
      lx = e.clientX; ly = e.clientY;
    });
    window.addEventListener('mouseup', () => { lookMouse = false; });

    // Fire Button (Multi-touch)
    let fireTouchId = null;
    const fBtn = document.getElementById('btn-fire');
    fBtn.addEventListener('touchstart', e => {
      if (isEditingLayout) return;
      e.preventDefault(); e.stopPropagation(); G.initAudio();
      fireTouchId = e.changedTouches[0].identifier;
      firingHeld = true; window.GameEngine.firePlayerWeapon();
    }, { passive: false });
    fBtn.addEventListener('touchend', e => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === fireTouchId) { fireTouchId = null; firingHeld = false; }
      }
    });
    fBtn.addEventListener('touchcancel', () => { fireTouchId = null; firingHeld = false; });
    fBtn.addEventListener('mousedown', () => {
      if (!isEditingLayout) { firingHeld = true; window.GameEngine.firePlayerWeapon(); }
    });
    window.addEventListener('mouseup', () => { firingHeld = false; });

    // Keyboard Controls
    const bigMapModal = document.getElementById('bigmap-modal');
    const bagModal = document.getElementById('bag-modal');
    window.addEventListener('keydown', e => {
      keys[e.code] = true;
      if (G.gameState !== 'playing') return;
      if (e.code === 'KeyR') reloadWeapon();
      if (e.code === 'KeyH') useMedkit();
      if (e.code === 'KeyC') G.player.crouching = !G.player.crouching;
      if (e.code === 'KeyV') cycleCamView();
      if (e.code === 'KeyQ') { scopeLevel = scopeLevel ? 0 : 1; updateScopeUI(); }
      if (e.code === 'KeyB' || e.code === 'Tab') {
        e.preventDefault();
        if (bagModal) {
          const open = bagModal.style.display === 'flex';
          bagModal.style.display = open ? 'none' : 'flex';
          if (!open) { scopeLevel = 0; updateScopeUI(); renderBagModal(); }
        }
      }
      if (e.code === 'KeyF' || e.code === 'KeyE') {
        if (G.pendingInteract && G.pendingInteract.obj) {
          if (openLootCrate === G.pendingInteract.obj) closeLootPopup();
          else openLootPopup(G.pendingInteract.obj);
        }
      }
      if (e.code === 'Space' && G.player.grounded) { G.player.vy = 8.4; G.player.grounded = false; }
      if (e.code === 'KeyM') {
        const open = bigMapModal.style.display === 'flex';
        if (!open) window.GameMap.drawMapCanvas(document.getElementById('bigmap-canvas'), true, G);
        bigMapModal.style.display = open ? 'none' : 'flex';
      }
    });
    window.addEventListener('keyup', e => { keys[e.code] = false; });

    // HUD Action Buttons (Multi-touch enabled)
    bindMultiTouch(document.getElementById('btn-scope'), () => {
      if (!G.player.slots[G.player.activeSlot]) return;
      scopeLevel = scopeLevel ? 0 : 1;
      updateScopeUI();
    });
    bindMultiTouch(document.getElementById('btn-med'), () => useMedkit());
    bindMultiTouch(document.getElementById('btn-reload'), () => reloadWeapon());
    bindMultiTouch(document.getElementById('btn-jump'), () => {
      if (G.player.grounded) { G.player.vy = 8.4; G.player.grounded = false; }
    });
    bindMultiTouch(document.getElementById('btn-crouch'), () => {
      G.player.crouching = !G.player.crouching;
    });
    bindMultiTouch(document.getElementById('slot-0'), () => {
      if (G.player.slots[0]) {
        G.player.activeSlot = 0;
        if (scopeLevel !== 0) scopeLevel = 0;
        syncActiveWeaponScope();
        updateHUD();
      }
    });
    bindMultiTouch(document.getElementById('slot-1'), () => {
      if (G.player.slots[1]) {
        G.player.activeSlot = 1;
        if (scopeLevel !== 0) scopeLevel = 0;
        syncActiveWeaponScope();
        updateHUD();
      }
    });

    // बॅग बटण आणि पॉपअप
    bindMultiTouch(document.getElementById('btn-bag'), () => {
      if (!bagModal) return;
      const open = bagModal.style.display === 'flex';
      bagModal.style.display = open ? 'none' : 'flex';
      if (!open) {
        if (scopeLevel !== 0) { scopeLevel = 0; updateScopeUI(); }
        renderBagModal();
      }
    });
    const btnCloseBag = document.getElementById('btn-close-bag');
    if (btnCloseBag) btnCloseBag.onclick = () => { if (bagModal) bagModal.style.display = 'none'; };

    const bagSlot0 = document.getElementById('bag-slot-0');
    const bagSlot1 = document.getElementById('bag-slot-1');
    if (bagSlot0) bagSlot0.onclick = () => { if (G.player.slots[0]) { G.player.activeSlot = 0; syncActiveWeaponScope(); updateHUD(); } };
    if (bagSlot1) bagSlot1.onclick = () => { if (G.player.slots[1]) { G.player.activeSlot = 1; syncActiveWeaponScope(); updateHUD(); } };

    const btnDropW0 = document.getElementById('btn-drop-w0');
    const btnDropW1 = document.getElementById('btn-drop-w1');
    if (btnDropW0) btnDropW0.onclick = e => { e.stopPropagation(); dropWeaponFromSlot(0); };
    if (btnDropW1) btnDropW1.onclick = e => { e.stopPropagation(); dropWeaponFromSlot(1); };

    const btnSwap = document.getElementById('btn-swap-weapons');
    if (btnSwap) {
      btnSwap.onclick = () => {
        const tmp = G.player.slots[0];
        G.player.slots[0] = G.player.slots[1];
        G.player.slots[1] = tmp;
        syncActiveWeaponScope();
        updateHUD();
      };
    }

    // स्कोप ड्रॉपडाऊन
    const btnScopeDrop = document.getElementById('btn-scope-drop');
    const scopeDropMenu = document.getElementById('scope-drop-menu');
    bindMultiTouch(btnScopeDrop, () => {
      if (!scopeDropMenu) return;
      const open = scopeDropMenu.style.display === 'flex';
      renderScopeDropdown();
      scopeDropMenu.style.display = open ? 'none' : 'flex';
    });

    // छोटा लूट पॉपअप बटणे
    bindMultiTouch(document.getElementById('btn-interact'), () => {
      if (!G.pendingInteract || !G.pendingInteract.obj) return;
      if (openLootCrate === G.pendingInteract.obj) closeLootPopup();
      else openLootPopup(G.pendingInteract.obj);
    });
    const btnLootAll = document.getElementById('btn-loot-all');
    if (btnLootAll) btnLootAll.onclick = e => { e.stopPropagation(); takeAllFromOpenCrate(); };
    const btnLootClose = document.getElementById('btn-loot-close');
    if (btnLootClose) btnLootClose.onclick = e => { e.stopPropagation(); closeLootPopup(); };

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

    document.getElementById('minimap-wrap').onclick = () => {
      window.GameMap.drawMapCanvas(document.getElementById('bigmap-canvas'), true, G);
      bigMapModal.style.display = 'flex';
    };
    document.getElementById('btn-close-bigmap').onclick = () => { bigMapModal.style.display = 'none'; };

    renderScopeDropdown();
  }

  window.GameControls = {
    WEAPONS,
    AMMO_INFO,
    SCOPES,
    BAG_CAPACITIES,
    BAG_NAMES,
    CAM_MODES,
    init,
    nextUid,
    createEmptyAmmoBag,
    makeWeaponInstance,
    ensureEntityInventory,
    getBagCapacity,
    calcBagWeight,
    getItemWeight,
    getTotalAmmo,
    getWeaponReserve,
    tryPickupItem,
    syncActiveWeaponScope,
    openLootPopup,
    closeLootPopup,
    refreshLootPopup,
    getOpenLootCrate: () => openLootCrate,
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
    setScopeLevel: v => { scopeLevel = v ? 1 : 0; },
    getCamModeIdx: () => camModeIdx,
    setCamModeIdx: v => { camModeIdx = v; }
  };
})();
