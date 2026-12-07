export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

let toastTimer;
export function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('opacity-0', 'translate-y-4');
  el.classList.add('opacity-100', 'translate-y-0');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.add('opacity-0', 'translate-y-4');
    el.classList.remove('opacity-100', 'translate-y-0');
  }, 2800);
}

// Hộp thoại xác nhận trong trang (thay cho confirm()). Trả về Promise<boolean>.
export function confirmDialog(message, { ok = 'Đồng ý', cancel = 'Quay lại', danger = false, detail = '' } = {}) {
  return new Promise((resolve) => {
    const prevFocus = document.activeElement;
    const wrap = document.createElement('div');
    wrap.className = 'fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4';
    wrap.innerHTML = `
      <div role="alertdialog" aria-modal="true" aria-labelledby="dlgTitle" class="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl">
        <p id="dlgTitle" class="text-lg font-semibold">${esc(message)}</p>
        ${detail ? `<p class="mt-1 text-sm text-slate-600">${esc(detail)}</p>` : ''}
        <div class="mt-5 grid grid-cols-2 gap-3">
          <button type="button" class="btn" data-r="0">${esc(cancel)}</button>
          <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-r="1">${esc(ok)}</button>
        </div>
      </div>`;
    const close = (val) => {
      document.removeEventListener('keydown', onKey);
      wrap.remove();
      prevFocus?.focus?.();
      resolve(val);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') close(false);
    };
    wrap.addEventListener('click', (e) => {
      const b = e.target.closest('[data-r]');
      if (b) close(b.dataset.r === '1');
      else if (e.target === wrap) close(false);
    });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(wrap);
    wrap.querySelector('[data-r="1"]').focus();
  });
}

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function todayKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function fmtDateTime(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return '';
  return d.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function fmtDuration(sec) {
  sec = Math.max(0, Math.round(sec));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

export function pct(score, total) {
  return total ? Math.round((score / total) * 100) : 0;
}

export function fmtNum(n) {
  return Number(n || 0).toLocaleString('vi-VN');
}

// Nội dung bài học do quản trị viên soạn trên Google Docs; vẫn lọc bỏ mã thực thi cho chắc chắn.
export function sanitizeHtml(html) {
  const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
  doc.querySelectorAll('script,style,iframe,object,embed,link,meta,form,input,button').forEach((n) => n.remove());
  doc.body.querySelectorAll('*').forEach((el) => {
    for (const a of [...el.attributes]) {
      const n = a.name.toLowerCase();
      const badUrl = (n === 'href' || n === 'src') && /^\s*(javascript|data):/i.test(a.value) && el.tagName !== 'IMG';
      if (n.startsWith('on') || n === 'style' || n === 'class' || n === 'id' || badUrl) el.removeAttribute(a.name);
    }
    if (el.tagName === 'A') {
      el.setAttribute('target', '_blank');
      el.setAttribute('rel', 'noopener');
    }
    if (el.tagName === 'IMG') el.setAttribute('loading', 'lazy');
  });
  return doc.body.innerHTML;
}

const ICONS = {
  home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  chart: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/><line x1="3" y1="20" x2="21" y2="20"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
  doc: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
  list: '<rect x="4" y="3" width="16" height="18" rx="2"/><line x1="8" y1="8" x2="16" y2="8"/><line x1="8" y1="12" x2="16" y2="12"/><line x1="8" y1="16" x2="12" y2="16"/>',
  video: '<circle cx="12" cy="12" r="10"/><polygon points="10 8 16 12 10 16 10 8"/>',
  slides: '<rect x="2" y="3" width="20" height="14" rx="2" ry="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/>',
  link: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
  timer: '<circle cx="12" cy="13" r="8"/><polyline points="12 9 12 13 14.5 15"/><line x1="9" y1="2" x2="15" y2="2"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  back: '<polyline points="15 18 9 12 15 6"/>',
  next: '<polyline points="9 18 15 12 9 6"/>',
  flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/>',
  retry: '<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>',
  alert: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
};

export function icon(name, cls = 'size-5') {
  return `<svg class="${cls} shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}

// Một dòng menu: ô biểu tượng, tiêu đề, mô tả, mũi tên.
export function menuRow({ href, icon: ic, title, sub = '', attrs = '' }) {
  return `<a class="menu-row" href="${href}" ${attrs}>
    <span class="icon-tile">${icon(ic)}</span>
    <span class="min-w-0 flex-1"><span class="block font-semibold">${esc(title)}</span>${sub ? `<span class="block text-sm text-slate-600">${esc(sub)}</span>` : ''}</span>
    ${icon('next', 'size-4 text-slate-500')}
  </a>`;
}

export function backLink(href, label = 'Quay lại') {
  return `<a href="${href}" class="link-back">${icon('back', 'size-4')} ${esc(label)}</a>`;
}

export function loadingHtml(text = 'Đang tải…') {
  return `<div class="card flex flex-col items-center gap-3 py-12 text-slate-600">
    <div class="size-9 animate-spin rounded-full border-4 border-slate-200 border-t-brand-600" aria-hidden="true"></div>
    <p>${esc(text)}</p></div>`;
}

export function errorHtml(err) {
  const offline = !navigator.onLine;
  return `<div class="card flex flex-col items-center gap-2 py-10 text-center">
    ${icon('alert', 'size-10 text-slate-400')}
    <p class="font-semibold">${offline ? 'Không có kết nối mạng' : 'Không tải được dữ liệu'}</p>
    <p class="text-sm text-slate-600">${esc(offline ? 'Nội dung này chưa được lưu trên máy. Hãy kết nối mạng rồi thử lại.' : err?.message || err)}</p>
    <button class="btn mt-2" data-act="reload">${icon('retry', 'size-4')} Thử lại</button>
  </div>`;
}

export function emptyHtml(title, text, action = '') {
  return `<div class="card flex flex-col items-center gap-2 py-10 text-center">
    ${icon('book', 'size-10 text-slate-400')}
    <p class="font-semibold">${esc(title)}</p><p class="text-sm text-slate-600">${esc(text)}</p>${action ? `<div class="mt-2">${action}</div>` : ''}
  </div>`;
}
