/**
 * API cho web "Năng lực số – Phường Ô Chợ Dừa".
 *
 * Script gắn với một Google Sheet (Tiện ích mở rộng > Apps Script). Sheet chứa:
 *   - CauHoi    : ngân hàng câu hỏi (quản trị viên nhập)
 *   - HocLieu   : (tùy chọn) học liệu dạng liên kết, ví dụ video/giáo trình trên Drive của Sở
 *   - NguoiDung : tự động — mỗi thiết bị một dòng
 *   - NhatKy    : tự động — mỗi sự kiện một dòng
 *
 * Học liệu lấy từ thư mục Google Drive (Script Properties: ROOT_FOLDER_ID), cấu trúc:
 *   <thư mục gốc>/
 *     1. Nhận thức số và tư duy chuyển đổi số/      <- nhóm năng lực (id "1")
 *       1.1 Nhận thức về chuyển đổi số/             <- chuyên đề (id "1.1")
 *         01 Bài giảng.gdoc, Video.mp4, Giáo trình.pdf, Slide.pptx, lối tắt Drive...
 *       tệp đặt trực tiếp trong thư mục nhóm = học liệu chung của nhóm
 *   Tên bắt đầu bằng "_" sẽ bị bỏ qua (dùng để ẩn bản nháp).
 *
 * API (Web App, thực thi với tư cách chủ sở hữu, ai cũng truy cập được):
 *   GET  ?action=catalog              -> cây nhóm / chuyên đề / học liệu
 *   GET  ?action=lesson&id=FILE_ID    -> HTML của bài học Google Docs (chỉ tệp có trong catalog)
 *   GET  ?action=questions            -> toàn bộ câu hỏi hợp lệ
 *   GET  ?action=stats                -> số liệu tổng hợp (không có thông tin cá nhân)
 *   GET  ?action=clearcache&key=...   -> xóa cache (key = Script Property ADMIN_KEY)
 *   POST {action:'track', events:[]}  -> ghi sự kiện (gửi dạng text/plain)
 */

const TZ = 'Asia/Ho_Chi_Minh';
const TTL = { catalog: 600, lesson: 21600, questions: 600, stats: 300 }; // giây
const EVENT_TYPES = ['visit', 'lesson', 'quiz', 'profile'];

const SHEETS = {
  questions: { name: 'CauHoi', headers: ['ma_cau', 'nhom', 'chuyen_de', 'muc', 'cau_hoi', 'A', 'B', 'C', 'D', 'dap_an', 'giai_thich', 'can_cu'] },
  links: { name: 'HocLieu', headers: ['nhom', 'chuyen_de', 'tieu_de', 'loai', 'lien_ket', 'mo_ta'] },
  users: { name: 'NguoiDung', headers: ['ma_thiet_bi', 'don_vi', 'doi_tuong', 'lan_dau', 'lan_cuoi', 'so_ngay_truy_cap', 'so_hoc_lieu', 'so_luot_lam_bai'] },
  events: { name: 'NhatKy', headers: ['thoi_gian', 'ma_thiet_bi', 'su_kien', 'ma', 'tieu_de', 'che_do', 'diem', 'tong', 'dat', 'don_vi', 'doi_tuong'] },
};

// ======================= Điểm vào =======================

function doGet(e) {
  const p = (e && e.parameter) || {};
  try {
    switch (p.action) {
      case 'catalog':
        return json_(getCatalog_());
      case 'lesson':
        return json_(getLesson_(p.id));
      case 'questions':
        return json_(getQuestions_());
      case 'stats':
        return json_(getStats_());
      case 'clearcache':
        return json_(clearCache_(p.key));
      default:
        return json_({ ok: true, service: 'nang-luc-so', time: new Date().toISOString() });
    }
  } catch (err) {
    return json_({ ok: false, error: errMsg_(err) });
  }
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (body.action === 'track') return json_(track_(body.events));
    return json_({ ok: false, error: 'Hành động không hợp lệ' });
  } catch (err) {
    return json_({ ok: false, error: errMsg_(err) });
  }
}

// ======================= Học liệu =======================

