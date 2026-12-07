// Lớp dữ liệu: gọi Google Apps Script (GET JSON), lưu đệm để dùng ngoại tuyến,
// và gửi sự kiện thống kê theo hàng đợi. Khi CONFIG.API_URL trống thì dùng data/demo.json.
import { CONFIG } from './config.js';
import { store } from './store.js';
import { pct, todayKey } from './ui.js';

const DATA_CACHE = 'nls-data-v1';
export const demoMode = !CONFIG.API_URL;

let demoData;
function demo() {
  return (demoData ||= fetch('data/demo.json').then((r) => {
    if (!r.ok) throw new Error('Không đọc được dữ liệu mẫu');
    return r.json();
  }));
}

async function fetchJson(params, timeoutMs = 25000) {
  const url = new URL(CONFIG.API_URL);
  for (const [k, v] of Object.entries(params)) if (v != null) url.searchParams.set(k, v);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`Máy chủ trả lỗi ${res.status}`);
    const data = await res.json();
    if (data.ok === false) throw new Error(data.error || 'Lỗi máy chủ');
    return data;
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('Máy chủ phản hồi quá lâu');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

const cacheUrl = (key) => `${location.origin}/__nls-data/${encodeURIComponent(key)}`;

async function cacheGet(key) {
  try {
    const res = await (await caches.open(DATA_CACHE)).match(cacheUrl(key));
    return res ? await res.json() : null;
  } catch {
    return null;
  }
}

async function cachePut(key, data) {
  try {
    const c = await caches.open(DATA_CACHE);
    await c.put(cacheUrl(key), new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } }));
  } catch {
    /* Cache API không khả dụng: bỏ qua */
  }
}

// Stale-while-revalidate: trả bản đã lưu ngay (nếu có) rồi làm mới ở nền cho lần sau.
const memo = new Map();
function swr(key, params) {
  if (memo.has(key)) return memo.get(key);
  const p = (async () => {
    const cached = await cacheGet(key);
    const fresh = fetchJson(params).then((d) => {
      cachePut(key, d);
      return d;
    });
    if (cached) {
      fresh.then((d) => memo.set(key, Promise.resolve(d))).catch(() => {});
      return cached;
    }
    return fresh;
  })();
  memo.set(key, p);
  p.catch(() => memo.delete(key));
  return p;
}

export async function getCatalog() {
  if (demoMode) {
    const d = await demo();
    return { groups: d.groups };
  }
  return swr('catalog', { action: 'catalog' });
}

export async function getLessonHtml(lesson) {
  if (demoMode) return { html: lesson.html || '' };
  // `updated` nằm trong khóa để bài sửa trên Drive được tải lại.
  return swr(`lesson:${lesson.id}:${lesson.updated || ''}`, { action: 'lesson', id: lesson.id });
}

export async function getQuestions() {
  if (demoMode) return { questions: (await demo()).questions };
  return swr('questions', { action: 'questions' });
}

export async function getStats() {
  if (demoMode) return localStats();
  return fetchJson({ action: 'stats' });
}

// ---------- Thống kê ----------

export function track(type, data = {}) {
  if (demoMode) return;
  const p = store.getProfile() || {};
  // Không gửi họ tên: chỉ mã thiết bị ngẫu nhiên, đơn vị, đối tượng.
  const evt = { type, ts: new Date().toISOString(), deviceId: store.deviceId(), unit: p.unit || '', group: p.group || '', ...data };
  store.setQueue([...store.queue(), evt]);
  flush();
}

let flushing = false;
export async function flush() {
  if (demoMode || flushing || !navigator.onLine) return;
  flushing = true;
  try {
    for (let q = store.queue(); q.length; q = store.queue()) {
      const batch = q.slice(0, 50);
      // text/plain để tránh preflight CORS mà Apps Script không hỗ trợ; no-cors vì không cần đọc phản hồi.
      await fetch(CONFIG.API_URL, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'track', events: batch }),
        keepalive: true,
      });
      store.setQueue(store.queue().slice(batch.length));
    }
  } catch {
    /* mạng lỗi: giữ hàng đợi, thử lại lần sau */
  } finally {
    flushing = false;
  }
}

// Ghi nhận lượt truy cập: tối đa một lần mỗi ngày cho mỗi thiết bị.
export function trackDailyVisit() {
  const today = todayKey();
  if (!store.getProfile() || store.lastVisit() === today) return;
  store.setLastVisit(today);
  track('visit');
}

// Thống kê chế độ demo: chỉ tính trên thiết bị này, cùng định dạng với API.
function localStats() {
  const hist = store.history();
  const profile = store.getProfile();
  const days = [];
  for (let i = 13; i >= 0; i--) days.push(todayKey(new Date(Date.now() - i * 864e5)));
  const daily = days.map((date) => ({
    date,
    visits: date === store.lastVisit() || hist.some((h) => todayKey(new Date(h.ts)) === date) ? 1 : 0,
    quizzes: hist.filter((h) => todayKey(new Date(h.ts)) === date).length,
  }));
  const byRef = {};
  for (const h of hist) {
    const t = (byRef[h.ref] ||= { id: h.ref, title: h.title, count: 0, sum: 0 });
    t.count++;
    t.sum += pct(h.score, h.total);
  }
  const exams = hist.filter((h) => h.mode === 'exam');
  return {
    ok: true,
    generatedAt: new Date().toISOString(),
    totals: {
      users: profile ? 1 : 0,
      activeToday: store.lastVisit() === todayKey() ? 1 : 0,
      active7: profile ? 1 : 0,
      visits: daily.reduce((s, d) => s + d.visits, 0),
      lessonViews: store.doneSet().size,
      quizzes: hist.length,
      exams: exams.length,
      avgScore: hist.length ? Math.round(hist.reduce((s, h) => s + pct(h.score, h.total), 0) / hist.length) : 0,
      passRate: exams.length ? Math.round((exams.filter((h) => h.passed).length / exams.length) * 100) : 0,
    },
    byUnit: profile ? [{ label: profile.unit, count: 1 }] : [],
    byGroup: profile ? [{ label: profile.group, count: 1 }] : [],
    byRef: Object.values(byRef).map((t) => ({ id: t.id, title: t.title, count: t.count, avg: Math.round(t.sum / t.count) })),
    daily,
  };
}
