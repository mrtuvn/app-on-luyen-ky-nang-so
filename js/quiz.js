// Bộ làm bài: ôn luyện (xem đáp án ngay), ôn câu sai, và thi thử (tính giờ, đánh dấu xem lại, chấm khi nộp).
import { store } from './store.js';
import { track } from './api.js';
import { esc, icon, shuffle, fmtDuration, pct, toast, confirmDialog } from './ui.js';

const KEYS = 'ABCD';
const WEAK_PCT = 60; // nhóm dưới ngưỡng này được gợi ý ôn thêm

// Bốc `count` câu từ `pool`, rải đều theo nhóm năng lực.
export function pickBalanced(pool, count) {
  const byGroup = new Map();
  for (const q of shuffle(pool)) {
    if (!byGroup.has(q.group)) byGroup.set(q.group, []);
    byGroup.get(q.group).push(q);
  }
  const lists = shuffle([...byGroup.values()]);
  const out = [];
  while (out.length < count && lists.some((l) => l.length)) {
    for (const l of lists) if (l.length && out.length < count) out.push(l.pop());
  }
  return shuffle(out);
}

// Tạo đề theo cấu hình (kèm phần tự chọn nếu có). Trả về đề thực tế, danh sách câu và số câu còn thiếu.
export function buildExam(config, pool, withOptional = false) {
  const extra = withOptional ? config.optionalParts || [] : [];
  const exam = {
    ...config,
    minutes: config.minutes + extra.reduce((s, p) => s + (p.minutes || 0), 0),
    parts: [...config.parts, ...extra.map((p) => ({ ...p, optional: true }))],
  };
  const questions = [];
  let missing = 0;
  exam.parts.forEach((part, partIdx) => {
    // Câu bốc ở phần này của đề sẽ không bị bốc lại ở phần sau.
    const used = new Set(questions.map((q) => q.id));
    const picked = pickBalanced(pool.filter((q) => part.levels.includes(q.level) && !used.has(q.id)), part.count);
    missing += part.count - picked.length;
    picked.forEach((q) => questions.push({ ...q, part: partIdx }));
  });
  return { exam, questions, missing };
}

export function passRuleText(exam) {
  const required = exam.parts.filter((p) => !p.optional);
  if (exam.passRule === 'each' && required.length > 1) return `Đạt khi được từ ${exam.passPct}% ở ${required.map((p) => p.label).join(' và ')}.`;
  return `Cần từ ${exam.passPct}% số câu.`;
}

/**
 * spec: { mode: 'practice'|'wrong'|'exam', title, ref, backHref, questions, exam?, groupTitles? }
 * Trả về hàm dọn dẹp (gỡ sự kiện, dừng đồng hồ) cho router.
 */