function getCatalog_() {
  return cached_('catalog', TTL.catalog, function () {
    const root = DriveApp.getFolderById(requireProp_('ROOT_FOLDER_ID'));
    const groups = [];
    const it = root.getFolders();
    while (it.hasNext()) {
      const folder = it.next();
      const parsed = parseName_(folder.getName());
      if (!parsed) continue;
      const topics = [];
      const sub = folder.getFolders();
      while (sub.hasNext()) {
        const tf = sub.next();
        const tp = parseName_(tf.getName());
        if (!tp) continue;
        topics.push({ id: tp.id, title: tp.title, sort: tp.sort, lessons: listFiles_(tf) });
      }
      groups.push({
        id: parsed.id,
        title: parsed.title,
        description: folder.getDescription() || '',
        sort: parsed.sort,
        lessons: listFiles_(folder),
        topics: sortBy_(topics),
      });
    }
    sortBy_(groups);
    mergeLinkLessons_(groups);
    return { ok: true, groups: groups, updatedAt: new Date().toISOString() };
  });
}

// "1.2 Tên chuyên đề" -> { id: '1.2', title: 'Tên chuyên đề' }. Tên bắt đầu bằng "_" -> null (ẩn).
function parseName_(name) {
  name = String(name).trim();
  if (!name || name.charAt(0) === '_') return null;
  const m = name.match(/^(\d+(?:\.\d+)*)[.)\-_:\s]+(.+)$/);
  const id = m ? normId_(m[1]) : name;
  return { id: id, title: (m ? m[2] : name).trim(), sort: sortKey_(m ? m[1] : '') + name.toLowerCase() };
}

// "01.02" -> "1.2"
function normId_(s) {
  s = String(s == null ? '' : s).trim();
  return /^\d+(\.\d+)*\.?$/.test(s) ? s.replace(/\.$/, '').split('.').map(function (x) { return String(parseInt(x, 10)); }).join('.') : s;
}

function sortKey_(num) {
  return num ? num.split('.').map(function (x) { return ('0000' + parseInt(x, 10)).slice(-4); }).join('.') + ' ' : '9999 ';
}

function sortBy_(arr) {
  arr.sort(function (a, b) { return a.sort < b.sort ? -1 : a.sort > b.sort ? 1 : 0; });
  arr.forEach(function (x) { delete x.sort; });
  return arr;
}

function listFiles_(folder) {
  const out = [];
  const it = folder.getFiles();
  while (it.hasNext()) {
    const f = it.next();
    const name = f.getName();
    if (name.charAt(0) === '_' || f.isTrashed()) continue;
    let id = f.getId();
    let mime = f.getMimeType();
    if (mime === MimeType.SHORTCUT) {
      id = f.getTargetId();
      mime = f.getTargetMimeType();
    }
    if (mime === MimeType.GOOGLE_SHEETS || mime === MimeType.FOLDER) continue;
    const lesson = describeDriveFile_(id, mime);
    const parsed = parseName_(name.replace(/\.[a-z0-9]{2,5}$/i, '')) || { title: name };
    lesson.title = parsed.title;
    lesson.summary = f.getDescription() || '';
    lesson.updated = f.getLastUpdated().toISOString();
    lesson.source = 'drive';
    lesson.sort = name.toLowerCase();
    out.push(lesson);
  }
  return sortBy_(out);
}

function describeDriveFile_(id, mime) {
  const preview = 'https://drive.google.com/file/d/' + id + '/preview';
  const open = 'https://drive.google.com/file/d/' + id + '/view';
  if (mime === MimeType.GOOGLE_DOCS) return { id: id, type: 'doc', url: 'https://docs.google.com/document/d/' + id + '/view' };
  if (mime === MimeType.GOOGLE_SLIDES) return { id: id, type: 'slides', embedUrl: 'https://docs.google.com/presentation/d/' + id + '/embed', url: 'https://docs.google.com/presentation/d/' + id + '/view' };
  if (mime.indexOf('video/') === 0) return { id: id, type: 'video', embedUrl: preview, url: open };
  if (mime === MimeType.PDF) return { id: id, type: 'pdf', embedUrl: preview, url: open };
  if (/presentation|powerpoint/.test(mime)) return { id: id, type: 'slides', embedUrl: preview, url: open };
  return { id: id, type: 'file', embedUrl: preview, url: open };
}

