/* ==========================================================================
   DÙNG CHUNG CHO TRANG QUẢN LÝ & TẠO THIỆP
   Danh sách khách được lưu ngay trong trình duyệt (localStorage) của máy bạn.
   Dùng nút "Sao lưu" / "Khôi phục" để chuyển sang máy khác.
   ========================================================================== */
window.Admin = (() => {
  'use strict';

  const W = window.WEDDING;
  const S = window.WeddingShared;
  const KEY = 'thiep-cuoi.dat-thao-do.guests.v1';
  const SETTINGS_KEY = 'thiep-cuoi.dat-thao-do.settings.v1';

  /* ---------------- bộ nhớ ---------------- */
  function read(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw == null ? fallback : JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }
  function write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      toast('Không lưu được: trình duyệt đang chặn bộ nhớ (chế độ ẩn danh?).', { error: true });
      return false;
    }
  }

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  function normalizeGuest(g) {
    const now = Date.now();
    return {
      id: String(g.id || uid()),
      name: S.tidy(g.name, 80),
      side: S.sideKey(g.side),
      pronoun: S.tidy(g.pronoun, 40),
      message: String(g.message || '').trim().slice(0, 300),
      group: S.tidy(g.group, 40),
      phone: S.tidy(g.phone, 30),
      note: String(g.note || '').trim().slice(0, 300),
      sent: Boolean(g.sent),
      createdAt: Number(g.createdAt) || now,
      updatedAt: Number(g.updatedAt) || now
    };
  }

  const store = {
    all() {
      const list = read(KEY, []);
      return Array.isArray(list) ? list.filter((g) => g && g.name).map(normalizeGuest) : [];
    },
    save(list) { return write(KEY, list); },
    get(id) { return store.all().find((g) => g.id === id) || null; },
    upsert(data) {
      const list = store.all();
      const i = list.findIndex((g) => g.id === data.id);
      const now = Date.now();
      let guest;
      if (i >= 0) {
        guest = normalizeGuest(Object.assign({}, list[i], data, { updatedAt: now }));
        list[i] = guest;
      } else {
        guest = normalizeGuest(Object.assign({}, data, { id: uid(), createdAt: now, updatedAt: now }));
        list.unshift(guest);
      }
      return store.save(list) ? guest : null;
    },
    addMany(items) {
      const list = store.all();
      const now = Date.now();
      // giữ đúng thứ tự đã nhập khi xem "mới tạo trước"
      const added = items.map((g, k) => normalizeGuest(Object.assign({}, g, { id: uid() + k, createdAt: now - k, updatedAt: now })));
      return store.save(added.concat(list)) ? added : [];
    },
    update(id, patch) {
      const list = store.all();
      const i = list.findIndex((g) => g.id === id);
      if (i < 0) return null;
      list[i] = normalizeGuest(Object.assign({}, list[i], patch, { updatedAt: Date.now() }));
      store.save(list);
      return list[i];
    },
    remove(id) { store.save(store.all().filter((g) => g.id !== id)); },
    clear() { store.save([]); },
    merge(items) {
      const map = new Map(store.all().map((g) => [g.id, g]));
      let count = 0;
      items.forEach((raw) => {
        if (!raw || !raw.name) return;
        const g = normalizeGuest(raw);
        map.set(g.id, g);
        count++;
      });
      store.save(Array.from(map.values()).sort((a, b) => b.createdAt - a.createdAt));
      return count;
    },
    groups() {
      const set = new Set(store.all().map((g) => g.group).filter(Boolean));
      return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
    },
    exists(name, side, exceptId) {
      const key = S.tidy(name).toLowerCase();
      return store.all().some((g) => g.id !== exceptId && g.side === side && g.name.toLowerCase() === key);
    }
  };

  const settings = {
    get() { return Object.assign({ baseUrl: '', template: '' }, read(SETTINGS_KEY, {})); },
    set(patch) { return write(SETTINGS_KEY, Object.assign(settings.get(), patch)); }
  };

  /* ---------------- link thiệp ---------------- */
  function defaultBase() {
    const u = new URL('index.html', location.href);
    u.search = '';
    u.hash = '';
    // mở từ máy tính (file://) thì phải ghi rõ index.html
    return location.protocol === 'file:' ? u.href : u.href.replace(/index\.html$/, '');
  }

  function normalizeBase(raw) {
    let s = String(raw || '').trim();
    if (!s) return '';
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = 'https://' + s;
    try {
      const u = new URL(s);
      u.search = '';
      u.hash = '';
      let href = u.href;
      if (!/\.html?$/i.test(u.pathname) && !href.endsWith('/')) href += '/';
      return href;
    } catch (e) {
      return '';
    }
  }

  const baseUrl = () => normalizeBase(settings.get().baseUrl) || defaultBase();
  const linkFor = (g) => baseUrl() + '?' + S.inviteQuery(g);
  const genericLink = (side) => baseUrl() + '?s=' + S.sideKey(side);
  const messageFor = (g) => S.fillTemplate(settings.get().template || S.DEFAULT_TEMPLATE, g, linkFor(g));
  const previewUrl = (g) => 'index.html?' + S.inviteQuery(g) + '&pv=1';

  /* ---------------- tiện ích ---------------- */
  async function copy(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) { /* dùng cách dự phòng bên dưới */ }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:-1000px;left:0;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  }

  const canShare = () => typeof navigator.share === 'function';
  async function share(g) {
    try {
      await navigator.share({ title: 'Thiệp mời cưới ' + S.eventInfo(g.side).couple, text: messageFor(g) });
      return true;
    } catch (e) {
      return false;
    }
  }

  function download(filename, content, type) {
    const blob = new Blob([content], { type: type || 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  // tạo phần tử: h('button', { class: 'btn', onclick: fn }, 'Chữ', otherNode)
  function h(tag, attrs, ...children) {
    const el = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'html') el.innerHTML = v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    children.flat().forEach((c) => {
      if (c == null || c === false) return;
      el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
    });
    return el;
  }

  const icon = (name, cls) => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'icon' + (cls ? ' ' + cls : ''));
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#ic-' + name);
    svg.appendChild(use);
    return svg;
  };

  function toast(message, opts = {}) {
    let zone = document.getElementById('toasts');
    if (!zone) {
      zone = h('div', { id: 'toasts', class: 'toasts', 'aria-live': 'polite' });
      document.body.appendChild(zone);
    }
    const t = h('div', { class: 'toast' + (opts.error ? ' toast--error' : ''), role: opts.error ? 'alert' : null }, h('span', {}, message));
    if (opts.action) {
      t.appendChild(h('button', { type: 'button', onclick: () => { opts.action.run(); t.remove(); } }, opts.action.label));
    }
    zone.appendChild(t);
    setTimeout(() => t.classList.add('is-leaving'), opts.duration || 3200);
    setTimeout(() => t.remove(), (opts.duration || 3200) + 400);
  }

  const daysLeft = (ms) => Math.ceil((ms - Date.now()) / 864e5);

  /* ---------------- biểu tượng & khung trang ---------------- */
  const SPRITE = `
  <svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>
    <symbol id="ic-copy" viewBox="0 0 24 24"><rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6A1.5 1.5 0 0 0 14 4.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/></symbol>
    <symbol id="ic-chat" viewBox="0 0 24 24"><path d="M5 19V7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H8z"/><path d="M8.5 9.5h7M8.5 12.5h4.5"/></symbol>
    <symbol id="ic-external" viewBox="0 0 24 24"><path d="M14 4.5h5.5V10M19.5 4.5L11 13M17 14v4.5a1 1 0 0 1-1 1H5.5a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1H10"/></symbol>
    <symbol id="ic-edit" viewBox="0 0 24 24"><path d="M4.5 19.5l1-4.2L15.8 5a1.8 1.8 0 0 1 2.5 0l.7.7a1.8 1.8 0 0 1 0 2.5L8.7 18.5z"/><path d="M13.5 7.3l3.2 3.2"/></symbol>
    <symbol id="ic-trash" viewBox="0 0 24 24"><path d="M4.5 7h15M9.5 7V5.2c0-.4.3-.7.7-.7h3.6c.4 0 .7.3.7.7V7M6.5 7l.8 11.6c.1.8.7 1.4 1.5 1.4h6.4c.8 0 1.4-.6 1.5-1.4L17.5 7"/><path d="M10 10.5v6M14 10.5v6"/></symbol>
    <symbol id="ic-share" viewBox="0 0 24 24"><circle cx="17.5" cy="5.5" r="2.5"/><circle cx="6.5" cy="12" r="2.5"/><circle cx="17.5" cy="18.5" r="2.5"/><path d="M8.7 10.7l6.6-3.9M8.7 13.3l6.6 3.9"/></symbol>
    <symbol id="ic-plus" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></symbol>
    <symbol id="ic-download" viewBox="0 0 24 24"><path d="M12 4.5V15M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/></symbol>
    <symbol id="ic-upload" viewBox="0 0 24 24"><path d="M12 15V4.5M7.5 9L12 4.5 16.5 9M5 19.5h14"/></symbol>
    <symbol id="ic-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.3-4.3"/></symbol>
    <symbol id="ic-check" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></symbol>
    <symbol id="ic-eye" viewBox="0 0 24 24"><path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></symbol>
    <symbol id="ic-pin" viewBox="0 0 24 24"><path d="M12 21.2s-6.6-5.7-6.6-11.1a6.6 6.6 0 0 1 13.2 0c0 5.4-6.6 11.1-6.6 11.1z"/><circle cx="12" cy="10" r="2.4"/></symbol>
    <symbol id="ic-link" viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></symbol>
    <symbol id="ic-users" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="17" cy="9" r="2.4"/><path d="M16 14.2c2.3.1 4 1.6 4.5 4.3"/></symbol>
    <symbol id="ic-send" viewBox="0 0 24 24"><path d="M20.5 3.5L10 14M20.5 3.5l-6.5 17-4-6.5-6.5-4z"/></symbol>
    <symbol id="ic-sliders" viewBox="0 0 24 24"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></symbol>
    <symbol id="ic-calendar" viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15.5" rx="1.6"/><path d="M3.5 9.8h17M8 3v4M16 3v4"/></symbol>
    <symbol id="ic-info" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.2"/></symbol>
    <symbol id="ic-alert" viewBox="0 0 24 24"><path d="M12 4.2l8.6 15H3.4z"/><path d="M12 10v4.2M12 16.8v.2"/></symbol>
    <symbol id="ic-heart" viewBox="0 0 24 24"><path d="M12 19.5S4 14.6 4 9.3A4.1 4.1 0 0 1 12 7.6a4.1 4.1 0 0 1 8 1.7c0 5.3-8 10.2-8 10.2z"/></symbol>
    <symbol id="ic-phone" viewBox="0 0 24 24"><path d="M6.6 4.5h2.6l1.3 4-2 1.4a10.5 10.5 0 0 0 5.6 5.6l1.4-2 4 1.3v2.6a1.6 1.6 0 0 1-1.7 1.6C11 18.6 5.4 13 5 6.2a1.6 1.6 0 0 1 1.6-1.7z"/></symbol>
    <symbol id="ic-tag" viewBox="0 0 24 24"><path d="M4.5 12.6V5.5a1 1 0 0 1 1-1h7.1l7 7a1.4 1.4 0 0 1 0 2l-6.1 6.1a1.4 1.4 0 0 1-2 0z"/><circle cx="8.6" cy="8.6" r="1.3"/></symbol>
  </defs></svg>`;

  function initPage(current) {
    document.body.insertAdjacentHTML('afterbegin', SPRITE);
    const couple = W.groom + ' & ' + W.bride;
    document.querySelectorAll('[data-bind="couple"]').forEach((el) => { el.textContent = couple; });
    document.querySelectorAll('[data-bind="mono"]').forEach((el) => { el.textContent = W.monogram.groom + '&' + W.monogram.bride; });
    document.querySelectorAll('.nav a').forEach((a) => {
      if (a.dataset.page === current) a.setAttribute('aria-current', 'page');
    });
    const banner = document.getElementById('fileBanner');
    if (banner && location.protocol === 'file:' && !normalizeBase(settings.get().baseUrl)) banner.hidden = false;
  }

  return {
    W, S, store, settings, uid,
    defaultBase, normalizeBase, baseUrl, linkFor, genericLink, messageFor, previewUrl,
    copy, canShare, share, download, h, icon, toast, daysLeft, initPage
  };
})();
