import { CONFIG } from './config.js';
import { store } from './store.js';
import * as api from './api.js';
import { renderQuiz, buildExam, pickBalanced, passRuleText } from './quiz.js';
import { esc, icon, toast, pct, fmtNum, fmtDateTime, fmtDuration, sanitizeHtml, loadingHtml, errorHtml, emptyHtml, shuffle, menuRow, backLink, confirmDialog } from './ui.js';

const view = document.getElementById('view');
const LEVELS = [1, 2, 3, 4];
const FONT_STEPS = [0.9, 1, 1.12, 1.25];
const TYPE_LABEL = { doc: 'Bài đọc', video: 'Video', pdf: 'Giáo trình', slides: 'Trình chiếu', youtube: 'Video', file: 'Tài liệu', link: 'Liên kết' };
const TYPE_ICON = { doc: 'doc', video: 'video', youtube: 'video', pdf: 'book', slides: 'slides', file: 'doc', link: 'link' };

// ---------- Tiện ích dữ liệu ----------

const lessonsOf = (g) => [...(g.lessons || []), ...(g.topics || []).flatMap((t) => t.lessons || [])];
const groupTitles = (cat) => Object.fromEntries((cat?.groups || []).map((g) => [g.id, g.title]));
const questionsSafe = () => api.getQuestions().catch(() => ({ questions: [] }));

function findGroup(cat, gid) {
  const g = cat.groups.find((x) => x.id === gid);
  if (!g) throw new Error('Không tìm thấy nhóm năng lực');
  return g;
}

const kpi = (value, label) => `<div class="card p-3 sm:p-4"><b class="block text-2xl text-brand-700">${esc(value)}</b><span class="text-sm text-slate-600">${esc(label)}</span></div>`;
const pill = (num, text) => `<span class="rounded-full border border-white/30 bg-white/10 px-3 py-1 text-sm"><b class="text-amber-300">${esc(num)}</b> ${esc(text)}</span>`;

// ---------- Trang chủ ----------

async function renderHome(ctx) {
  const [cat, { questions }] = await Promise.all([api.getCatalog(), questionsSafe()]);
  if (!ctx.alive()) return;
  const p = store.getProfile();
  const hist = store.history();
  const wrongCount = Object.keys(store.wrong()).length;
  const topicCount = cat.groups.reduce((s, g) => s + (g.topics || []).length, 0);
  const lessonCount = cat.groups.reduce((s, g) => s + lessonsOf(g).length, 0);
  const lastExam = hist.find((h) => h.mode === 'exam');
  const last = lastExam || hist[0];
  const resultSub = last
    ? `Gần nhất: ${last.title} – ${last.score}/${last.total}${last.passed == null ? '' : last.passed ? ' (Đạt)' : ' (Chưa đạt)'} · ${hist.length} lượt`
    : 'Chưa có lần thi nào';

  view.innerHTML = `
    <section class="brand-gradient relative overflow-hidden rounded-2xl p-5 text-white shadow-md sm:p-6">
      <div class="pointer-events-none absolute inset-0 opacity-20 [background-image:radial-gradient(white_1px,transparent_1px)] [background-size:14px_14px] [mask-image:linear-gradient(to_left,black,transparent_60%)]"></div>
      <div class="relative">
        <span class="inline-block rounded bg-amber-400 px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-brand-900">Bình dân học vụ số</span>
        <div class="mt-3 flex items-center gap-3">
          <img src="icons/icon-192.png" alt="" class="size-12 rounded-xl ring-2 ring-white/50">
          <div><h1 class="text-2xl font-bold leading-tight">Năng lực số</h1><p class="text-white/85">Phường Ô Chợ Dừa</p></div>
        </div>
        <p class="mt-3 max-w-xl text-white/90">Tự học, tự ôn tập theo Khung năng lực số của thành phố Hà Nội (QĐ 1869-QĐ/TU, QĐ 3775/QĐ-UBND) và Bộ học liệu số (QĐ 2597/QĐ-SKHCN).</p>
        <div class="mt-4 flex flex-wrap gap-2">
          ${pill(fmtNum(questions.length), 'câu hỏi')}
          ${pill(cat.groups.length, 'nhóm năng lực')}
          ${pill(topicCount, 'chuyên đề')}
          ${pill(lessonCount, 'học liệu')}
        </div>
      </div>
    </section>

    <section class="card mt-4">
      <p class="text-slate-600">Đối tượng: <b class="text-slate-900">${esc(p.group)}</b> · ${esc(p.unit)} · <a href="#/ho-so" class="text-brand-700 underline">đổi</a></p>
      <div class="notice mt-3">${esc(CONFIG.TRACK_NOTE)}</div>
      <div class="mt-4 grid gap-3">
        ${menuRow({ href: '#/on-luyen', icon: 'list', title: 'Ôn luyện', sub: 'Chọn nhóm năng lực, làm từng câu, xem giải thích ngay' })}
        ${menuRow({ href: '#/thi-thu', icon: 'timer', title: 'Thi thử', sub: 'Đề chuẩn, đề Mức 3, đề Mức 4; có giờ, chấm điểm theo từng nhóm năng lực' })}
        ${menuRow({ href: '#/on-cau-sai', icon: 'retry', title: 'Ôn lại câu đã làm sai', sub: `${wrongCount} câu` })}
        ${menuRow({ href: '#/hoc-lieu', icon: 'book', title: 'Học liệu số', sub: 'Video, giáo trình, bài đọc theo từng chuyên đề (QĐ 2597/QĐ-SKHCN)' })}
        ${menuRow({ href: '#/ket-qua', icon: 'chart', title: 'Kết quả của tôi', sub: resultSub })}
      </div>
    </section>
    ${api.demoMode ? '<p class="notice notice-warn mt-4">Đang chạy <b>chế độ demo</b> với dữ liệu mẫu. Quản trị viên cấu hình <code>API_URL</code> trong <code>js/config.js</code> để lấy học liệu từ Google Drive.</p>' : ''}`;
}