// Thêm học liệu dạng liên kết từ tab HocLieu vào đúng nhóm/chuyên đề.
function mergeLinkLessons_(groups) {
  const sh = SpreadsheetApp.getActive().getSheetByName(SHEETS.links.name);
  if (!sh || sh.getLastRow() < 2) return;
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, SHEETS.links.headers.length).getDisplayValues();
  rows.forEach(function (r) {
    const topicId = normId_(r[1]);
    const groupId = normId_(r[0]) || topicId.split('.')[0];
    const link = String(r[4]).trim();
    if (!groupId || !link || !/^https:\/\//.test(link)) return;
    const g = groups.filter(function (x) { return x.id === groupId; })[0];
    if (!g) return;
    const t = topicId ? g.topics.filter(function (x) { return x.id === topicId; })[0] : null;
    const lesson = describeLink_(link, String(r[3]).trim().toLowerCase());
    lesson.id = 'hl-' + md5_(link).slice(0, 12);
    lesson.title = String(r[2]).trim() || 'Học liệu';
    lesson.summary = String(r[5]).trim();
    lesson.source = 'link';
    (t ? t.lessons : g.lessons).push(lesson);
  });
}

function describeLink_(link, kind) {
  let m = link.match(/drive\.google\.com\/(?:file\/d\/|open\?id=)([\w-]{20,})/);
  if (m) {
    const type = /video/.test(kind) ? 'video' : /slide|trình chiếu/.test(kind) ? 'slides' : /giáo trình|pdf|tài liệu/.test(kind) ? 'pdf' : 'file';
    return { type: type, embedUrl: 'https://drive.google.com/file/d/' + m[1] + '/preview', url: link };
  }
  m = link.match(/docs\.google\.com\/(document|presentation|spreadsheets)\/d\/([\w-]{20,})/);
  if (m) {
    const embed = m[1] === 'presentation' ? '/embed' : '/preview';
    return { type: m[1] === 'presentation' ? 'slides' : 'file', embedUrl: 'https://docs.google.com/' + m[1] + '/d/' + m[2] + embed, url: link };
  }
  m = link.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([\w-]{11})/);
  if (m) return { type: 'youtube', embedUrl: 'https://www.youtube.com/embed/' + m[1], url: link };
  return { type: 'link', url: link };
}

function getLesson_(id) {
  if (!id || !/^[\w-]{10,120}$/.test(id)) throw new Error('Mã bài học không hợp lệ');
  // Chỉ xuất tệp nằm trong thư mục học liệu, tránh lộ tài liệu khác của tài khoản chủ sở hữu.
  const lesson = findLesson_(id);
  if (!lesson) throw new Error('Không tìm thấy bài học');
  if (lesson.type !== 'doc') return { ok: true, id: id, html: '' };
  return cached_('lesson:' + id + ':' + lesson.updated, TTL.lesson, function () {
    const res = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id) + '/export?mimeType=text%2Fhtml', {
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
      muteHttpExceptions: true,
    });
    if (res.getResponseCode() !== 200) throw new Error('Không xuất được nội dung bài học (mã ' + res.getResponseCode() + ')');
    return { ok: true, id: id, html: cleanDocHtml_(res.getContentText('UTF-8')) };
  });
}

function findLesson_(id) {
  const groups = getCatalog_().groups;
  for (let i = 0; i < groups.length; i++) {
    const all = groups[i].lessons.concat.apply(groups[i].lessons, groups[i].topics.map(function (t) { return t.lessons; }));
    for (let j = 0; j < all.length; j++) if (all[j].id === id && all[j].source === 'drive') return all[j];
  }
  return null;
}

// Rút gọn HTML xuất từ Google Docs: bỏ CSS, giữ đậm/nghiêng, bỏ chuyển hướng liên kết của Google.
function cleanDocHtml_(html) {
  const css = (html.match(/<style[^>]*>([\s\S]*?)<\/style>/i) || [])[1] || '';
  const bold = {};
  const italic = {};
  css.replace(/\.(c\d+)\{([^}]*)\}/g, function (m, cls, decl) {
    if (/font-weight:\s*(700|bold)/.test(decl)) bold[cls] = true;
    if (/font-style:\s*italic/.test(decl)) italic[cls] = true;
    return m;
  });
  let body = (html.match(/<body[^>]*>([\s\S]*)<\/body>/i) || [])[1] || html;
  body = body
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(/<span class="([^"]*)">([\s\S]*?)<\/span>/g, function (m, cls, inner) {
      const cs = cls.split(/\s+/);
      let out = inner;
      if (cs.some(function (c) { return italic[c]; })) out = '<em>' + out + '</em>';
      if (cs.some(function (c) { return bold[c]; })) out = '<strong>' + out + '</strong>';
      return out;
    })
    .replace(/href="https:\/\/www\.google\.com\/url\?q=([^"&]+)[^"]*"/g, function (m, u) {
      return 'href="' + decodeURIComponent(u) + '"';
    })
    .replace(/\s(style|class|id)="[^"]*"/g, '')
    .replace(/<span>([\s\S]*?)<\/span>/g, '$1')
    .replace(/<p>\s*<\/p>/g, '');
  return body.trim();
}

