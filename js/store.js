// Dữ liệu cá nhân lưu trên trình duyệt (localStorage). Không có gì ở đây được gửi đi
// ngoại trừ những trường api.track() chọn gửi (không gồm họ tên).
const K = {
  device: 'nls.device',
  profile: 'nls.profile',
  done: 'nls.done',
  viewed: 'nls.viewed',
  history: 'nls.history',
  wrong: 'nls.wrong',
  queue: 'nls.queue',
  lastVisit: 'nls.lastVisit',
  fontScale: 'nls.fontScale',
};

function read(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* hết dung lượng hoặc bị chặn: bỏ qua */
  }
}

function randomId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
}

export const store = {
  deviceId() {
    let id = read(K.device, null);
    if (!id) {
      id = randomId();
      write(K.device, id);
    }
    return id;
  },

  getProfile: () => read(K.profile, null),
  setProfile: (p) => write(K.profile, p),

  // Bài học đã đánh dấu hoàn thành
  doneSet: () => new Set(read(K.done, [])),
  setDone(id, done) {
    const s = this.doneSet();
    done ? s.add(id) : s.delete(id);
    write(K.done, [...s]);
  },

  // Bài học đã mở (để chỉ gửi thống kê lượt học một lần cho mỗi bài)
  markViewed(id) {
    const s = new Set(read(K.viewed, []));
    if (s.has(id)) return false;
    s.add(id);
    write(K.viewed, [...s]);
    return true;
  },

  history: () => read(K.history, []),
  addHistory(record) {
    write(K.history, [record, ...this.history()].slice(0, 300));
  },

  // Câu làm sai: { [questionId]: questionObject } — lưu nguyên câu để ôn lại được cả khi ngoại tuyến.
  wrong: () => read(K.wrong, {}),
  updateWrong(results) {
    const w = this.wrong();
    for (const { question, correct } of results) {
      if (correct) delete w[question.id];
      else w[question.id] = question;
    }
    write(K.wrong, w);
  },

  queue: () => read(K.queue, []),
  setQueue: (q) => write(K.queue, q.slice(-500)),

  lastVisit: () => read(K.lastVisit, ''),
  setLastVisit: (d) => write(K.lastVisit, d),

  // Cỡ chữ A-/A+ (index.html đọc khóa này trước khi vẽ trang)
  fontScale: () => read(K.fontScale, 1),
  setFontScale: (v) => write(K.fontScale, v),

  clearAll() {
    Object.values(K).forEach((k) => {
      if (k !== K.device && k !== K.fontScale) localStorage.removeItem(k);
    });
  },
};