// ---------- Ôn luyện ----------

async function renderPracticeSetup(ctx) {
  const [cat, { questions }] = await Promise.all([api.getCatalog(), api.getQuestions()]);
  if (!ctx.alive()) return;
  let level = 0;
  const count = (gid) => questions.filter((q) => q.group === gid && (!level || q.level === level)).length;

  view.innerHTML = `
    <section class="card">
      ${backLink('#/', 'Trang chủ')}
      <h1 class="text-xl font-bold">Ôn luyện</h1>
      <p class="mt-1 text-slate-600">Chọn một hoặc nhiều nhóm năng lực. Mỗi lượt ${CONFIG.PRACTICE_SIZE} câu ngẫu nhiên, xem đáp án và giải thích ngay sau khi chọn.</p>
      <h2 class="section-label">Mức độ</h2>
      <div class="flex flex-wrap gap-2" id="levels">
        ${[0, ...LEVELS].map((lv) => `<button type="button" data-level="${lv}" class="btn min-h-9 rounded-full px-4 text-sm">${lv ? `Mức ${lv}` : 'Tất cả'}</button>`).join('')}
      </div>
      <div class="mt-6 mb-2 flex items-center justify-between">
        <h2 class="font-bold text-brand-700">Nhóm năng lực</h2>
        <button type="button" id="toggleAll" class="text-sm font-medium text-brand-700 underline">Chọn tất cả</button>
      </div>
      <div class="grid gap-2" id="groups">
        ${cat.groups
          .map(
            (g) => `<label class="menu-row cursor-pointer has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
              <input type="checkbox" value="${esc(g.id)}" class="size-5 shrink-0 accent-brand-600">
              <span class="min-w-0 flex-1">${esc(g.id)}. ${esc(g.title)}</span>
              <span class="chip shrink-0" data-count="${esc(g.id)}"></span>
            </label>`,
          )
          .join('')}
      </div>
      <button type="button" id="start" class="btn btn-primary mt-5 w-full">Bắt đầu ôn luyện</button>
      <p class="mt-2 text-center text-sm text-slate-500">Không chọn nhóm nào = ôn ngẫu nhiên tất cả các nhóm.</p>
    </section>`;

  const update = () => {
    view.querySelectorAll('[data-level]').forEach((b) => {
      const on = Number(b.dataset.level) === level;
      b.classList.toggle('btn-primary', on);
    });
    view.querySelectorAll('[data-count]').forEach((el) => (el.textContent = `${count(el.dataset.count)} câu`));
  };
  view.querySelector('#levels').addEventListener('click', (e) => {
    const b = e.target.closest('[data-level]');
    if (!b) return;
    level = Number(b.dataset.level);
    update();
  });
  view.querySelector('#toggleAll').addEventListener('click', () => {
    const boxes = [...view.querySelectorAll('#groups input')];
    const all = boxes.every((b) => b.checked);
    boxes.forEach((b) => (b.checked = !all));
  });
  view.querySelector('#start').addEventListener('click', () => {
    const ids = [...view.querySelectorAll('#groups input:checked')].map((b) => b.value);
    location.hash = `#/on-luyen/${encodeURIComponent(ids.join(',') || 'all')}/${level}`;
  });
  update();
}