// ======================= Câu hỏi =======================

function getQuestions_() {
  return cached_('questions', TTL.questions, function () {
    const sh = sheet_(SHEETS.questions);
    const last = sh.getLastRow();
    const questions = [];
    if (last < 2) return { ok: true, questions: questions };
    const rows = sh.getRange(2, 1, last - 1, SHEETS.questions.headers.length).getDisplayValues();
    rows.forEach(function (r, i) {
      const v = r.map(function (x) { return String(x).trim(); });
      const topic = normId_(v[2]);
      const group = normId_(v[1]) || topic.split('.')[0];
      const level = parseInt(v[3], 10) || 1;
      const ans = 'ABCD'.indexOf(v[9].toUpperCase().charAt(0));
      if (!v[4] || !group || ans < 0 || !v[5 + ans]) return; // câu thiếu dữ liệu: bỏ qua
      const options = [];
      let answer = -1;
      for (let k = 0; k < 4; k++) {
        if (!v[5 + k]) continue;
        if (k === ans) answer = options.length;
        options.push(v[5 + k]);
      }
      questions.push({ id: v[0] || 'r' + (i + 2), group: group, topic: topic, level: Math.min(4, Math.max(1, level)), q: v[4], options: options, answer: answer, explain: v[10], ref: v[11] });
    });
    return { ok: true, questions: questions };
  });
}

// ======================= Thống kê =======================

function track_(events) {
  if (!Array.isArray(events) || !events.length) return { ok: true, saved: 0 };
  events = events.slice(0, 100);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const usersSh = sheet_(SHEETS.users);
    const logSh = sheet_(SHEETS.events);
    const width = SHEETS.users.headers.length;
    const data = usersSh.getRange(1, 1, Math.max(1, usersSh.getLastRow()), width).getValues();
    const index = {};
    for (let i = 1; i < data.length; i++) if (data[i][0]) index[data[i][0]] = i;

    const now = new Date();
    const logRows = [];
    events.forEach(function (ev) {
      if (!ev || EVENT_TYPES.indexOf(ev.type) < 0) return;
      const device = clean_(ev.deviceId, 64);
      if (!device) return;
      let ts = new Date(ev.ts);
      if (isNaN(ts.getTime()) || ts > now || now - ts > 30 * 864e5) ts = now;

      let r = index[device];
      if (r === undefined) {
        r = data.length;
        data.push([device, '', '', ts, ts, 0, 0, 0]);
        index[device] = r;
      }
      const row = data[r];
      if (ev.unit) row[1] = clean_(ev.unit, 100);
      if (ev.group) row[2] = clean_(ev.group, 60);
      if (!(row[4] instanceof Date) || ts > row[4]) row[4] = ts;
      if (ev.type === 'visit') row[5] = (Number(row[5]) || 0) + 1;
      if (ev.type === 'lesson') row[6] = (Number(row[6]) || 0) + 1;
      if (ev.type === 'quiz') row[7] = (Number(row[7]) || 0) + 1;
      if (ev.type === 'profile') return;

      const isQuiz = ev.type === 'quiz';
      logRows.push([
        ts, device, ev.type, clean_(ev.ref, 64), clean_(ev.title, 200), isQuiz ? clean_(ev.mode, 20) : '',
        isQuiz ? num_(ev.score) : '', isQuiz ? num_(ev.total) : '', isQuiz && typeof ev.passed === 'boolean' ? ev.passed : '',
        row[1], row[2],
      ]);
    });

    usersSh.getRange(1, 1, data.length, width).setValues(data);
    if (logRows.length) logSh.getRange(logSh.getLastRow() + 1, 1, logRows.length, logRows[0].length).setValues(logRows);
    return { ok: true, saved: logRows.length };
  } finally {
    lock.releaseLock();
  }
}

