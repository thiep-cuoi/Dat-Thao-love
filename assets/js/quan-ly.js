/* ==========================================================================
   TRANG QUẢN LÝ KHÁCH MỜI
   ========================================================================== */
(() => {
  'use strict';

  const A = window.Admin;
  const { W, S, store, settings, h, icon, toast } = A;
  const $ = (s) => document.querySelector(s);

  A.initPage('quan-ly');

  const SIDES = Object.keys(W.sides);
  const EVENTS = SIDES.map((k) => S.eventInfo(k)).sort((a, b) => a.startMs - b.startMs);

  // bỏ dấu để tìm "thao" ra "Thảo"
  const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

  // link mở thiệp ngay trên máy đang dùng (luôn mở được, kể cả chưa đưa lên mạng)
  const localUrl = (g) => 'index.html?' + S.inviteQuery(g);

  function calendarDaysTo(ev) {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const day = new Date(Number(ev.year), Number(ev.month) - 1, Number(ev.day));
    return Math.round((day - today) / 864e5);
  }

  const today = () => {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };

  /* ---------------- tổng quan ---------------- */
  function renderStats(list) {
    const box = $('#stats');
    const total = list.length;
    const sent = list.filter((g) => g.sent).length;
    const pct = total ? Math.round((sent / total) * 100) : 0;
    const groups = new Set(list.map((g) => g.group).filter(Boolean)).size;

    const card = (cls, ic, label, value, sub, extra) => h('div', { class: 'stat ' + cls },
      h('p', { class: 'stat__label' }, icon(ic), label),
      h('p', { class: 'stat__value' }, value),
      extra || null,
      h('p', { class: 'stat__sub' }, sub)
    );

    const bar = h('div', { class: 'progress', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(pct), 'aria-label': 'Tỉ lệ đã gửi' }, h('span'));
    box.replaceChildren(
      card('', 'users', 'Tổng số thiệp', String(total), groups ? groups + ' nhóm khách' : 'Chưa chia nhóm'),
      ...SIDES.map((k) => {
        const ev = S.eventInfo(k);
        return card('stat--' + k, 'heart', ev.side.label, String(list.filter((g) => g.side === k).length),
          ev.side.ceremony + ' · ' + ev.day + '/' + ev.month);
      }),
      card('stat--sent', 'send', 'Đã gửi', sent + (total ? ' / ' + total : ''),
        total ? (total - sent ? 'Còn ' + (total - sent) + ' thiệp chưa gửi' : 'Đã gửi hết 🎉') : 'Chưa có thiệp nào', bar)
    );
    requestAnimationFrame(() => { bar.firstChild.style.width = pct + '%'; });
  }

  /* ---------------- hai buổi tiệc ---------------- */
  function renderEvents() {
    $('#events').replaceChildren(...EVENTS.map((ev) => {
      const d = calendarDaysTo(ev);
      let daysBox;
      if (d > 0) daysBox = h('div', { class: 'event__days' }, h('b', {}, String(d)), h('small', {}, 'ngày nữa'));
      else if (d === 0) daysBox = h('div', { class: 'event__days' }, h('b', {}, '♥'), h('small', {}, 'Hôm nay'));
      else daysBox = h('div', { class: 'event__days' }, h('b', {}, '✓'), h('small', {}, 'Đã xong'));

      return h('article', { class: 'event event--' + ev.key },
        h('div', { class: 'event__top' },
          h('div', {},
            h('p', { class: 'event__label' }, ev.side.label),
            h('h3', { class: 'event__title' }, ev.side.ceremony)
          ),
          daysBox
        ),
        h('p', { class: 'event__when' }, ev.side.time + ' · ' + ev.side.weekday + ', ' + ev.dateText),
        h('p', { class: 'event__lunar' }, ev.side.lunar),
        h('p', { class: 'event__where' }, icon('pin'), h('span', {}, h('b', {}, ev.side.venue), ' — ' + ev.addressText)),
        h('div', { class: 'event__actions' },
          h('a', { class: 'btn btn--light btn--sm', href: 'index.html?s=' + ev.key, target: '_blank', rel: 'noopener' }, icon('eye'), 'Xem thiệp chung'),
          h('button', {
            class: 'btn btn--light btn--sm', type: 'button',
            onclick: async () => {
              const ok = await A.copy(A.genericLink(ev.key));
              toast(ok ? 'Đã sao chép link thiệp chung ' + ev.side.label.toLowerCase() + ' (không ghi tên khách).' : 'Không sao chép được.', { error: !ok });
            }
          }, icon('link'), 'Link chung'),
          h('a', { class: 'btn btn--light btn--sm', href: S.mapUrl(ev.key), target: '_blank', rel: 'noopener' }, icon('pin'), 'Bản đồ')
        )
      );
    }));
  }

  /* ---------------- danh sách khách ---------------- */
  const filters = () => ({
    q: fold($('#q').value.trim()),
    side: (document.querySelector('input[name="fSide"]:checked') || {}).value || '',
    status: $('#fStatus').value,
    group: $('#fGroup').value,
    sort: $('#fSort').value
  });

  // mỗi từ gõ vào phải khớp với đầu một từ trong tên / nhóm / ghi chú; số điện thoại so khớp chữ số
  function matches(g, q) {
    const words = fold([g.name, g.group, g.note, g.pronoun].join(' ')).split(/[^a-z0-9]+/).filter(Boolean);
    const digits = String(g.phone || '').replace(/\D/g, '');
    return q.split(/[^a-z0-9]+/).filter(Boolean).every((t) => {
      if (/^\d+$/.test(t) && digits.includes(t)) return true;
      return words.some((w) => w.startsWith(t));
    });
  }

  function renderGroups(list) {
    const sel = $('#fGroup');
    const keep = sel.value;
    const groups = Array.from(new Set(list.map((g) => g.group).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'vi'));
    sel.replaceChildren(h('option', { value: '' }, 'Mọi nhóm'), ...groups.map((g) => h('option', { value: g }, g)));
    sel.value = groups.includes(keep) ? keep : '';
    sel.hidden = !groups.length;
  }

  function applyFilters(list, f) {
    let out = list.filter((g) => {
      if (f.side && g.side !== f.side) return false;
      if (f.status === 'sent' && !g.sent) return false;
      if (f.status === 'unsent' && g.sent) return false;
      if (f.group && g.group !== f.group) return false;
      if (f.q && !matches(g, f.q)) return false;
      return true;
    });
    if (f.sort === 'name') out = out.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    else if (f.sort === 'unsent') out = out.sort((a, b) => (a.sent - b.sent) || (b.createdAt - a.createdAt));
    else out = out.sort((a, b) => b.createdAt - a.createdAt);
    return out;
  }

  function sentSwitch(g, row) {
    const input = h('input', { type: 'checkbox', checked: g.sent });
    const text = h('span', { class: 'switch__text' }, g.sent ? 'Đã gửi' : 'Chưa gửi');
    input.addEventListener('change', () => {
      setSent(g.id, input.checked, row);
    });
    return h('label', { class: 'switch', title: 'Đánh dấu đã gửi thiệp' },
      input, h('span', { class: 'switch__track', 'aria-hidden': 'true' }), text,
      h('span', { class: 'sr-only' }, ' cho ' + g.name));
  }

  function setSent(id, value, row) {
    const g = store.update(id, { sent: value });
    if (!g) return;
    const r = row || document.querySelector('.grow[data-id="' + CSS.escape(id) + '"]');
    if (r) {
      r.classList.toggle('is-sent', value);
      const input = r.querySelector('.switch input');
      if (input) input.checked = value;
      const text = r.querySelector('.switch__text');
      if (text) text.textContent = value ? 'Đã gửi' : 'Chưa gửi';
    }
    renderStats(store.all());
  }

  function row(g) {
    const ev = S.eventInfo(g.side);
    const li = h('li', { class: 'grow' + (g.sent ? ' is-sent' : ''), 'data-id': g.id });

    const meta = h('div', { class: 'grow__meta' },
      h('span', { title: 'Xưng hô trên thiệp' }, icon('chat'), 'xưng “' + (g.pronoun || S.detectPronoun(g.name)) + '”'),
      g.group ? h('span', {}, icon('tag'), h('span', { class: 'tag' }, g.group)) : null,
      g.phone ? h('span', {}, icon('phone'), g.phone) : null,
      g.message ? h('span', { title: g.message }, icon('heart'), 'có lời nhắn riêng') : null
    );

    const actions = h('div', { class: 'grow__actions' },
      h('button', {
        class: 'icon-btn', type: 'button', title: 'Sao chép link thiệp', 'aria-label': 'Sao chép link thiệp của ' + g.name,
        onclick: async () => {
          const ok = await A.copy(A.linkFor(g));
          toast(ok ? 'Đã sao chép link thiệp của ' + g.name + '.' : 'Không sao chép được.', { error: !ok });
        }
      }, icon('link')),
      h('button', {
        class: 'icon-btn', type: 'button', title: 'Sao chép lời mời (kèm link)', 'aria-label': 'Sao chép lời mời gửi ' + g.name,
        onclick: async () => {
          const ok = await A.copy(A.messageFor(store.get(g.id) || g));
          if (!ok) return toast('Không sao chép được.', { error: true });
          const cur = store.get(g.id);
          toast('Đã sao chép lời mời cho ' + g.name + '. Dán vào Zalo / Messenger để gửi.',
            cur && !cur.sent ? { action: { label: 'Đánh dấu đã gửi', run: () => setSent(g.id, true) }, duration: 6000 } : {});
        }
      }, icon('chat')),
      A.canShare() ? h('button', {
        class: 'icon-btn', type: 'button', title: 'Chia sẻ', 'aria-label': 'Chia sẻ thiệp cho ' + g.name,
        onclick: async () => {
          if (await A.share(store.get(g.id) || g)) {
            const cur = store.get(g.id);
            if (cur && !cur.sent) toast('Đã chia sẻ thiệp cho ' + g.name + '.', { action: { label: 'Đánh dấu đã gửi', run: () => setSent(g.id, true) }, duration: 6000 });
          }
        }
      }, icon('share')) : null,
      h('a', { class: 'icon-btn', href: localUrl(g), target: '_blank', rel: 'noopener', title: 'Mở thiệp', 'aria-label': 'Mở thiệp của ' + g.name }, icon('external')),
      h('a', { class: 'icon-btn', href: 'tao-thiep.html?id=' + encodeURIComponent(g.id), title: 'Sửa', 'aria-label': 'Sửa thiệp của ' + g.name }, icon('edit')),
      h('button', {
        class: 'icon-btn icon-btn--danger', type: 'button', title: 'Xoá', 'aria-label': 'Xoá ' + g.name,
        onclick: () => removeGuest(g.id)
      }, icon('trash'))
    );

    li.append(
      h('div', { class: 'grow__main' },
        h('p', { class: 'grow__name' }, g.name),
        meta,
        g.note ? h('p', { class: 'grow__note' }, g.note) : null
      ),
      h('div', { class: 'grow__side' }, h('span', { class: 'badge badge--' + g.side, title: ev.side.ceremony + ' · ' + ev.dateText }, ev.side.label)),
      h('div', { class: 'grow__sent' }, sentSwitch(g, li)),
      actions
    );
    return li;
  }

  function removeGuest(id) {
    const g = store.get(id);
    if (!g) return;
    store.remove(id);
    render();
    toast('Đã xoá ' + g.name + '.', {
      action: { label: 'Hoàn tác', run: () => { store.merge([g]); render(); } },
      duration: 6000
    });
  }

  function renderList(list) {
    const box = $('#listBox');
    const f = filters();
    const shown = applyFilters(list, f);
    const total = list.length;

    $('#toolbar').hidden = !total;
    $('#listCount').textContent = total
      ? (shown.length === total ? total + ' khách' : 'Đang hiện ' + shown.length + ' / ' + total + ' khách')
      : '';

    if (!total) {
      box.replaceChildren(h('div', { class: 'empty' },
        h('div', { class: 'empty__art' }, icon('users')),
        h('h3', {}, 'Chưa có khách mời nào'),
        h('p', {}, 'Tạo thiệp cho từng người, hoặc dán cả danh sách từ Excel ở trang Tạo thiệp. Thiệp tạo ra sẽ hiện ở đây.'),
        h('a', { class: 'btn btn--primary', href: 'tao-thiep.html' }, icon('plus'), 'Tạo thiệp đầu tiên')
      ));
      return;
    }

    if (!shown.length) {
      box.replaceChildren(h('div', { class: 'empty' },
        h('div', { class: 'empty__art' }, icon('search')),
        h('h3', {}, 'Không có khách phù hợp'),
        h('p', {}, 'Thử bỏ bớt điều kiện lọc hoặc tìm bằng từ khác.'),
        h('button', { class: 'btn', type: 'button', onclick: resetFilters }, 'Bỏ lọc')
      ));
      return;
    }

    const ul = h('ul', { class: 'glist' },
      h('li', { class: 'glist__head', 'aria-hidden': 'true' },
        h('span', {}, 'Khách mời'), h('span', {}, 'Bên'), h('span', {}, 'Trạng thái'), h('span', {}, 'Thao tác')),
      ...shown.map(row)
    );
    const unsent = shown.filter((g) => !g.sent);
    const foot = h('div', { class: 'list-foot' },
      h('span', {}, 'Mẹo: bấm ', icon('chat'), ' để sao chép lời mời kèm link, rồi dán vào tin nhắn.'),
      unsent.length > 1 ? h('button', {
        class: 'btn btn--sm', type: 'button',
        onclick: async () => {
          const text = unsent.map((g) => '— ' + g.name + ' —\n' + A.messageFor(g)).join('\n\n');
          const ok = await A.copy(text);
          toast(ok ? 'Đã sao chép lời mời của ' + unsent.length + ' khách chưa gửi.' : 'Không sao chép được.', { error: !ok });
        }
      }, icon('copy'), 'Chép lời mời ' + unsent.length + ' khách chưa gửi') : null
    );
    box.replaceChildren(ul, foot);
  }

  function resetFilters() {
    $('#q').value = '';
    document.querySelector('input[name="fSide"][value=""]').checked = true;
    $('#fStatus').value = '';
    $('#fGroup').value = '';
    renderList(store.all());
  }

  function render() {
    const list = store.all();
    renderStats(list);
    renderGroups(list);
    renderList(list);
  }

  let searchTimer = 0;
  $('#q').addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => renderList(store.all()), 120);
  });
  document.querySelectorAll('input[name="fSide"]').forEach((r) => r.addEventListener('change', () => renderList(store.all())));
  ['#fStatus', '#fGroup', '#fSort'].forEach((s) => $(s).addEventListener('change', () => renderList(store.all())));

  /* ---------------- xuất / sao lưu / khôi phục ---------------- */
  const csvCell = (v) => {
    const s = String(v == null ? '' : v);
    return /[",\r\n;]/.test(s) || /^[=+\-@]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };

  $('#exportCsv').addEventListener('click', () => {
    const list = store.all();
    if (!list.length) return toast('Danh sách đang trống.', { error: true });
    const head = ['Tên khách', 'Bên', 'Xưng hô', 'Nhóm', 'Số điện thoại', 'Ghi chú', 'Lời nhắn riêng', 'Đã gửi', 'Link thiệp', 'Lời mời'];
    const rows = list.map((g) => [
      g.name, W.sides[g.side].label, g.pronoun || S.detectPronoun(g.name), g.group, g.phone, g.note, g.message,
      g.sent ? 'Đã gửi' : 'Chưa gửi', A.linkFor(g), A.messageFor(g)
    ]);
    const csv = '﻿' + [head].concat(rows).map((r) => r.map(csvCell).join(',')).join('\r\n');
    A.download('danh-sach-khach-moi-' + today() + '.csv', csv, 'text/csv;charset=utf-8');
    toast('Đã tải file Excel (' + list.length + ' khách).');
  });

  $('#backup').addEventListener('click', () => {
    const data = {
      app: 'thiep-cuoi',
      couple: W.groom + ' & ' + W.bride,
      version: 1,
      exportedAt: new Date().toISOString(),
      settings: settings.get(),
      guests: store.all()
    };
    A.download('sao-luu-thiep-cuoi-' + today() + '.json', JSON.stringify(data, null, 2), 'application/json');
    toast('Đã tải file sao lưu (' + data.guests.length + ' khách).');
  });

  $('#restoreBtn').addEventListener('click', () => $('#restoreFile').click());
  $('#restoreFile').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const guests = Array.isArray(data) ? data : data && Array.isArray(data.guests) ? data.guests : null;
      if (!guests) throw new Error('format');
      const n = store.merge(guests);
      // chỉ lấy cài đặt từ bản sao lưu khi máy này chưa đặt
      if (data.settings && typeof data.settings === 'object') {
        const cur = settings.get();
        const patch = {};
        if (!cur.baseUrl && data.settings.baseUrl) patch.baseUrl = String(data.settings.baseUrl);
        if (!cur.template && data.settings.template) patch.template = String(data.settings.template);
        if (Object.keys(patch).length) { settings.set(patch); fillSettings(); }
      }
      render();
      toast('Đã khôi phục ' + n + ' khách từ “' + file.name + '”.');
    } catch (err) {
      toast('File không đúng định dạng sao lưu (.json) của trang này.', { error: true });
    }
  });

  /* ---------------- cài đặt ---------------- */
  const baseInput = $('#baseUrl');
  const tplInput = $('#template');

  function currentBase() {
    const raw = baseInput.value.trim();
    return raw ? A.normalizeBase(raw) : A.defaultBase();
  }

  function updateSettingsPreview() {
    const raw = baseInput.value.trim();
    const base = currentBase();
    baseInput.setAttribute('aria-invalid', raw && !base ? 'true' : 'false');
    $('#baseNow').textContent = base || '(địa chỉ chưa hợp lệ)';
    const sample = { name: 'Anh Minh', side: 'trai', pronoun: 'anh' };
    $('#tplSample').textContent = S.fillTemplate(tplInput.value.trim() || S.DEFAULT_TEMPLATE, sample, (base || A.defaultBase()) + '?' + S.inviteQuery(sample));
  }

  function fillSettings() {
    const s = settings.get();
    baseInput.value = s.baseUrl || '';
    tplInput.value = s.template || S.DEFAULT_TEMPLATE;
    updateSettingsPreview();
  }

  $('#tplKeys').replaceChildren(...Object.entries(S.TEMPLATE_KEYS).map(([k, label]) =>
    h('button', {
      type: 'button',
      title: 'Chèn ' + label,
      onclick: () => {
        const ins = '{' + k + '}';
        const start = tplInput.selectionStart != null ? tplInput.selectionStart : tplInput.value.length;
        const end = tplInput.selectionEnd != null ? tplInput.selectionEnd : start;
        tplInput.setRangeText(ins, start, end, 'end');
        tplInput.focus();
        updateSettingsPreview();
      }
    }, h('code', {}, '{' + k + '}'), ' ' + label)
  ));

  baseInput.addEventListener('input', updateSettingsPreview);
  tplInput.addEventListener('input', updateSettingsPreview);
  $('#tplReset').addEventListener('click', () => {
    tplInput.value = S.DEFAULT_TEMPLATE;
    updateSettingsPreview();
  });

  $('#settingsForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = baseInput.value.trim();
    const base = raw ? A.normalizeBase(raw) : '';
    if (raw && !base) {
      baseInput.focus();
      return toast('Địa chỉ trang chưa đúng. Ví dụ: https://ten-ban.github.io/thiep-cuoi/', { error: true });
    }
    const tpl = tplInput.value.trim();
    if (tpl && !tpl.includes('{link}')) {
      toast('Lưu ý: mẫu lời mời chưa có {link} nên khách sẽ không nhận được link thiệp.', { error: true, duration: 6000 });
    }
    const ok = settings.set({ baseUrl: base, template: !tpl || tpl === S.DEFAULT_TEMPLATE ? '' : tpl });
    if (!ok) return;
    baseInput.value = base;
    updateSettingsPreview();
    const banner = $('#fileBanner');
    if (banner) banner.hidden = !(location.protocol === 'file:' && !base);
    render();
    toast('Đã lưu cài đặt.');
  });

  $('#clearAll').addEventListener('click', () => {
    const prev = store.all();
    if (!prev.length) return toast('Danh sách đang trống.');
    if (!window.confirm('Xoá toàn bộ ' + prev.length + ' khách mời trên máy này?\nNên bấm “Sao lưu” trước khi xoá.')) return;
    store.clear();
    render();
    toast('Đã xoá ' + prev.length + ' khách.', {
      action: { label: 'Hoàn tác', run: () => { store.save(prev); render(); } },
      duration: 8000
    });
  });

  // trang tạo thiệp mở ở tab khác → cập nhật ngay
  window.addEventListener('storage', (e) => {
    if (!e.key || e.key.startsWith('thiep-cuoi.')) render();
    if (!e.key || e.key.endsWith('.settings.v1')) fillSettings();
  });

  /* ---------------- lời chúc ---------------- */
  const WCFG = W.wishes || {};
  const wishEndpoint = String(WCFG.endpoint || '').trim();
  const wishLive = /^https?:\/\//i.test(wishEndpoint);
  let wishes = [];
  let wishShown = 0;
  const WISH_PAGE = 12;

  const fmtTime = (ms) => {
    if (!ms) return '';
    const d = new Date(ms);
    const p2 = (n) => String(n).padStart(2, '0');
    return p2(d.getHours()) + ':' + p2(d.getMinutes()) + ' · ' + p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + d.getFullYear();
  };

  function wishTools() {
    const tools = $('#wishTools');
    // replaceChildren biến null thành chữ "null" nên phải lọc trước
    tools.replaceChildren(...[
      wishLive ? h('button', { class: 'btn btn--sm', type: 'button', onclick: loadWishes }, 'Tải lại') : null,
      wishLive && wishes.length ? h('button', { class: 'btn btn--sm', type: 'button', onclick: exportWishes }, icon('download'), 'Tải Excel') : null,
      WCFG.sheetUrl ? h('a', { class: 'btn btn--sm', href: WCFG.sheetUrl, target: '_blank', rel: 'noopener' }, icon('external'), 'Mở Google Sheet') : null
    ].filter(Boolean));
  }

  function renderWishSetup() {
    $('#wishSub').textContent = 'Chưa kết nối Google Sheets';
    $('#wishBox').replaceChildren(h('div', { class: 'setup' },
      h('p', { class: 'setup__lead' }, icon('info'),
        h('span', {}, 'Phần “Gửi lời chúc” trong thiệp đang chạy ', h('b', {}, 'chế độ thử'),
          ': lời chúc khách gửi chỉ lưu trên máy của họ, cô dâu chú rể không đọc được. Kết nối Google Sheets (miễn phí, khoảng 5 phút) để nhận lời chúc:')),
      h('ol', { class: 'setup__steps' },
        h('li', {}, 'Tạo một Google Sheet mới (gõ ', h('code', {}, 'sheets.new'), ' vào trình duyệt).'),
        h('li', {}, 'Vào ', h('b', {}, 'Tiện ích mở rộng → Apps Script'), ', dán toàn bộ file ', h('code', {}, 'google-apps-script/loi-chuc.gs'), ' rồi Lưu.'),
        h('li', {}, h('b', {}, 'Triển khai → Tuỳ chọn triển khai mới → Ứng dụng web'), ', chọn “Thực thi dưới dạng: Tôi” và “Bất kỳ ai”.'),
        h('li', {}, 'Dán URL kết thúc bằng ', h('code', {}, '/exec'), ' vào ', h('code', {}, 'wishes.endpoint'), ' trong ', h('code', {}, 'assets/js/config.js'), ', rồi đưa thư mục lên mạng lại.')
      ),
      h('p', { class: 'hint' }, 'Hướng dẫn đầy đủ từng bước: HUONG-DAN.md, mục 7.')
    ));
  }

  function wishCard(w) {
    const side = W.sides[w.side] ? w.side : 'trai';
    return h('article', { class: 'wcard' },
      h('p', { class: 'wcard__text' }, w.message),
      h('footer', { class: 'wcard__foot' },
        h('b', { class: 'wcard__name' }, w.name),
        h('span', { class: 'wcard__meta' },
          h('span', { class: 'badge badge--' + side }, W.sides[side].label),
          h('span', {}, fmtTime(w.time)))
      )
    );
  }

  function renderWishes() {
    wishTools();
    const box = $('#wishBox');
    const bySide = (k) => wishes.filter((w) => w.side === k).length;
    $('#wishSub').textContent = wishes.length
      ? wishes.length + ' lời chúc · ' + Object.keys(W.sides).map((k) => W.sides[k].label + ' ' + bySide(k)).join(' · ')
      : 'Chưa có lời chúc nào';
    if (!wishes.length) {
      box.replaceChildren(h('div', { class: 'empty' },
        h('div', { class: 'empty__art' }, icon('heart')),
        h('h3', {}, 'Chưa có lời chúc nào'),
        h('p', {}, 'Lời chúc khách gửi trong thiệp sẽ hiện ở đây. Bỏ tích ô “Hiện” trong Google Sheet để ẩn lời chúc khỏi thiệp.')
      ));
      return;
    }
    const grid = h('div', { class: 'wgrid' }, ...wishes.slice(0, wishShown).map(wishCard));
    const rest = wishes.length - wishShown;
    box.replaceChildren(grid,
      h('div', { class: 'list-foot' },
        h('span', {}, 'Chỉ hiện lời chúc đang bật “Hiện”. Lời chúc đã ẩn vẫn còn trong Google Sheet.'),
        rest > 0 ? h('button', { class: 'btn btn--sm', type: 'button', onclick: () => { wishShown += WISH_PAGE * 2; renderWishes(); } }, 'Xem thêm ' + rest + ' lời chúc') : null
      ));
  }

  async function loadWishes() {
    if (!wishLive) return;
    $('#wishSub').textContent = 'Đang tải…';
    try {
      const res = await fetch(wishEndpoint + (wishEndpoint.includes('?') ? '&' : '?') + 'action=list&t=' + Date.now(), { cache: 'no-store' });
      const data = await res.json();
      if (!data || !data.ok || !Array.isArray(data.wishes)) throw new Error('bad');
      wishes = data.wishes.filter((w) => w && w.name && w.message)
        .map((w) => ({ name: String(w.name), message: String(w.message), side: W.sides[w.side] ? w.side : 'trai', time: Number(w.time) || 0 }))
        .sort((a, b) => b.time - a.time);
      wishShown = Math.min(wishes.length, Math.max(wishShown, WISH_PAGE));
      renderWishes();
    } catch (e) {
      wishTools();
      $('#wishSub').textContent = 'Không tải được lời chúc';
      $('#wishBox').replaceChildren(h('p', { class: 'warn' }, icon('alert'),
        h('span', {}, 'Không kết nối được Google Sheets. Kiểm tra mạng, link trong wishes.endpoint và quyền truy cập “Bất kỳ ai” khi triển khai Apps Script.')));
    }
  }

  function exportWishes() {
    const head = ['Thời gian', 'Người gửi', 'Bên', 'Lời chúc'];
    const rows = wishes.map((w) => [fmtTime(w.time), w.name, W.sides[w.side].label, w.message]);
    const csv = '﻿' + [head].concat(rows).map((r) => r.map(csvCell).join(',')).join('\r\n');
    A.download('loi-chuc-' + today() + '.csv', csv, 'text/csv;charset=utf-8');
    toast('Đã tải ' + wishes.length + ' lời chúc.');
  }

  if (WCFG.enabled === false) $('#loi-chuc').hidden = true;
  else if (!wishLive) { wishTools(); renderWishSetup(); }
  else loadWishes();

  fillSettings();
  renderEvents();
  render();
})();