async function renderPractice(ctx, ids, level) {
  const lv = Number(level) || 0;
  const groups = ids === 'all' ? null : ids.split(',');
  const [cat, { questions }] = await Promise.all([api.getCatalog().catch(() => null), api.getQuestions()]);
  if (!ctx.alive()) return;
  const pool = questions.filter((q) => (!groups || groups.includes(q.group)) && (!lv || q.level === lv));
  if (!pool.length) {
    view.innerHTML = emptyHtml('Chưa có câu hỏi', 'Ngân hàng câu hỏi cho lựa chọn này đang được cập nhật.', '<a class="btn" href="#/on-luyen">Chọn lại</a>');
    return;
  }
  const titles = groupTitles(cat);
  const title = (groups?.length === 1 ? `Ôn nhóm ${groups[0]}` : groups ? `Ôn ${groups.length} nhóm` : 'Ôn ngẫu nhiên') + (lv ? ` · Mức ${lv}` : '');
  return renderQuiz(view, ctx, {
    mode: 'practice',
    title,
    ref: groups?.length === 1 ? groups[0] : 'all',
    backHref: '#/on-luyen',
    questions: pickBalanced(pool, CONFIG.PRACTICE_SIZE),
    groupTitles: titles,
  });
}

async function renderWrong(ctx) {
  const list = Object.values(store.wrong());
  if (!list.length) {
    view.innerHTML = emptyHtml('Không có câu nào cần ôn lại', 'Các câu bạn làm sai khi ôn luyện hoặc thi thử sẽ xuất hiện ở đây.', '<a class="btn" href="#/">Trang chủ</a>');
    return;
  }
  const cat = await api.getCatalog().catch(() => null);
  if (!ctx.alive()) return;
  return renderQuiz(view, ctx, { mode: 'wrong', title: 'Ôn câu đã sai', ref: 'wrong', backHref: '#/', questions: shuffle(list).slice(0, 20), groupTitles: groupTitles(cat) });
}

// ---------- Học liệu ----------