function getStats_() {
  return cached_('stats', TTL.stats, function () {
    const now = new Date();
    const day = function (d) { return d instanceof Date ? Utilities.formatDate(d, TZ, 'yyyy-MM-dd') : ''; };
    const today = day(now);
    const users = readRows_(SHEETS.users).filter(function (r) { return r[0]; });
    const events = readRows_(SHEETS.events).filter(function (r) { return r[1]; });

    const totals = { users: users.length, activeToday: 0, active7: 0, visits: 0, lessonViews: 0, quizzes: 0, exams: 0, avgScore: 0, passRate: 0 };
    const byUnit = {};
    const byGroup = {};
    users.forEach(function (u) {
      const last = u[4] instanceof Date ? u[4].getTime() : 0;
      if (day(u[4]) === today) totals.activeToday++;
      if (now.getTime() - last <= 7 * 864e5) totals.active7++;
      totals.visits += Number(u[5]) || 0;
      inc_(byUnit, u[1] || 'Chưa khai báo');
      inc_(byGroup, u[2] || 'Chưa khai báo');
    });

    const daily = [];
    const dailyIdx = {};
    for (let i = 13; i >= 0; i--) {
      const d = day(new Date(now.getTime() - i * 864e5));
      dailyIdx[d] = daily.length;
      daily.push({ date: d, visits: 0, quizzes: 0 });
    }

    const byRef = {};
    let scoreSum = 0;
    let passed = 0;
    events.forEach(function (e) {
      const d = dailyIdx[day(e[0])];
      if (e[2] === 'visit' && d !== undefined) daily[d].visits++;
      if (e[2] === 'lesson') totals.lessonViews++;
      if (e[2] !== 'quiz') return;
      const p = Number(e[7]) > 0 ? (Number(e[6]) / Number(e[7])) * 100 : 0;
      totals.quizzes++;
      scoreSum += p;
      if (d !== undefined) daily[d].quizzes++;
      if (e[5] === 'exam') {
        totals.exams++;
        if (e[8] === true) passed++;
      }
      const key = String(e[3] || '?');
      const ref = byRef[key] || (byRef[key] = { id: key, title: String(e[4] || key), count: 0, sum: 0 });
      ref.count++;
      ref.sum += p;
    });
    totals.avgScore = totals.quizzes ? Math.round(scoreSum / totals.quizzes) : 0;
    totals.passRate = totals.exams ? Math.round((passed / totals.exams) * 100) : 0;

    return {
      ok: true,
      generatedAt: now.toISOString(),
      totals: totals,
      byUnit: toList_(byUnit),
      byGroup: toList_(byGroup),
      byRef: Object.keys(byRef)
        .map(function (k) { const r = byRef[k]; return { id: r.id, title: r.title, count: r.count, avg: Math.round(r.sum / r.count) }; })
        .sort(function (a, b) { return b.count - a.count; }),
      daily: daily,
    };
  });
}

// ======================= Quản trị =======================

/** Chạy một lần từ trình soạn thảo: tạo các tab cần thiết. */
function caiDatBanDau() {
  Object.keys(SHEETS).forEach(function (k) { sheet_(SHEETS[k]); });
  const id = PropertiesService.getScriptProperties().getProperty('ROOT_FOLDER_ID');
  Logger.log(id ? 'Thư mục học liệu: ' + DriveApp.getFolderById(id).getName() : 'Chưa có ROOT_FOLDER_ID. Chạy taoThuMucMau() hoặc tự đặt trong Script Properties.');
}

/** Tạo sẵn cây thư mục 8 nhóm / 20 chuyên đề trên Drive và đặt ROOT_FOLDER_ID. */
function taoThuMucMau() {
  const tree = [
    ['1. Nhận thức số và tư duy chuyển đổi số', ['1.1 Nhận thức về chuyển đổi số, đổi mới sáng tạo', '1.2 Nhận thức về công nghệ số, dữ liệu số, AI']],
    ['2. Khai thác dữ liệu và thông tin', ['2.1 Tìm kiếm, lọc, khai thác thông tin', '2.2 Kiểm chứng, xác thực dữ liệu', '2.3 Quản lý, lưu trữ, phân tích dữ liệu công việc']],
    ['3. Giao tiếp, hợp tác và thực thi công vụ trên môi trường số', ['3.1 Giao tiếp và phối hợp', '3.2 Danh tính số, chữ ký số, tài khoản công vụ', '3.3 Quy tắc ứng xử số']],
    ['4. Sáng tạo nội dung số và tự động hóa', ['4.1 Soạn thảo, tái tạo, tích hợp nội dung số', '4.2 Tự động hóa tác vụ']],
    ['5. An toàn thông tin và sử dụng AI có trách nhiệm', ['5.1 Bảo vệ thiết bị, tài khoản', '5.2 Bảo vệ dữ liệu cá nhân, bí mật nhà nước', '5.3 Sử dụng AI có trách nhiệm']],
    ['6. Giải quyết vấn đề và cải tiến quy trình', ['6.1 Xác định nhu cầu, lựa chọn giải pháp', '6.2 Cải tiến, tái cấu trúc quy trình số']],
    ['7. Khai thác hệ thống và nền tảng số dùng chung', ['7.1 Sử dụng hệ thống, nền tảng dùng chung', '7.2 Dashboard, báo cáo, dữ liệu điều hành', '7.3 Liên thông, chia sẻ dữ liệu']],
    ['8. Lãnh đạo số và quản trị thay đổi', ['8.1 Lãnh đạo chuyển đổi số', '8.2 Ra quyết định dựa trên dữ liệu']],
  ];
  const root = DriveApp.createFolder('Năng lực số – Học liệu');
  tree.forEach(function (g) {
    const gf = root.createFolder(g[0]);
    g[1].forEach(function (t) { gf.createFolder(t); });
  });
  PropertiesService.getScriptProperties().setProperty('ROOT_FOLDER_ID', root.getId());
  clearCache_(null, true);
  Logger.log('Đã tạo thư mục: ' + root.getUrl());
}

