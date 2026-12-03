/* ==========================================================================
   TRANG TẠO THIỆP CÁ NHÂN
   ========================================================================== */
(() => {
  'use strict';

  const A = window.Admin;
  const { W, S, store, h, toast } = A;
  const $ = (s) => document.querySelector(s);

  A.initPage('tao-thiep');

  const SIDE_MEMO = 'thiep-cuoi.lastSide';
  const PREFIXES = ['Anh', 'Chị', 'Bạn', 'Em', 'Anh chị', 'Cô chú', 'Ông bà', 'Bác', 'Gia đình'];
  const SUFFIXES = ['& người thương', 'và gia đình'];
  // mọi danh xưng có thể đứng đầu tên (cụm dài trước) — để đổi danh xưng khi bấm chip
  const KNOWN_PREFIXES = ['quý khách', 'quý vị', 'gia đình', 'vợ chồng', 'ông bà', 'cô chú', 'cô dượng', 'chú thím',
    'cậu mợ', 'dì dượng', 'anh chị', 'thầy cô', 'bác', 'anh', 'chị', 'em', 'bạn', 'cô', 'chú', 'dì', 'cậu', 'mợ',
    'thím', 'dượng', 'ông', 'bà', 'thầy', 'cụ', 'sếp'];

  const cap = (s) => (s ? s.charAt(0).toLocaleUpperCase('vi') + s.slice(1) : s);
  const localUrl = (g) => 'index.html?' + S.inviteQuery(g);

  function memo(side) {
    try {
      if (side) sessionStorage.setItem(SIDE_MEMO, side);
      return sessionStorage.getItem(SIDE_MEMO);
    } catch (e) { return null; }
  }

  /* ---------------- chọn nhà trai / nhà gái ---------------- */
  function buildSidePick(box, name, onChange) {
    Object.keys(W.sides).forEach((k) => {
      const ev = S.eventInfo(k);
      const input = h('input', { type: 'radio', name, value: k });
      input.addEventListener('change', () => { memo(k); onChange(); });
      box.appendChild(h('label', { class: 'side-card side-card--' + k },
        input,
        h('span', { class: 'side-card__body' },
          h('span', { class: 'side-card__name' }, ev.side.label + ' · ' + ev.side.ceremony),
          h('span', { class: 'side-card__meta' }, ev.side.time + ' · ' + ev.side.weekday + ', ' + ev.dateText),
          h('span', { class: 'side-card__meta' }, ev.side.venue)
        )
      ));
    });
  }
  const pickedSide = (name) => (document.querySelector('input[name="' + name + '"]:checked') || {}).value || W.defaultSide;
  function setSide(name, key) {
    const r = document.querySelector('input[name="' + name + '"][value="' + S.sideKey(key) + '"]');
    if (r) r.checked = true;
  }

  /* ---------------- xem trước trong khung điện thoại ---------------- */
  const frame = $('#previewFrame');
  const screen = $('#phoneScreen');
  let previewTimer = 0;
  let previewShown = frame.getAttribute('src');

  function showPreview(g) {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => {
      const url = A.previewUrl(g);
      $('#previewOpen').href = localUrl(g);
      if (url === previewShown) return;
      previewShown = url;
      // replace() để nút Quay lại của trình duyệt không bị "kẹt" trong khung xem trước
      try { frame.contentWindow.location.replace(url); } catch (e) { frame.src = url; }
    }, 450);
  }

  if ('ResizeObserver' in window) {
    new ResizeObserver(() => {
      screen.style.setProperty('--k', (screen.clientWidth / 390).toFixed(4));
    }).observe(screen);
  } else {
    screen.style.setProperty('--k', (screen.clientWidth / 390).toFixed(4));
  }

  /* ================================================================
     MỘT KHÁCH
     ================================================================ */
  const form = $('#form');
  const nameIn = $('#name');
  const pronounIn = $('#pronoun');
  const messageIn = $('#message');
  const groupIn = $('#group');
  const phoneIn = $('#phone');
  const noteIn = $('#note');
  let editId = null;
  let pronounTouched = false;

  buildSidePick($('#sidePick'), 'side', () => { refreshSingle(); });

  // chip danh xưng: thay danh xưng đang có ở đầu tên
  PREFIXES.forEach((p) => {
    $('#prefixChips').appendChild(h('button', {
      class: 'chip', type: 'button',
      onclick: () => {
        let rest = S.tidy(nameIn.value);
        const low = rest.toLowerCase();
        const found = KNOWN_PREFIXES.find((k) => low === k || low.startsWith(k + ' '));
        if (found) rest = rest.slice(found.length).trim();
        nameIn.value = p + ' ' + rest;
        nameIn.focus();
        nameIn.setSelectionRange(nameIn.value.length, nameIn.value.length);
        refreshSingle();
      }
    }, p));
  });
  // chip đi kèm: bấm lần nữa để bỏ
  SUFFIXES.forEach((sfx) => {
    $('#suffixChips').appendChild(h('button', {
      class: 'chip chip--soft', type: 'button',
      onclick: () => {
        let v = S.tidy(nameIn.value);
        const has = v.toLowerCase().endsWith(sfx.toLowerCase());
        SUFFIXES.forEach((x) => {
          if (v.toLowerCase().endsWith(x.toLowerCase())) v = v.slice(0, -x.length).trim();
        });
        nameIn.value = has ? v : (v ? v + ' ' : '') + sfx;
        nameIn.focus();
        if (has) nameIn.setSelectionRange(nameIn.value.length, nameIn.value.length);
        else nameIn.setSelectionRange(0, Math.max(0, nameIn.value.length - sfx.length - 1));
        refreshSingle();
      }
    }, '+ ' + sfx));
  });

  function fillGroups() {
    $('#groupList').replaceChildren(...store.groups().map((g) => h('option', { value: g })));
  }

  function currentGuest() {
    const name = S.tidy(nameIn.value, 80);
    return {
      id: editId || undefined,
      name: cap(name),
      side: pickedSide('side'),
      pronoun: S.tidy(pronounIn.value, 40) || S.detectPronoun(name),
      message: messageIn.value.trim(),
      group: S.tidy(groupIn.value, 40),
      phone: S.tidy(phoneIn.value, 30),
      note: noteIn.value.trim()
    };
  }

  function refreshSingle() {
    const name = S.tidy(nameIn.value);
    const auto = S.detectPronoun(name);
    if (!pronounTouched) pronounIn.value = auto;
    $('#pronounAuto').hidden = !pronounTouched || S.tidy(pronounIn.value) === auto;

    const x = S.tidy(pronounIn.value) || (name ? auto : W.defaultPronoun);
    const sample = $('#pronounSample');
    sample.replaceChildren('“Sự hiện diện của ', h('b', {}, x), ' là niềm vinh hạnh của gia đình chúng tôi.”');

    $('#msgCount').textContent = messageIn.value.length + ' / 300';
    if (name) $('#nameError').hidden = true;

    const side = pickedSide('side');
    const dup = $('#dupWarn');
    if (name && store.exists(name, side, editId)) {
      dup.hidden = false;
      dup.querySelector('span').textContent = 'Đã có khách “' + name + '” bên ' + W.sides[side].label.toLowerCase() + '. Vẫn lưu được nếu đây là người khác.';
    } else {
      dup.hidden = true;
    }

    showPreview(currentGuest());
  }

  nameIn.addEventListener('input', refreshSingle);
  messageIn.addEventListener('input', refreshSingle);
  pronounIn.addEventListener('input', () => {
    pronounTouched = S.tidy(pronounIn.value) !== '';
    refreshSingle();
  });
  $('#pronounAuto').addEventListener('click', () => {
    pronounTouched = false;
    refreshSingle();
    pronounIn.focus();
  });

  function setMode(id) {
    editId = id || null;
    const editing = Boolean(editId);
    $('#pageTitle').textContent = editing ? 'Sửa thiệp mời' : 'Tạo thiệp mời';
    $('#modeEyebrow').textContent = editing ? 'Đang sửa' : 'Thiệp cá nhân';
    $('#saveBtn span').textContent = editing ? 'Lưu thay đổi' : 'Lưu & tạo link';
    $('#cancelEdit').hidden = !editing;
    $('#cancelEdit').textContent = editing ? 'Về danh sách' : 'Huỷ sửa';
    $('#tabs').hidden = editing;
    const url = new URL(location.href);
    if (editing) url.searchParams.set('id', editId); else url.searchParams.delete('id');
    history.replaceState(null, '', url.pathname + url.search + url.hash);
  }

  function loadGuest(g) {
    setSide('side', g.side);
    nameIn.value = g.name;
    pronounIn.value = g.pronoun || S.detectPronoun(g.name);
    pronounTouched = pronounIn.value !== S.detectPronoun(g.name);
    messageIn.value = g.message;
    groupIn.value = g.group;
    phoneIn.value = g.phone;
    noteIn.value = g.note;
    $('#more').open = Boolean(g.group || g.phone || g.note);
    setMode(g.id);
    refreshSingle();
  }

  function resetForm() {
    const side = pickedSide('side');
    form.reset();
    setSide('side', side);
    pronounTouched = false;
    $('#result').hidden = true;
    $('#nameError').hidden = true;
    setMode(null);
    refreshSingle();
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = currentGuest();
    if (!data.name) {
      $('#nameError').hidden = false;
      nameIn.focus();
      return;
    }
    const wasEditing = Boolean(editId);
    const g = store.upsert(data);
    if (!g) return;
    nameIn.value = g.name;
    fillGroups();
    setMode(g.id); // lưu lần sau sẽ cập nhật đúng khách này, không tạo trùng
    refreshSingle();
    showResult(g, wasEditing);
  });

  $('#resetBtn').addEventListener('click', () => { resetForm(); nameIn.focus(); });

  /* ---------------- kết quả ---------------- */
  let resultGuest = null;

  function showResult(g, updated) {
    resultGuest = g;
    $('#resTitle').textContent = (updated ? 'Đã lưu thay đổi · ' : 'Thiệp cho ') + g.name + (updated ? '' : ' đã sẵn sàng');
    $('#resSub').textContent = updated
      ? 'Link cũ vẫn mở được, nhưng nên gửi lại link mới nếu đã sửa tên hoặc lời nhắn.'
      : 'Đã lưu vào danh sách khách mời. Gửi link hoặc lời mời dưới đây cho khách.';
    $('#resLink').value = A.linkFor(g);
    $('#resMsg').textContent = A.messageFor(g);
    $('#resOpen').href = localUrl(g);
    $('#resShare').hidden = !A.canShare();
    const box = $('#result');
    box.hidden = false;
    box.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
    box.focus({ preventScroll: true });
  }

  const markSentAction = () => {
    const cur = resultGuest && store.get(resultGuest.id);
    return cur && !cur.sent
      ? { action: { label: 'Đánh dấu đã gửi', run: () => { store.update(cur.id, { sent: true }); toast('Đã đánh dấu đã gửi.'); } }, duration: 6000 }
      : {};
  };

  $('#resCopyLink').addEventListener('click', async () => {
    const ok = await A.copy($('#resLink').value);
    toast(ok ? 'Đã sao chép link.' : 'Không sao chép được — hãy chọn ô link và sao chép thủ công.', { error: !ok });
  });
  $('#resLink').addEventListener('focus', (e) => e.target.select());
  $('#resCopyMsg').addEventListener('click', async () => {
    const ok = await A.copy($('#resMsg').textContent);
    if (!ok) return toast('Không sao chép được.', { error: true });
    toast('Đã sao chép lời mời. Dán vào Zalo / Messenger để gửi.', markSentAction());
  });
  $('#resShare').addEventListener('click', async () => {
    if (resultGuest && await A.share(resultGuest)) toast('Đã chia sẻ.', markSentAction());
  });
  $('#resNew').addEventListener('click', () => {
    resetForm();
    window.scrollTo({ top: 0, behavior: 'auto' });
    nameIn.focus();
  });

  /* ================================================================
     NHIỀU KHÁCH
     ================================================================ */
  const bulkIn = $('#bulkInput');
  const bulkGroupIn = $('#bulkGroup');
  let bulkRows = [];
  let bulkTimer = 0;

  buildSidePick($('#bulkSidePick'), 'bulkSide', () => refreshBulk());

  const PHONE_RE = /^[+(]?\d[\d\s.()-]{6,}$/;

  function parseBulk(text, side, commonGroup) {
    const seen = new Set();
    const rows = [];
    let first = true;
    text.split(/\r?\n/).forEach((line) => {
      if (!line.trim()) return;
      let cells = line.split(/\t|\|/).map((c) => S.tidy(c));
      // dòng tiêu đề khi dán từ Excel
      if (first && /^(stt|tên|ten|họ tên|họ và tên|name)\b/i.test(cells[0] || cells[1] || '')) { first = false; return; }
      first = false;
      // bỏ cột số thứ tự
      if (cells.length > 1 && /^\d{1,4}[.)]?$/.test(cells[0])) cells = cells.slice(1);
      let name = (cells[0] || '').replace(/^\d{1,4}[.)]\s+/, '');
      let group = '';
      let phone = '';
      cells.slice(1).forEach((c) => {
        if (!c) return;
        if (!phone && PHONE_RE.test(c)) phone = c;
        else if (!group) group = c;
      });
      name = cap(S.tidy(name, 80));
      if (!name) return;
      const key = name.toLowerCase();
      let status = 'ok';
      if (seen.has(key)) status = 'dup-list';
      else if (store.exists(name, side)) status = 'dup-store';
      seen.add(key);
      rows.push({
        name, side, status,
        pronoun: S.detectPronoun(name),
        group: S.tidy(group || commonGroup, 40),
        phone: S.tidy(phone, 30)
      });
    });
    return rows;
  }

  function refreshBulk() {
    const side = pickedSide('bulkSide');
    bulkRows = parseBulk(bulkIn.value, side, S.tidy(bulkGroupIn.value));
    const ok = bulkRows.filter((r) => r.status === 'ok');
    const skip = bulkRows.length - ok.length;

    $('#bulkPreviewBox').hidden = !bulkRows.length;
    $('#bulkSummary').textContent = ok.length + ' thiệp mới' + (skip ? ' · bỏ qua ' + skip + ' dòng trùng' : '');
    $('#bulkRows').replaceChildren(...bulkRows.map((r) => h('tr', { class: r.status === 'ok' ? '' : 'is-skip' },
      h('td', {}, r.name),
      h('td', {}, r.pronoun),
      h('td', {}, r.group || '—'),
      h('td', { class: 'col-phone' }, r.phone || '—'),
      h('td', {}, r.status === 'ok'
        ? h('span', { class: 'pill pill--ok' }, 'Mới')
        : h('span', { class: 'pill pill--skip' }, r.status === 'dup-store' ? 'Đã có' : 'Trùng'))
    )));

    const btn = $('#bulkSave');
    btn.disabled = !ok.length;
    btn.querySelector('span').textContent = ok.length ? 'Tạo ' + ok.length + ' thiệp' : 'Tạo thiệp';

    showPreview(ok[0] || bulkRows[0] || { side });
  }

  const queueBulk = () => { clearTimeout(bulkTimer); bulkTimer = setTimeout(refreshBulk, 200); };
  bulkIn.addEventListener('input', queueBulk);
  bulkGroupIn.addEventListener('input', queueBulk);

  $('#bulkSave').addEventListener('click', () => {
    refreshBulk();
    const ok = bulkRows.filter((r) => r.status === 'ok');
    if (!ok.length) return;
    const added = store.addMany(ok.map(({ name, side, pronoun, group, phone }) => ({ name, side, pronoun, group, phone })));
    if (!added.length) return;
    bulkIn.value = '';
    fillGroups();
    refreshBulk();
    toast('Đã tạo ' + added.length + ' thiệp ' + W.sides[ok[0].side].label.toLowerCase() + '.', {
      action: { label: 'Xem danh sách', run: () => { location.href = 'quan-ly.html'; } },
      duration: 8000
    });
  });
  $('#bulkClear').addEventListener('click', () => { bulkIn.value = ''; refreshBulk(); bulkIn.focus(); });

  /* ================================================================
     THẺ CHUYỂN "MỘT KHÁCH" / "NHIỀU KHÁCH"
     ================================================================ */
  const tabs = [$('#tab-single'), $('#tab-bulk')];
  function selectTab(i, focus) {
    tabs.forEach((t, k) => {
      const on = k === i;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      $('#' + t.getAttribute('aria-controls')).hidden = !on;
    });
    if (focus) tabs[i].focus();
    const url = new URL(location.href);
    url.hash = i === 1 ? 'nhieu-khach' : '';
    history.replaceState(null, '', url.pathname + url.search + url.hash);
    if (i === 1) refreshBulk(); else refreshSingle();
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => selectTab(i));
    t.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        selectTab(i === 0 ? 1 : 0, true);
      }
    });
  });

  /* ---------------- khởi động ---------------- */
  const startSide = S.sideKey(memo() || W.defaultSide);
  setSide('side', startSide);
  setSide('bulkSide', startSide);
  fillGroups();

  const params = new URLSearchParams(location.search);
  const id = params.get('id');
  if (id) {
    const g = store.get(id);
    if (g) loadGuest(g);
    else {
      setMode(null);
      toast('Không tìm thấy khách này (có thể đã bị xoá).', { error: true });
    }
  }

  if (!editId && location.hash === '#nhieu-khach') selectTab(1);
  else refreshSingle();

  window.addEventListener('storage', (e) => {
    if (e.key && !e.key.startsWith('thiep-cuoi.')) return;
    fillGroups();
    if (!$('#bulk').hidden) refreshBulk(); else refreshSingle();
  });
})();