async function renderLibrary(ctx) {
  const cat = await api.getCatalog();
  if (!ctx.alive()) return;
  const done = store.doneSet();
  view.innerHTML = `
    <section class="card">
      ${backLink('#/', 'Trang chủ')}
      <h1 class="text-xl font-bold">Học liệu số</h1>
      <p class="mt-1 text-slate-600">Video bài giảng, giáo trình, bài trình chiếu theo ${cat.groups.length} nhóm năng lực, xem ngay trong ứng dụng hoặc mở trên Google Drive.</p>
      <div class="mt-4 grid gap-3">
        ${cat.groups
          .map((g) => {
            const ls = lessonsOf(g);
            const d = ls.filter((l) => done.has(l.id)).length;
            return menuRow({ href: `#/nhom/${encodeURIComponent(g.id)}`, icon: 'book', title: `${g.id}. ${g.title}`, sub: `${(g.topics || []).length} chuyên đề · ${ls.length} học liệu${ls.length ? ` · đã học ${d}/${ls.length}` : ''}` });
          })
          .join('')}
      </div>
    </section>`;
}

function lessonRow(gid, l, done) {
  const isDone = done.has(l.id);
  return `<a class="menu-row" href="#/bai/${encodeURIComponent(gid)}/${encodeURIComponent(l.id)}">
    <span class="icon-tile ${isDone ? 'bg-green-100 text-green-700' : ''}">${icon(isDone ? 'check' : TYPE_ICON[l.type] || 'doc')}</span>
    <span class="min-w-0 flex-1"><span class="block font-semibold">${esc(l.title)}</span>
      <span class="block truncate text-sm text-slate-600">${esc(TYPE_LABEL[l.type] || 'Tài liệu')}${l.summary ? ' · ' + esc(l.summary) : ''}</span></span>
    ${icon('next', 'size-4 text-slate-500')}
  </a>`;
}

async function renderGroup(ctx, gid) {
  const [cat, { questions }] = await Promise.all([api.getCatalog(), questionsSafe()]);
  if (!ctx.alive()) return;
  const g = findGroup(cat, gid);
  const done = store.doneSet();
  const qCount = questions.filter((q) => q.group === gid).length;
  const topics = [...(g.topics || [])];
  if ((g.lessons || []).length) topics.unshift({ id: '', title: 'Học liệu chung', lessons: g.lessons });

  view.innerHTML = `
    <section class="card">
      ${backLink('#/hoc-lieu', 'Học liệu số')}
      <h1 class="text-xl font-bold">${esc(g.id)}. ${esc(g.title)}</h1>
      ${g.description ? `<p class="mt-1 text-slate-600">${esc(g.description)}</p>` : ''}
      ${
        topics.length
          ? topics
              .map(
                (t) => `<h2 class="section-label">${t.id ? `${esc(t.id)} ` : ''}${esc(t.title)}</h2>
                ${(t.lessons || []).length ? `<div class="grid gap-2">${t.lessons.map((l) => lessonRow(gid, l, done)).join('')}</div>` : '<p class="text-sm text-slate-500">Chưa có học liệu.</p>'}`,
              )
              .join('')
          : '<p class="mt-4 text-slate-500">Học liệu của nhóm này đang được cập nhật.</p>'
      }
      ${qCount ? `<a class="btn btn-primary mt-6 w-full" href="#/on-luyen/${encodeURIComponent(gid)}/0">${icon('list', 'size-4')} Ôn luyện nhóm này (${qCount} câu)</a>` : ''}
    </section>`;
}

async function renderLesson(ctx, gid, lid) {
  const cat = await api.getCatalog();
  const g = findGroup(cat, gid);
  const all = lessonsOf(g);
  const idx = all.findIndex((l) => l.id === lid);
  if (idx < 0) throw new Error('Không tìm thấy học liệu');
  const lesson = all[idx];
  const next = all[idx + 1];

  let body;
  if (lesson.type === 'doc') {
    const { html } = await api.getLessonHtml(lesson);
    body = `<article class="lesson-prose mt-4">${sanitizeHtml(html) || '<p class="text-slate-500">Bài học chưa có nội dung.</p>'}</article>`;
  } else if (lesson.embedUrl) {
    const video = lesson.type === 'video' || lesson.type === 'youtube';
    body = `<div class="relative mt-4 w-full overflow-hidden rounded-xl bg-slate-100 ${video ? 'aspect-video' : 'aspect-[3/4] max-h-[80vh]'}">
        <iframe src="${esc(lesson.embedUrl)}" title="${esc(lesson.title)}" class="absolute inset-0 size-full border-0" allow="autoplay; fullscreen; encrypted-media" allowfullscreen loading="lazy"></iframe>
      </div>
      ${navigator.onLine ? '' : '<p class="notice notice-warn mt-3">Học liệu dạng video, giáo trình cần có kết nối mạng để xem.</p>'}`;
  } else {
    body = `<p class="mt-4">Học liệu này được mở trong trang mới.</p>`;
  }
  if (!ctx.alive()) return;

  if (store.markViewed(lesson.id)) api.track('lesson', { ref: lesson.id, title: lesson.title });

  const isDone = store.doneSet().has(lesson.id);
  view.innerHTML = `
    <section class="card">
      ${backLink(`#/nhom/${encodeURIComponent(gid)}`, `${g.id}. ${g.title}`)}
      <h1 class="text-xl font-bold">${esc(lesson.title)}</h1>
      <p class="mt-1 text-sm text-slate-500">${esc(TYPE_LABEL[lesson.type] || 'Tài liệu')}${lesson.summary ? ' · ' + esc(lesson.summary) : ''}</p>
      ${body}
      ${lesson.url ? `<a class="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 underline" href="${esc(lesson.url)}" target="_blank" rel="noopener">${icon('link', 'size-4')} Mở trên Google Drive</a>` : ''}
      <div class="mt-6 grid gap-3 sm:grid-cols-2">
        <button type="button" class="btn ${isDone ? 'border-green-600 text-green-700' : 'btn-primary'}" data-act="toggle-done">${icon('check', 'size-4')} ${isDone ? 'Đã hoàn thành' : 'Đánh dấu đã học'}</button>
        ${
          next
            ? `<a class="btn" href="#/bai/${encodeURIComponent(gid)}/${encodeURIComponent(next.id)}">Học liệu tiếp ${icon('next', 'size-4')}</a>`
            : `<a class="btn" href="#/on-luyen/${encodeURIComponent(gid)}/0">${icon('list', 'size-4')} Ôn luyện nhóm này</a>`
        }
      </div>
    </section>`;

  view.querySelector('[data-act="toggle-done"]').addEventListener('click', () => {
    store.setDone(lesson.id, !store.doneSet().has(lesson.id));
    ctx.reload();
  });
}

// ---------- Thi thử ----------

const availableFor = (part, questions) => questions.filter((q) => part.levels.includes(q.level)).length;

async function renderExamHome(ctx) {
  const { questions } = await api.getQuestions();
  if (!ctx.alive()) return;
  const [main, ...others] = CONFIG.EXAMS;
  const opt = (main.optionalParts || [])[0];
  const optAvail = opt ? availableFor(opt, questions) : 0;
  const mainMissing = main.parts.reduce((s, p) => s + Math.max(0, p.count - availableFor(p, questions)), 0);

  view.innerHTML = `
    <section class="card">
      ${backLink('#/', 'Trang chủ')}
      <h1 class="text-xl font-bold">Thi thử</h1>
      <p class="mt-2 font-medium">${esc(main.desc)}</p>
      <p class="mt-1 text-slate-600">Theo QĐ 3775/QĐ-UBND: ${esc(passRuleText(main).replace(/^Đ/, 'đ'))} Đề được bốc ngẫu nhiên, rải đều các nhóm năng lực; đáp án chỉ hiện sau khi nộp bài.</p>
      ${
        opt
          ? `<label class="mt-4 flex items-start gap-3 ${optAvail ? 'cursor-pointer' : 'opacity-50'}">
              <input type="checkbox" id="withOpt" class="mt-1 size-5 shrink-0 accent-brand-600" ${optAvail ? '' : 'disabled'}>
              <span>Làm thêm ${esc(opt.label)} (tự chọn): ${opt.count} câu, cộng ${opt.minutes} phút${opt.note ? ` (${esc(opt.note)})` : ''}${optAvail ? '' : ' – ngân hàng chưa có câu'}</span>
            </label>`
          : ''
      }
      ${mainMissing ? `<p class="notice notice-warn mt-3">Ngân hàng câu hỏi hiện còn thiếu ${mainMissing} câu so với đề chuẩn nên đề sẽ ngắn hơn.</p>` : ''}
      <div class="mt-5 grid grid-cols-2 gap-3">
        <a class="btn" href="#/">Quay lại</a>
        <button type="button" class="btn btn-primary" id="startMain">Bắt đầu thi</button>
      </div>

      <h2 class="section-label">Thi theo mức</h2>
      <p class="text-slate-600">Đề nâng cao cho cán bộ phấn đấu đạt Mức 3, Mức 4, đặc biệt ở vị trí tham mưu, tổng hợp, CNTT, chuyển đổi số.</p>
      <div class="mt-3 grid gap-3">
        ${others
          .map((ex) => {
            const avail = ex.parts.reduce((s, p) => s + availableFor(p, questions), 0);
            const sub = `${ex.desc}, ${ex.minutes} phút · ${avail ? `bốc từ ${avail} câu` : 'chưa có câu hỏi'}`;
            return avail
              ? menuRow({ href: `#/thi/${encodeURIComponent(ex.id)}/0`, icon: 'timer', title: ex.title, sub })
              : `<div class="menu-row opacity-60"><span class="icon-tile">${icon('timer')}</span><span class="flex-1"><span class="block font-semibold">${esc(ex.title)}</span><span class="block text-sm text-slate-600">${esc(sub)}</span></span></div>`;
          })
          .join('')}
      </div>
    </section>`;

  view.querySelector('#startMain').addEventListener('click', () => {
    const withOpt = view.querySelector('#withOpt')?.checked ? 1 : 0;
    location.hash = `#/thi/${encodeURIComponent(main.id)}/${withOpt}`;
  });
}

