/* Hàm dùng chung cho thiệp (index.html) và trang quản lý. Cần nạp sau config.js */
(function (global) {
  'use strict';
  var W = global.WEDDING;

  /* Danh xưng đứng đầu tên khách → cách xưng hô trong thiệp.
     Cụm nhiều chữ đặt trước để được ưu tiên. */
  var PRONOUNS = [
    ['quý khách', 'quý khách'], ['quý vị', 'quý vị'],
    ['gia đình', 'gia đình'], ['vợ chồng', 'anh chị'],
    ['ông bà', 'ông bà'], ['cô chú', 'cô chú'], ['cô dượng', 'cô dượng'],
    ['chú thím', 'chú thím'], ['cậu mợ', 'cậu mợ'], ['dì dượng', 'dì dượng'],
    ['bác', 'bác'], ['anh chị', 'anh chị'], ['thầy cô', 'thầy cô'],
    ['anh', 'anh'], ['chị', 'chị'], ['em', 'em'], ['bạn', 'bạn'],
    ['cô', 'cô'], ['chú', 'chú'], ['dì', 'dì'], ['cậu', 'cậu'], ['mợ', 'mợ'],
    ['thím', 'thím'], ['dượng', 'dượng'], ['ông', 'ông'], ['bà', 'bà'],
    ['thầy', 'thầy'], ['cụ', 'cụ'], ['sếp', 'sếp']
  ];

  function tidy(value, max) {
    var s = String(value == null ? '' : value);
    if (s.normalize) s = s.normalize('NFC');
    s = s.replace(/\s+/g, ' ').trim();
    return max ? s.slice(0, max) : s;
  }

  function detectPronoun(name) {
    var n = tidy(name).toLowerCase();
    if (!n) return '';
    var base = '';
    for (var i = 0; i < PRONOUNS.length; i++) {
      var p = PRONOUNS[i][0];
      if (n === p || n.indexOf(p + ' ') === 0) { base = PRONOUNS[i][1]; break; }
    }
    if (!base) base = 'bạn';
    if (/người\s+(thương|yêu)/.test(n)) return base + ' và người thương';
    if (/(&|và|cùng)\s*gia\s+đình/.test(n) && base !== 'gia đình') return base + ' và gia đình';
    return base;
  }

  function sideKey(key) {
    key = String(key || '').toLowerCase();
    return W.sides[key] ? key : W.defaultSide;
  }

  function eventInfo(key) {
    key = sideKey(key);
    var s = W.sides[key];
    var p = s.start.slice(0, 10).split('-');
    var names = s.nameOrder.map(function (k) { return W[k]; });
    return {
      key: key,
      side: s,
      names: names,
      couple: names.join(' & '),
      monogram: s.nameOrder.map(function (k) { return W.monogram[k]; }),
      year: p[0], month: p[1], day: p[2],
      dateText: p[2] + '/' + p[1] + '/' + p[0],
      dateDots: p[2] + ' · ' + p[1] + ' · ' + p[0],
      addressText: s.address.join(', '),
      startMs: Date.parse(s.start),
      endMs: Date.parse(s.end)
    };
  }

  /* Tham số link thiệp cá nhân: to = tên khách, s = nhà trai/gái, x = xưng hô, m = lời nhắn */
  function inviteQuery(g) {
    var q = new URLSearchParams();
    var name = tidy(g.name, 80);
    if (name) q.set('to', name);
    q.set('s', sideKey(g.side));
    var x = tidy(g.pronoun, 40);
    // thiệp tự đoán xưng hô từ tên, nên chỉ ghi x khi khác với cách đoán (link ngắn hơn)
    if (x && !(name && x === detectPronoun(name))) q.set('x', x);
    var m = String(g.message || '').trim().slice(0, 300);
    if (m) q.set('m', m);
    return q.toString();
  }

  function mapUrl(key) {
    var s = W.sides[sideKey(key)];
    return s.mapLink || ('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(s.mapQuery));
  }

  var DEFAULT_TEMPLATE =
    'Trân trọng kính mời {ten} {loimoi} nhân ngày vui của {cap_doi} 💐\n' +
    '⏰ {gio} · {thu}, ngày {ngay}\n' +
    '📍 {diadiem} — {diachi}\n' +
    '💌 Thiệp mời: {link}';

  var TEMPLATE_KEYS = {
    ten: 'tên khách', xungho: 'xưng hô', loimoi: 'câu mời trên thiệp', cap_doi: 'tên cô dâu chú rể',
    le: 'tên lễ', gio: 'giờ', thu: 'thứ', ngay: 'ngày', am_lich: 'ngày âm lịch',
    diadiem: 'nơi tổ chức', diachi: 'địa chỉ', link: 'link thiệp'
  };

  function fillTemplate(tpl, g, link) {
    var e = eventInfo(g.side);
    var line = e.side.inviteLine;
    var map = {
      ten: tidy(g.name) || W.defaultGuest,
      xungho: tidy(g.pronoun) || detectPronoun(g.name) || W.defaultPronoun,
      loimoi: line.charAt(0).toLowerCase() + line.slice(1),
      cap_doi: e.couple,
      le: e.side.ceremony,
      gio: e.side.time,
      thu: e.side.weekday,
      ngay: e.dateText,
      am_lich: e.side.lunar,
      diadiem: e.side.venue,
      diachi: e.addressText,
      link: link || ''
    };
    return String(tpl || DEFAULT_TEMPLATE).replace(/\{(\w+)\}/g, function (all, k) {
      return Object.prototype.hasOwnProperty.call(map, k) ? map[k] : all;
    });
  }

  global.WeddingShared = {
    tidy: tidy,
    detectPronoun: detectPronoun,
    sideKey: sideKey,
    eventInfo: eventInfo,
    inviteQuery: inviteQuery,
    mapUrl: mapUrl,
    fillTemplate: fillTemplate,
    DEFAULT_TEMPLATE: DEFAULT_TEMPLATE,
    TEMPLATE_KEYS: TEMPLATE_KEYS
  };
})(window);