export function renderQuiz(view, ctx, spec) {
  const { mode, questions: qs, exam } = spec;
  const groupTitles = spec.groupTitles || {};
  const isExam = mode === 'exam';
  const n = qs.length;
  const answers = new Array(n).fill(null);
  const marked = new Set();
  const started = Date.now();
  const deadline = isExam ? started + exam.minutes * 60000 : 0;
  let cur = 0;
  let finished = false;
  let submitting = false;
  let timer = null;

  const groupLabel = (gid) => (groupTitles[gid] ? `${gid}. ${groupTitles[gid]}` : `Nhóm ${gid}`);

  function tags(q, part = q.part) {
    return `<div class="flex flex-wrap gap-1.5">
      <span class="chip">${esc(groupLabel(q.group))}</span>
      ${q.level ? `<span class="chip">Mức ${q.level}</span>` : ''}
      ${isExam && exam.parts.length > 1 && exam.parts[part] ? `<span class="chip chip-amber">${esc(exam.parts[part].label)}</span>` : ''}
    </div>`;
  }

  function optionsHtml(q, chosen, { reveal, locked }) {
    return q.options
      .map((o, i) => {
        let cls = '';
        if (reveal && i === q.answer) cls = 'is-correct';
        else if (reveal && i === chosen) cls = 'is-wrong';
        else if (!reveal && chosen === i) cls = 'is-selected';
        return `<button type="button" class="opt ${cls}" data-opt="${i}" ${locked ? 'disabled' : ''} aria-pressed="${chosen === i}">
          <span class="opt-key">${KEYS[i]}</span><span class="pt-0.5">${esc(o)}</span></button>`;
      })
      .join('');
  }

  function explainHtml(q) {
    if (!q.explain && !q.ref) return '';
    return `<div class="explain mt-3">${q.explain ? `<p>${esc(q.explain)}</p>` : ''}${q.ref ? `<p class="mt-1 text-sm text-slate-500">Căn cứ: ${esc(q.ref)}</p>` : ''}</div>`;
  }

  function render() {
    const q = qs[cur];
    const chosen = answers[cur];
    const locked = !isExam && chosen != null;
    const answered = answers.filter((a) => a != null).length;
    const nextDisabled = !isExam && !locked;

    const feedback = locked
      ? `<p class="mt-4 font-semibold ${chosen === q.answer ? 'text-green-700' : 'text-red-700'}">${chosen === q.answer ? 'Chính xác!' : `Chưa đúng. Đáp án đúng: ${KEYS[q.answer]}`}</p>${explainHtml(q)}`
      : '';

    const nav = isExam
      ? `<div class="mt-5 grid grid-cols-3 gap-2">
          <button type="button" class="btn px-2" data-act="prev" ${cur === 0 ? 'disabled' : ''}><span class="max-sm:hidden">Câu trước</span><span class="sm:hidden">‹ Trước</span></button>
          <button type="button" class="btn px-2 ${marked.has(cur) ? 'border-amber-400 bg-amber-50' : ''}" data-act="mark">${icon('flag', 'size-4')}<span class="max-sm:hidden">${marked.has(cur) ? 'Bỏ đánh dấu' : 'Đánh dấu xem lại'}</span><span class="sm:hidden">${marked.has(cur) ? 'Bỏ dấu' : 'Đánh dấu'}</span></button>
          <button type="button" class="btn px-2" data-act="next" ${cur === n - 1 ? 'disabled' : ''}><span class="max-sm:hidden">Câu sau</span><span class="sm:hidden">Sau ›</span></button>
        </div>
        <div class="mt-4 flex flex-wrap gap-1.5" aria-label="Danh sách câu">
          ${qs.map((_, i) => `<button type="button" class="qcell ${answers[i] != null ? 'is-done' : ''} ${marked.has(i) ? 'is-marked' : ''} ${i === cur ? 'is-cur' : ''}" data-go="${i}" aria-label="Câu ${i + 1}">${i + 1}</button>`).join('')}
        </div>
        <p class="mt-2 text-sm text-slate-500">Đã trả lời ${answered}/${n}${marked.size ? ` · Đánh dấu ${marked.size}` : ''}</p>
        <button type="button" class="btn btn-primary mt-4 w-full" data-act="submit">Nộp bài</button>`
      : `<div class="mt-5 grid grid-cols-2 gap-2">
          <button type="button" class="btn" data-act="prev" ${cur === 0 ? 'disabled' : ''}>Câu trước</button>
          ${
            cur < n - 1
              ? `<button type="button" class="btn btn-primary" data-act="next" ${nextDisabled ? 'disabled' : ''}>Câu tiếp</button>`
              : `<button type="button" class="btn btn-primary" data-act="submit" ${nextDisabled ? 'disabled' : ''}>Xem kết quả</button>`
          }
        </div>`;

    view.innerHTML = `
      <section class="card">
        <div class="flex items-center justify-between gap-3">
          <p class="min-w-0 truncate">${esc(spec.title)} · Câu ${cur + 1}/${n}</p>
          ${
            isExam
              ? `<span id="timer" class="shrink-0 rounded-lg bg-amber-100 px-2.5 py-1 font-bold tabular-nums text-amber-900"></span>`
              : `<a href="${spec.backHref}" class="shrink-0 text-sm font-medium text-brand-700 hover:underline">Thoát</a>`
          }
        </div>
        <div class="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200"><div class="h-full rounded-full bg-brand-600 transition-all" style="width:${((cur + 1) / n) * 100}%"></div></div>
        <div class="mt-4">${tags(q)}</div>
        <h2 class="mt-2 text-lg font-semibold leading-snug">${esc(q.q)}</h2>
        <div class="mt-3 grid gap-2.5">${optionsHtml(q, chosen, { reveal: locked, locked })}</div>
        ${feedback}
        ${nav}
      </section>`;
    tick();
  }

  function tick() {
    if (!isExam || finished) return;
    const left = Math.max(0, Math.round((deadline - Date.now()) / 1000));
    const el = document.getElementById('timer');
    if (el) {
      el.textContent = fmtDuration(left);
      el.classList.toggle('bg-red-100', left <= 300);
      el.classList.toggle('text-red-800', left <= 300);
    }
    if (left <= 0) {
      toast('Hết giờ làm bài – hệ thống tự nộp bài');
      finish();
    }
  }

  function finish() {
    if (finished) return;
    finished = true;
    clearInterval(timer);
    document.querySelector('[role="alertdialog"]')?.parentElement?.remove();
    const durationSec = Math.round((Date.now() - started) / 1000);
    const results = qs.map((q, i) => ({ question: stripPart(q), part: q.part, chosen: answers[i], correct: answers[i] === q.answer }));
    const score = results.filter((r) => r.correct).length;

    let parts = [];
    let passed = null;
    if (isExam) {
      parts = exam.parts.map((p, idx) => {
        const rs = results.filter((r) => r.part === idx);
        return { label: p.label, optional: !!p.optional, score: rs.filter((r) => r.correct).length, total: rs.length };
      });
      const required = parts.filter((p) => !p.optional);
      const reqScore = required.reduce((s, p) => s + p.score, 0);
      const reqTotal = required.reduce((s, p) => s + p.total, 0);
      passed =
        exam.passRule === 'each'
          ? required.every((p) => p.total > 0 && pct(p.score, p.total) >= exam.passPct)
          : reqTotal > 0 && pct(reqScore, reqTotal) >= exam.passPct;
    }

    // Ôn câu sai: chỉ những câu đã trả lời mới cập nhật danh sách câu sai.
    store.updateWrong(results.filter((r) => r.chosen != null || mode !== 'wrong'));
    const record = { id: Date.now().toString(36), ts: new Date().toISOString(), mode, ref: spec.ref, title: spec.title, score, total: n, passed, parts, durationSec };
    store.addHistory(record);
    track('quiz', { ref: spec.ref, title: spec.title, mode, score, total: n, passed });
    renderResult(record, results);
  }

  function byGroup(results) {
    const m = new Map();
    for (const r of results) {
      const g = m.get(r.question.group) || { id: r.question.group, score: 0, total: 0 };
      g.total++;
      if (r.correct) g.score++;
      m.set(g.id, g);
    }
    return [...m.values()].sort((a, b) => a.id.localeCompare(b.id, 'vi', { numeric: true }));
  }

  function renderResult(record, results) {
    const p = pct(record.score, record.total);
    const wrongCount = Object.keys(store.wrong()).length;
    const groups = byGroup(results);
    const heading = isExam ? `Kết quả thi thử · ${spec.title}` : `Kết quả · ${spec.title}`;

    view.innerHTML = `
      <section class="card">
        <h1 class="text-xl font-bold">${esc(heading)}</h1>
        <div class="mt-4 flex items-center gap-5">
          <div class="score-ring" style="--p:${p}"><span><b class="text-2xl">${record.score}/${record.total}</b><small class="text-slate-500">${p}% đúng</small></span></div>
          <div>
            ${
              record.passed == null
                ? `<p class="text-slate-600">Thời gian: ${fmtDuration(record.durationSec)}</p>`
                : `<span class="inline-block rounded-md px-3 py-1 font-bold ${record.passed ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-700'}">${record.passed ? 'ĐẠT' : 'CHƯA ĐẠT'}</span>
                   <p class="mt-2 text-slate-600">${esc(passRuleText(exam))}</p>
                   <p class="text-sm text-slate-500">Thời gian làm bài: ${fmtDuration(record.durationSec)}</p>`
            }
          </div>
        </div>
        ${
          record.parts.length > 1
            ? `<div class="mt-4 grid gap-2 ${record.parts.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}">${record.parts
                .map(
                  (pt) => `<div class="rounded-xl border border-slate-200 px-3 py-2">
                    <p class="text-sm text-slate-600">${esc(pt.label)}${pt.optional ? ' (tự chọn)' : ''}</p>
                    <p class="font-bold">${pt.score}/${pt.total} <span class="font-normal text-slate-500">(${pct(pt.score, pt.total)}%)</span></p></div>`,
                )
                .join('')}</div>`
            : ''
        }
        <h2 class="section-label">Theo nhóm năng lực</h2>
        <ul class="space-y-3">
          ${groups
            .map((g) => {
              const gp = pct(g.score, g.total);
              return `<li>
                <div class="flex justify-between gap-3"><span>${esc(groupLabel(g.id))}</span><span class="shrink-0 tabular-nums">${g.score}/${g.total} (${gp}%)</span></div>
                <div class="mt-1 h-2 overflow-hidden rounded-full bg-slate-200"><div class="h-full rounded-full ${gp < WEAK_PCT ? 'bg-red-600' : 'bg-brand-600'}" style="width:${gp}%"></div></div>
                ${gp < WEAK_PCT ? `<a href="#/on-luyen/${encodeURIComponent(g.id)}/0" class="text-sm text-brand-700 underline">Ôn nhóm này</a>` : ''}
              </li>`;
            })
            .join('')}
        </ul>
        <p class="mt-3 text-sm text-slate-500">Nhóm dưới ${WEAK_PCT}% là nhóm nên ôn thêm.</p>
        <div class="mt-5 grid grid-cols-2 gap-3">
          <a class="btn" href="#/">Về trang chính</a>
          <button type="button" class="btn btn-primary" data-act="retry">Làm lượt mới</button>
        </div>
        ${wrongCount ? `<a class="btn mt-3 w-full" href="#/on-cau-sai">${icon('retry', 'size-4')} Ôn lại ${wrongCount} câu đã làm sai</a>` : ''}
      </section>

      <h2 class="section-label">Xem lại từng câu</h2>
      <div class="space-y-3">
        ${results
          .map(
            ({ question: q, part, chosen, correct }, i) => `<details class="card group" ${correct ? '' : 'open'}>
              <summary class="cursor-pointer list-none">
                <span class="mr-1 inline-block transition group-open:rotate-90">▸</span> ${i + 1}.
                <span class="mx-1 rounded-md px-2 py-0.5 text-sm font-semibold ${correct ? 'bg-green-100 text-green-800' : chosen == null ? 'bg-slate-200 text-slate-700' : 'bg-red-100 text-red-700'}">${correct ? 'Đúng' : chosen == null ? 'Bỏ trống' : 'Sai'}</span>
                ${esc(q.q)}
              </summary>
              <div class="mt-3">${tags(q, part)}</div>
              <div class="mt-3 grid gap-2">${optionsHtml(q, chosen, { reveal: true, locked: true })}</div>
              ${explainHtml(q)}
            </details>`,
          )
          .join('')}
      </div>`;
    window.scrollTo(0, 0);
  }

  async function submit() {
    if (submitting) return;
    const left = answers.filter((a) => a == null).length;
    const detail = [left ? `Còn ${left} câu chưa trả lời.` : '', marked.size ? `${marked.size} câu đang đánh dấu xem lại.` : ''].filter(Boolean).join(' ');
    if (isExam) {
      submitting = true;
      const ok = await confirmDialog('Anh, chị chắc chắn nộp bài?', { ok: 'Nộp bài', detail });
      submitting = false;
      if (!ok || finished) return;
    }
    finish();
  }

  function onClick(e) {
    if (finished) {
      if (e.target.closest('[data-act="retry"]')) ctx.reload();
      return;
    }
    const opt = e.target.closest('[data-opt]');
    if (opt) {
      if (!isExam && answers[cur] != null) return;
      answers[cur] = Number(opt.dataset.opt);
      render();
      return;
    }
    const go = e.target.closest('[data-go]');
    if (go) {
      cur = Number(go.dataset.go);
      render();
      return;
    }
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'prev' && cur > 0) cur--;
    else if (act === 'next' && cur < n - 1) cur++;
    else if (act === 'mark') marked.has(cur) ? marked.delete(cur) : marked.add(cur);
    else if (act === 'submit') return void submit();
    else return;
    render();
  }

  function onBeforeUnload(e) {
    if (!finished && answers.some((a) => a != null)) e.preventDefault();
  }

  view.addEventListener('click', onClick);
  window.addEventListener('beforeunload', onBeforeUnload);
  if (isExam) timer = setInterval(tick, 1000);
  render();

  return () => {
    clearInterval(timer);
    view.removeEventListener('click', onClick);
    window.removeEventListener('beforeunload', onBeforeUnload);
    document.querySelector('[role="alertdialog"]')?.parentElement?.remove();
  };
}

function stripPart(q) {
  const { part, ...rest } = q;
  return rest;
}