async function renderExam(ctx, examId, withOpt) {
  const config = CONFIG.EXAMS.find((e) => e.id === examId);
  if (!config) throw new Error('Không tìm thấy đề thi');
  const [cat, { questions: pool }] = await Promise.all([api.getCatalog().catch(() => null), api.getQuestions()]);
  if (!ctx.alive()) return;
  const { exam, questions, missing } = buildExam(config, pool, withOpt === '1');
  if (!questions.length) {
    view.innerHTML = emptyHtml('Chưa có câu hỏi', 'Ngân hàng chưa có câu hỏi cho đề này.', '<a class="btn" href="#/thi-thu">Quay lại</a>');
    return;
  }
  if (missing) toast(`Ngân hàng còn thiếu ${missing} câu, đề có ${questions.length} câu`);
  return renderQuiz(view, ctx, { mode: 'exam', title: exam.title, ref: exam.id, backHref: '#/thi-thu', questions, exam, groupTitles: groupTitles(cat) });
}

// ---------- Kết quả, thống kê, hồ sơ, giới thiệu ----------

function renderResults() {
  const hist = store.history();
  const modeLabel = { exam: 'Thi thử', practice: 'Ôn luyện', wrong: 'Ôn câu sai' };
  view.innerHTML = `
    <section class="card">
      ${backLink('#/', 'Trang chủ')}
      <h1 class="text-xl font-bold">Kết quả của tôi</h1>
      ${
        hist.length
          ? `<ul class="mt-4 grid gap-2">${hist
              .map(
                (h) => `<li class="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3">
                  <div class="min-w-0">
                    <p class="font-semibold">${esc(h.title)}</p>
                    <p class="text-sm text-slate-500">${modeLabel[h.mode] || ''} · ${fmtDateTime(h.ts)} · ${fmtDuration(h.durationSec)}</p>
                    ${h.parts?.length > 1 ? `<p class="text-sm text-slate-500">${h.parts.map((p) => `${esc(p.label)}: ${p.score}/${p.total}`).join(' · ')}</p>` : ''}
                  </div>
                  <div class="shrink-0 text-right">
                    <p class="font-bold">${h.score}/${h.total}</p>
                    ${
                      h.passed == null
                        ? `<p class="text-sm text-slate-500">${pct(h.score, h.total)}%</p>`
                        : `<span class="rounded-md px-2 py-0.5 text-sm font-semibold ${h.passed ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-700'}">${h.passed ? 'Đạt' : 'Chưa đạt'}</span>`
                    }
                  </div>
                </li>`,
              )
              .join('')}</ul>
            <p class="mt-3 text-center text-sm text-slate-500">Kết quả chỉ lưu trên thiết bị này.</p>`
          : `<p class="mt-3 text-slate-600">Chưa có lần làm bài nào.</p><a class="btn btn-primary mt-4" href="#/thi-thu">Thi thử ngay</a>`
      }
    </section>`;
}