function clearCache_(key, force) {
  const adminKey = PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');
  if (!force && (!adminKey || key !== adminKey)) throw new Error('Sai khóa quản trị');
  CacheService.getScriptCache().removeAll(['catalog', 'questions', 'stats']);
  return { ok: true, cleared: true };
}

/** Chạy từ trình soạn thảo sau khi sửa câu hỏi/thư mục để web cập nhật ngay. */
function xoaCache() {
  clearCache_(null, true);
  Logger.log('Đã xóa cache.');
}

// ======================= Tiện ích =======================

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function errMsg_(err) {
  return String((err && err.message) || err);
}

function requireProp_(name) {
  const v = PropertiesService.getScriptProperties().getProperty(name);
  if (!v) throw new Error('Chưa cấu hình ' + name + ' trong Script Properties');
  return v;
}

function sheet_(def) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(def.name);
  if (!sh) {
    sh = ss.insertSheet(def.name);
    sh.getRange(1, 1, 1, def.headers.length).setValues([def.headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function readRows_(def) {
  const sh = sheet_(def);
  const last = sh.getLastRow();
  return last < 2 ? [] : sh.getRange(2, 1, last - 1, def.headers.length).getValues();
}

// Cắt độ dài và chặn công thức (=, +, -, @) khi ghi dữ liệu người dùng vào Sheet.
function clean_(v, max) {
  const s = String(v == null ? '' : v).trim().slice(0, max);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function num_(v) {
  const n = Number(v);
  return isFinite(n) ? n : '';
}

function inc_(obj, key) {
  obj[key] = (obj[key] || 0) + 1;
}

function toList_(obj) {
  return Object.keys(obj)
    .map(function (k) { return { label: k, count: obj[k] }; })
    .sort(function (a, b) { return b.count - a.count; });
}

function md5_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, s, Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); })
    .join('');
}

// CacheService giới hạn 100KB mỗi giá trị: chia nhỏ khi cần.
function cached_(key, ttl, fn) {
  const hit = cacheGet_(key);
  if (hit !== null) return hit;
  const val = fn();
  cachePut_(key, val, ttl);
  return val;
}

function cacheGet_(key) {
  const c = CacheService.getScriptCache();
  const head = c.get(key);
  if (head === null) return null;
  if (head.indexOf('chunks:') !== 0) return JSON.parse(head);
  const n = parseInt(head.slice(7), 10);
  const keys = [];
  for (let i = 0; i < n; i++) keys.push(key + '#' + i);
  const parts = c.getAll(keys);
  let s = '';
  for (let i = 0; i < n; i++) {
    if (parts[keys[i]] == null) return null;
    s += parts[keys[i]];
  }
  return JSON.parse(s);
}

function cachePut_(key, val, ttl) {
  try {
    const c = CacheService.getScriptCache();
    const s = JSON.stringify(val);
    const SIZE = 25000; // ký tự; tiếng Việt UTF-8 tới 3 byte/ký tự
    if (s.length <= SIZE) return c.put(key, s, ttl);
    const n = Math.ceil(s.length / SIZE);
    if (n > 150) return;
    const obj = {};
    for (let i = 0; i < n; i++) obj[key + '#' + i] = s.substr(i * SIZE, SIZE);
    c.putAll(obj, ttl);
    c.put(key, 'chunks:' + n, ttl);
  } catch (e) {
    // Quá giới hạn cache: bỏ qua, lần sau đọc trực tiếp.
  }
}
