/**
 * SỔ LỜI CHÚC — lưu lời chúc của khách vào Google Sheet này.
 *
 * Cách cài (chi tiết trong HUONG-DAN.md, mục 7):
 *   1. Mở Google Sheet → Tiện ích mở rộng → Apps Script.
 *   2. Xoá code mẫu, dán toàn bộ file này vào, bấm Lưu.
 *   3. Triển khai → Tuỳ chọn triển khai mới → Ứng dụng web
 *        Thực thi dưới dạng: Tôi · Người có quyền truy cập: Bất kỳ ai
 *   4. Sao chép "URL ứng dụng web" (…/exec) dán vào wishes.endpoint trong assets/js/config.js
 *
 * Quản lý lời chúc ngay trong bảng tính:
 *   - Bỏ tích ô "Hiện" để ẩn một lời chúc khỏi thiệp, hoặc xoá hẳn dòng đó.
 *   - Đặt DUYET_TRUOC = true nếu muốn đọc trước rồi mới tích "Hiện" cho từng lời chúc.
 *   - Sửa code xong phải: Triển khai → Quản lý bản triển khai → ✎ → Phiên bản: Phiên bản mới → Triển khai.
 */

const TEN_TRANG = 'Lời chúc';   // tên trang tính chứa lời chúc
const DUYET_TRUOC = false;       // true = lời chúc mới bị ẩn cho tới khi bạn tích ô "Hiện"
const MAX_TEN = 60;
const MAX_LOI_CHUC = 500;
const MAX_TRA_VE = 500;          // số lời chúc mới nhất gửi về thiệp
const GIOI_HAN_PHUT = 30;        // tối đa số lời chúc nhận trong 1 phút (chống phá)

const COT = ['Thời gian', 'Người gửi', 'Lời chúc', 'Bên', 'Tên trên thiệp', 'Hiện'];

function layTrang_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(TEN_TRANG);
  if (!sh) {
    sh = ss.insertSheet(TEN_TRANG);
    sh.appendRow(COT);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, COT.length).setFontWeight('bold').setBackground('#f3e6d3');
    sh.setColumnWidth(1, 150);
    sh.setColumnWidth(2, 180);
    sh.setColumnWidth(3, 420);
    sh.setColumnWidth(4, 90);
    sh.setColumnWidth(5, 180);
    sh.setColumnWidth(6, 60);
    sh.getRange('C:C').setWrap(true);
  }
  return sh;
}

function traVe_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function motDong_(v, max) {
  return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);
}

function doanVan_(v, max) {
  return String(v == null ? '' : v)
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, max);
}

// chữ bắt đầu bằng = + - @ sẽ bị Google Sheets hiểu là công thức → thêm dấu ' phía trước
function anToan_(s) {
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

/** Thiệp gọi GET để lấy danh sách lời chúc đang được hiện */
function doGet() {
  const sh = layTrang_();
  const cuoi = sh.getLastRow();
  const wishes = [];
  if (cuoi >= 2) {
    const rows = sh.getRange(2, 1, cuoi - 1, COT.length).getValues();
    for (let i = rows.length - 1; i >= 0 && wishes.length < MAX_TRA_VE; i--) {
      const r = rows[i];
      if (r[5] !== true) continue;
      const name = motDong_(r[1], MAX_TEN);
      const message = doanVan_(r[2], MAX_LOI_CHUC);
      if (!name || !message) continue;
      const time = r[0] instanceof Date ? r[0].getTime() : (Date.parse(r[0]) || 0);
      wishes.push({ name: name, message: message, side: String(r[3]).indexOf('gái') >= 0 ? 'gai' : 'trai', time: time });
    }
  }
  return traVe_({ ok: true, wishes: wishes });
}

/** Thiệp gọi POST khi khách bấm "Gửi lời chúc" */
function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (body.website) return traVe_({ ok: true, published: false });   // bẫy thư rác

    const name = motDong_(body.name, MAX_TEN);
    const message = doanVan_(body.message, MAX_LOI_CHUC);
    if (!name || message.length < 2) return traVe_({ ok: false, error: 'invalid' });

    const cache = CacheService.getScriptCache();
    const khoa = 'dem-' + Math.floor(Date.now() / 60000);   // đếm riêng cho từng phút
    const dem = Number(cache.get(khoa) || 0);
    if (dem >= GIOI_HAN_PHUT) return traVe_({ ok: false, error: 'busy' });
    cache.put(khoa, String(dem + 1), 120);

    const side = body.side === 'gai' ? 'Nhà gái' : 'Nhà trai';
    const to = motDong_(body.to, 80);

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const sh = layTrang_();
      // khách bấm gửi 2 lần cùng một lời chúc (vd. mạng chập chờn) → chỉ lưu 1 lần
      const cuoi = sh.getLastRow();
      if (cuoi >= 2) {
        const n = Math.min(50, cuoi - 1);
        const ganDay = sh.getRange(cuoi - n + 1, 2, n, 2).getValues();
        const trung = ganDay.some(function (r) {
          return motDong_(r[0], MAX_TEN) === name && doanVan_(r[1], MAX_LOI_CHUC) === message;
        });
        if (trung) return traVe_({ ok: true, published: !DUYET_TRUOC, duplicate: true });
      }
      sh.appendRow([new Date(), anToan_(name), anToan_(message), side, anToan_(to), !DUYET_TRUOC]);
      sh.getRange(sh.getLastRow(), 6).insertCheckboxes().setValue(!DUYET_TRUOC);
    } finally {
      lock.releaseLock();
    }
    return traVe_({ ok: true, published: !DUYET_TRUOC });
  } catch (err) {
    return traVe_({ ok: false, error: 'server' });
  }
}