function barList(items) {
  if (!items?.length) return '<p class="text-sm text-slate-500">Chưa có dữ liệu.</p>';
  const max = Math.max(...items.map((i) => i.count), 1);
  return `<ul class="space-y-3">${items
    .map(
      (i) => `<li><div class="flex justify-between gap-3 text-sm"><span>${esc(i.label)}</span><b class="tabular-nums">${fmtNum(i.count)}</b></div>
        <div class="mt-1 h-2 overflow-hidden rounded-full bg-slate-200"><div class="h-full rounded-full bg-brand-600" style="width:${(i.count / max) * 100}%"></div></div></li>`,
    )
    .join('')}</ul>`;
}

async function renderStats(ctx) {
  const [s, cat] = await Promise.all([api.getStats(), api.getCatalog().catch(() => null)]);
  if (!ctx.alive()) return;
  const t = s.totals;
  const maxDaily = Math.max(1, ...s.daily.map((d) => d.visits));
  const refTitle = (r) =>
    CONFIG.EXAMS.find((e) => e.id === r.id)?.title ||
    (r.id === 'all' ? 'Ôn ngẫu nhiên' : r.id === 'wrong' ? 'Ôn câu sai' : cat?.groups.find((g) => g.id === r.id)?.title || r.title || r.id);

  view.innerHTML = `
    <section class="card">
      ${backLink('#/', 'Trang chủ')}
      <h1 class="text-xl font-bold">Thống kê truy cập</h1>
      ${api.demoMode ? '<p class="notice notice-warn mt-3">Chế độ demo: số liệu chỉ tính trên thiết bị này. Cấu hình <code>API_URL</code> để xem thống kê toàn phường.</p>' : ''}
    </section>
    <div class="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
      ${kpi(fmtNum(t.users), 'Người tham gia')}
      ${kpi(fmtNum(t.activeToday), 'Truy cập hôm nay')}
      ${kpi(fmtNum(t.active7), 'Hoạt động 7 ngày')}
      ${kpi(fmtNum(t.visits), 'Lượt truy cập')}
      ${kpi(fmtNum(t.lessonViews), 'Lượt xem học liệu')}
      ${kpi(fmtNum(t.quizzes), 'Lượt ôn & thi')}
      ${kpi(t.quizzes ? t.avgScore + '%' : '–', 'Điểm trung bình')}
      ${kpi(t.exams ? t.passRate + '%' : '–', 'Tỷ lệ thi thử đạt')}
    </div>
    <section class="card mt-3">
      <h2 class="font-bold">Người truy cập 14 ngày gần đây</h2>
      <div class="mt-4 grid h-44 grid-cols-14 items-end gap-1">
        ${s.daily
          .map(
            (d) => `<div class="flex h-full min-w-0 flex-col items-center justify-end gap-1" title="${esc(d.date)}: ${d.visits} người truy cập, ${d.quizzes} lượt làm bài">
              <small class="text-[0.7rem] text-slate-500">${d.visits || ''}</small>
              <span class="block w-full max-w-7 min-h-0.5 rounded-t bg-brand-600" style="height:${(d.visits / maxDaily) * 100}%"></span>
              <small class="text-[0.65rem] text-slate-500">${esc(d.date.slice(8))}</small>
            </div>`,
          )
          .join('')}
      </div>
    </section>
    <section class="card mt-3"><h2 class="mb-3 font-bold">Người tham gia theo đơn vị</h2>${barList(s.byUnit)}</section>
    <section class="card mt-3"><h2 class="mb-3 font-bold">Người tham gia theo đối tượng</h2>${barList(s.byGroup)}</section>
    <section class="card mt-3">
      <h2 class="mb-2 font-bold">Ôn luyện và thi thử</h2>
      ${
        s.byRef?.length
          ? `<table class="w-full text-sm"><thead><tr class="border-b border-slate-200 text-left text-slate-500"><th class="py-2">Nội dung</th><th class="py-2 text-right">Lượt</th><th class="py-2 text-right">Điểm TB</th></tr></thead><tbody>
              ${s.byRef.map((r) => `<tr class="border-b border-slate-100"><td class="py-2 pr-2">${esc(refTitle(r))}</td><td class="py-2 text-right tabular-nums">${fmtNum(r.count)}</td><td class="py-2 text-right tabular-nums">${r.avg}%</td></tr>`).join('')}
            </tbody></table>`
          : '<p class="text-sm text-slate-500">Chưa có dữ liệu.</p>'
      }
    </section>
    <p class="mt-3 text-center text-sm text-slate-500">Cập nhật ${fmtDateTime(s.generatedAt)}. Không thu thập họ tên; mỗi thiết bị được tính là một người tham gia.</p>`;
}

function renderProfile(ctx) {
  const p = store.getProfile();
  const first = !p;
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.navigator.standalone;
  view.innerHTML = `
    ${
      first
        ? `<section class="brand-gradient rounded-2xl p-5 text-white shadow-md">
            <h1 class="text-2xl font-bold">Chào mừng anh, chị!</h1>
            <p class="mt-1 text-white/90">Ứng dụng tự học, tự ôn tập nâng cao năng lực số dành cho cán bộ, công chức, viên chức và người lao động ${esc(CONFIG.ORG_NAME)}.</p>
          </section>`
        : ''
    }
    <form class="card ${first ? 'mt-4' : ''} grid gap-4" id="profileForm">
      ${first ? '' : backLink('#/', 'Trang chủ') + '<h1 class="text-xl font-bold">Hồ sơ</h1>'}
      <label class="grid gap-1.5 font-semibold">Họ và tên <span class="text-sm font-normal text-slate-500">Không bắt buộc, chỉ lưu trên máy này</span>
        <input name="name" maxlength="80" autocomplete="name" class="field" value="${esc(p?.name)}">
      </label>
      <label class="grid gap-1.5 font-semibold">Đơn vị công tác
        <select name="unit" required class="field">
          <option value="">– Chọn đơn vị –</option>
          ${CONFIG.UNITS.map((u) => `<option ${p?.unit === u ? 'selected' : ''}>${esc(u)}</option>`).join('')}
        </select>
      </label>
      <fieldset class="grid gap-2">
        <legend class="mb-1.5 font-semibold">Đối tượng</legend>
        ${CONFIG.GROUPS.map(
          (g, i) => `<label class="menu-row cursor-pointer has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
            <input type="radio" name="group" value="${esc(g)}" class="size-5 accent-brand-600" ${p?.group === g ? 'checked' : ''} ${i === 0 ? 'required' : ''}> ${esc(g)}</label>`,
        ).join('')}
      </fieldset>
      <p class="text-sm text-slate-500">Để thống kê số người tham gia, ứng dụng gửi về phường: mã thiết bị ngẫu nhiên, đơn vị, đối tượng, lượt truy cập, lượt xem học liệu và điểm ôn tập. Họ tên và bài làm chi tiết không được gửi đi.</p>
      <button class="btn btn-primary w-full" type="submit">${first ? 'Bắt đầu' : 'Lưu thay đổi'}</button>
    </form>
    ${
      first
        ? ''
        : `<section class="card mt-4">
            <h2 class="font-bold">Dữ liệu trên máy</h2>
            <p class="mt-1 text-sm text-slate-600">Xóa tiến độ học, lịch sử làm bài và danh sách câu sai trên thiết bị này.</p>
            <button type="button" class="btn btn-danger mt-3" data-act="clear">Xóa dữ liệu</button>
          </section>`
    }
    ${isIos ? '<p class="notice mt-4">Cài ứng dụng trên iPhone/iPad: mở bằng Safari, nhấn nút Chia sẻ rồi chọn “Thêm vào MH chính”.</p>' : ''}`;

  view.querySelector('#profileForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    store.setProfile({ name: String(f.get('name') || '').trim(), unit: f.get('unit'), group: f.get('group') });
    if (first) api.trackDailyVisit();
    else api.track('profile');
    toast(first ? 'Chào mừng anh, chị đến với ứng dụng!' : 'Đã lưu hồ sơ');
    location.hash = '#/';
  });
  view.querySelector('[data-act="clear"]')?.addEventListener('click', async () => {
    if (!(await confirmDialog('Xóa toàn bộ tiến độ và kết quả trên thiết bị này?', { ok: 'Xóa', danger: true }))) return;
    store.clearAll();
    toast('Đã xóa dữ liệu');
    ctx.reload();
  });
}

function renderAbout() {
  view.innerHTML = `
    <section class="card">
      ${backLink('#/', 'Trang chủ')}
      <h1 class="text-xl font-bold">Giới thiệu, căn cứ</h1>
      <p class="mt-2">Ứng dụng giúp cán bộ, công chức, viên chức, người lao động ${esc(CONFIG.ORG_NAME)} tự học, tự ôn tập, nâng cao năng lực số theo Khung năng lực số của thành phố Hà Nội.</p>
      <h2 class="section-label">Căn cứ</h2>
      <ul class="list-disc space-y-1 pl-6">
        <li>QĐ 1869-QĐ/TU: Khung năng lực số của thành phố Hà Nội.</li>
        <li>QĐ 3775/QĐ-UBND: Quy chế đánh giá năng lực số.</li>
        <li>QĐ 2597/QĐ-SKHCN: Bộ học liệu số theo Khung năng lực số phiên bản 2.0.</li>
        <li>QĐ 757/QĐ-BKHCN: Khung kỹ năng số cơ bản.</li>
      </ul>
      <p class="notice notice-warn mt-4">Đây là công cụ ôn tập. Kỳ đánh giá chính thức do Thành phố tổ chức trên nền tảng của Thành phố. Số câu, thời gian, ngưỡng đạt của đề thi thử là đề xuất của phường.</p>
      <h2 class="section-label">Dữ liệu</h2>
      <ul class="list-disc space-y-1 pl-6">
        <li>Họ tên, kết quả từng bài và danh sách câu sai chỉ lưu trên thiết bị đang dùng; có thể xóa trong mục Hồ sơ.</li>
        <li>Để thống kê, ứng dụng gửi về phường: mã thiết bị ngẫu nhiên, đơn vị, đối tượng, lượt truy cập, học liệu đã mở và điểm số các lượt ôn, thi.</li>
      </ul>
    </section>`;
}

// ---------- Router ----------

const routes = [
  [/^\/$/, renderHome],
  [/^\/on-luyen$/, renderPracticeSetup],
  [/^\/on-luyen\/([^/]+)\/(\d)$/, renderPractice],
  [/^\/on-cau-sai$/, renderWrong],
  [/^\/hoc-lieu$/, renderLibrary],
  [/^\/nhom\/([^/]+)$/, renderGroup],
  [/^\/bai\/([^/]+)\/([^/]+)$/, renderLesson],
  [/^\/thi-thu$/, renderExamHome],
  [/^\/thi\/([^/]+)\/([01])$/, renderExam],
  [/^\/ket-qua$/, renderResults],
  [/^\/thong-ke$/, renderStats],
  [/^\/ho-so$/, renderProfile],
  [/^\/gioi-thieu$/, renderAbout],
];

let navToken = 0;
let cleanup = null;

async function router() {
  if (cleanup) {
    try {
      cleanup();
    } catch {
      /* bỏ qua */
    }
    cleanup = null;
  }
  const token = ++navToken;
  const path = location.hash.replace(/^#/, '') || '/';
  if (!store.getProfile() && path !== '/ho-so' && path !== '/gioi-thieu') {
    location.replace('#/ho-so');
    return;
  }
  const route = routes.find(([re]) => re.test(path)) || routes[0];
  const params = (path.match(route[0]) || []).slice(1).map(decodeURIComponent);

  const ctx = {
    alive: () => token === navToken,
    reload: router,
    setCleanup: (fn) => {
      if (token === navToken) cleanup = fn;
    },
  };
  view.innerHTML = loadingHtml();
  window.scrollTo(0, 0);
  try {
    const fn = await route[1](ctx, ...params);
    if (typeof fn === 'function') ctx.setCleanup(fn);
  } catch (err) {
    console.error(err);
    if (ctx.alive()) view.innerHTML = errorHtml(err);
  }
}

// ---------- Khởi động ----------

function setupFontSize() {
  const apply = (v) => document.documentElement.style.setProperty('--app-scale', v);
  apply(store.fontScale());
  document.querySelectorAll('[data-font]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const cur = FONT_STEPS.indexOf(store.fontScale());
      const next = FONT_STEPS[Math.min(FONT_STEPS.length - 1, Math.max(0, (cur < 0 ? 1 : cur) + Number(btn.dataset.font)))];
      store.setFontScale(next);
      apply(next);
    }),
  );
}

function setupInstall() {
  // Hai nút: trong thanh tiêu đề (điện thoại) và nút nổi (màn hình lớn).
  const btns = [...document.querySelectorAll('[data-install]')];
  const show = (on) => btns.forEach((b) => (b.hidden = !on));
  let deferred = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    show(true);
  });
  btns.forEach((b) =>
    b.addEventListener('click', async () => {
      if (!deferred) return;
      deferred.prompt();
      await deferred.userChoice;
      deferred = null;
      show(false);
    }),
  );
  window.addEventListener('appinstalled', () => {
    show(false);
    toast('Đã cài đặt ứng dụng');
  });
}

function setupOnline() {
  const bar = document.getElementById('offline');
  const update = () => {
    bar.hidden = navigator.onLine;
    if (navigator.onLine) api.flush();
  };
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  update();
}

document.addEventListener('click', (e) => {
  if (e.target.closest('[data-act="reload"]')) router();
});
window.addEventListener('hashchange', router);
setupFontSize();
setupInstall();
setupOnline();
api.trackDailyVisit();
router();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch((err) => console.warn('SW:', err)));
}
