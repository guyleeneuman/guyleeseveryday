const STORAGE_KEY = 'guylee_everyday_v2';
const TEAM_MEMBERS = ['חשמונאים', '906', '17', '450'];
const todayISO = () => new Date().toISOString().split('T')[0];

let state = loadState();
let activeFilter = 'all';
let selectedTeam = TEAM_MEMBERS[0];
let calView = 'week';
let calCursor = new Date();
let selectedDate = todayISO();

function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) return JSON.parse(raw);
  return {
    tasks: [
      { id: 1, title: 'בדיקת סטטוס בוקר', due: todayISO(), priority: 'medium', routine: true, done: false, team: null },
      { id: 2, title: 'מעבר על תג״בים פתוחים', due: todayISO(), priority: 'high', routine: false, done: false, team: null }
    ]
  };
}
const saveState = () => localStorage.setItem(STORAGE_KEY, JSON.stringify(state));

function greetingPrefix() {
  const h = new Date().getHours();
  if (h < 12) return 'בוקר טוב';
  if (h < 17) return 'צהריים טובים';
  if (h < 21) return 'ערב טוב';
  return 'לילה טוב';
}

function fmtDate(iso) {
  if (!iso) return '';
  return new Date(iso + 'T00:00:00').toLocaleDateString('he-IL', { day: 'numeric', month: 'short' });
}

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2100);
}

window.addEventListener('DOMContentLoaded', () => {
  const word = greetingPrefix();
  document.getElementById('greeting-prefix').textContent = `${word}, גיא-לי`;
  document.getElementById('today-date').textContent = new Date().toLocaleDateString('he-IL', {
    weekday: 'long', day: 'numeric', month: 'long'
  });

  document.getElementById('task-due').value = todayISO();
  document.getElementById('ocr-due').value = todayISO();
  document.getElementById('team-task-date').value = todayISO();

  setTimeout(() => document.getElementById('splash-screen').classList.add('hide'), 1550);
  bind();
  renderAll();
});

function bind() {
  document.querySelectorAll('.dock-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.dock-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`view-${btn.dataset.view}`).classList.add('active');
      renderAll();
    });
  });

  const setFilter = (f) => {
    activeFilter = f;
    document.querySelectorAll('.chip').forEach(c => c.classList.toggle('active', c.dataset.filter === f));
    renderHome();
  };
  document.querySelectorAll('.chip[data-filter]').forEach(c => c.addEventListener('click', () => setFilter(c.dataset.filter)));
  document.querySelectorAll('.metric-tile[data-filter]').forEach(t => t.addEventListener('click', () => setFilter(t.dataset.filter)));

  document.getElementById('open-add-task').onclick = () => openSheet('task-modal');
  document.getElementById('open-scan-modal').onclick = () => openSheet('scan-modal');
  document.getElementById('assistant-btn').onclick = () => { openSheet('assistant-modal'); runBrief('plan'); };

  document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => closeSheet(b.dataset.close)));
  document.querySelectorAll('.sheet-backdrop').forEach(bg => bg.addEventListener('click', e => { if (e.target === bg) bg.classList.remove('open'); }));

  document.getElementById('add-task-form').addEventListener('submit', e => {
    e.preventDefault();
    const title = document.getElementById('task-title').value.trim();
    if (!title) return;
    state.tasks.unshift({
      id: Date.now(),
      title,
      due: document.getElementById('task-due').value,
      priority: document.getElementById('task-priority').value,
      routine: document.getElementById('task-routine').checked,
      done: false,
      team: null
    });
    saveState();
    e.target.reset();
    document.getElementById('task-due').value = selectedDate || todayISO();
    closeSheet('task-modal');
    renderAll();
    toast('נשמר');
  });

  document.getElementById('notebook-input').addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;
    document.getElementById('ocr-status').classList.remove('hidden');
    document.getElementById('ocr-results-wrap').classList.add('hidden');
    try {
      const { data: { text } } = await Tesseract.recognize(file, 'heb+eng');
      document.getElementById('ocr-text').value = text.trim();
      document.getElementById('ocr-results-wrap').classList.remove('hidden');
    } catch {
      toast('לא הצלחתי לקרוא את הדף');
    } finally {
      document.getElementById('ocr-status').classList.add('hidden');
    }
  });

  document.getElementById('save-ocr-tasks').addEventListener('click', () => {
    const lines = document.getElementById('ocr-text').value
      .split('\n').map(l => l.replace(/^[-*•\d.)\s]+/, '').trim()).filter(l => l.length > 2);
    if (!lines.length) return toast('אין שורות להוספה');
    const due = document.getElementById('ocr-due').value || todayISO();
    lines.forEach((title, i) => state.tasks.unshift({ id: Date.now() + i, title, due, priority: 'medium', routine: false, done: false, team: null }));
    saveState();
    document.getElementById('ocr-results-wrap').classList.add('hidden');
    document.getElementById('ocr-text').value = '';
    closeSheet('scan-modal');
    renderAll();
    toast(`נוספו ${lines.length} משימות`);
  });

  document.querySelectorAll('.seg').forEach(s => s.addEventListener('click', () => {
    document.querySelectorAll('.seg').forEach(x => x.classList.remove('active'));
    s.classList.add('active');
    calView = s.dataset.calview;
    renderCalendar();
  }));
  document.getElementById('cal-prev').onclick = () => { calCursor.setDate(calCursor.getDate() + (calView === 'week' ? -7 : -30)); renderCalendar(); };
  document.getElementById('cal-next').onclick = () => { calCursor.setDate(calCursor.getDate() + (calView === 'week' ? 7 : 30)); renderCalendar(); };
  document.getElementById('add-for-selected-date').onclick = () => { document.getElementById('task-due').value = selectedDate; openSheet('task-modal'); };

  document.getElementById('team-task-submit').onclick = () => {
    const inp = document.getElementById('team-task-input');
    const title = inp.value.trim();
    if (!title) return;
    state.tasks.unshift({
      id: Date.now(), title,
      due: document.getElementById('team-task-date').value || todayISO(),
      priority: 'medium', routine: false, done: false, team: selectedTeam
    });
    inp.value = '';
    saveState();
    renderAll();
    toast(`נוסף ל-${selectedTeam}`);
  };

  document.querySelectorAll('.prompt-row .chip').forEach(c => c.addEventListener('click', () => runBrief(c.dataset.prompt)));
}

const openSheet = id => document.getElementById(id).classList.add('open');
const closeSheet = id => document.getElementById(id).classList.remove('open');
const esc = s => s.replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));

window.toggleTask = id => {
  const t = state.tasks.find(x => x.id === id);
  if (!t) return;
  t.done = !t.done;
  saveState();
  renderAll();
  if (t.done) toast('המשימה הושלמה ונשמרה בלו״ז');
};

let pendingDeleteId = null;

window.deleteTask = id => {
  const t = state.tasks.find(x => x.id === id);
  if (!t) return;
  pendingDeleteId = id;
  document.getElementById('delete-task-name').textContent = `"${t.title}"`;
  openSheet('delete-modal');
};

document.getElementById('confirm-delete-btn').addEventListener('click', () => {
  if (pendingDeleteId === null) return;
  state.tasks = state.tasks.filter(x => x.id !== pendingDeleteId);
  pendingDeleteId = null;
  saveState();
  closeSheet('delete-modal');
  renderAll();
  toast('המשימה נמחקה');
});


function taskCard(t) {
  const today = todayISO();
  const overdue = !t.done && t.due && t.due < today;
  const el = document.createElement('div');
  el.className = `task-card ${t.done ? 'done' : ''} ${overdue ? 'overdue' : ''}`;
  el.innerHTML = `
    <button class="check-box" onclick="toggleTask(${t.id})">${t.done ? '✓' : ''}</button>
    <div class="task-main">
      <div class="task-title">${esc(t.title)}</div>
      <div class="badges">
        ${t.due ? `<span class="badge ${overdue ? 'b-overdue' : 'b-due'}">${overdue ? 'חריגת תג״ב · ' : 'תג״ב '}${fmtDate(t.due)}</span>` : ''}
        ${t.routine ? `<span class="badge b-routine">שוטפת</span>` : ''}
        ${t.priority === 'high' ? `<span class="badge b-high">גבוהה</span>` : ''}
        ${t.team ? `<span class="badge b-team">קה״ד ${t.team}</span>` : ''}
      </div>
    </div>
    <button class="del-btn" onclick="deleteTask(${t.id})">×</button>
  `;
  return el;
}

function renderHome() {
  const today = typeof localISO === 'function' ? localISO() : todayISO();
  const personal = state.tasks.filter(t => !t.team);
  const isRoutine = t => Boolean(t.routine || (t.cadence && t.cadence !== 'none'));

  let list = [...personal];
  if (activeFilter === 'all') list = list.filter(t => !t.done);
  if (activeFilter === 'urgent') list = list.filter(t => !t.done && t.due <= today);
  if (activeFilter === 'routine') list = list.filter(t => isRoutine(t) && !t.done);
  if (activeFilter === 'done') list = list.filter(t => t.done);
  list.sort((a, b) => (a.done - b.done) || (a.due || '').localeCompare(b.due || ''));

  const box = document.getElementById('tasks-container');
  box.innerHTML = list.length ? '' : `<div class="empty">אין משימות בתצוגה הזו</div>`;
  list.forEach(t => box.appendChild(taskCard(t)));

  const total = personal.length;
  const done = personal.filter(t => t.done).length;
  const pct = total ? Math.round((done / total) * 100) : 0;

  const progressFill = document.getElementById('progress-fill');
  if (progressFill) progressFill.style.width = `${pct}%`;

  const progressText = document.getElementById('progress-text');
  if (progressText) { progressText.textContent = `${pct}%`; progressText.style.setProperty('--progress', `${pct}%`); }

  document.getElementById('stat-today').textContent = personal.filter(t => !t.done && t.due <= today).length;
  document.getElementById('stat-routine').textContent = state.tasks.filter(t => isRoutine(t) && !t.done).length;
  document.getElementById('stat-done').textContent = done;

  const nextFocus = personal.filter(t => !t.done).sort((a, b) => (a.due || '').localeCompare(b.due || ''))[0];
  const heroTitle = document.getElementById('hero-title');
  const heroMeta = document.getElementById('hero-meta');

  if (heroTitle) heroTitle.textContent = nextFocus ? nextFocus.title : 'הכל סגור להיום';
  if (heroMeta) {
    heroMeta.textContent = nextFocus
      ? `${nextFocus.due < today ? 'חריגת תג״ב · ' : 'תג״ב '}${fmtDate(nextFocus.due)}${isRoutine(nextFocus) ? ' · שוטפת' : ''}`
      : 'אפשר לנשום ';
  }
}

function renderCalendar() {
  const grid = document.getElementById('calendar-grid');
  grid.innerHTML = '';
  document.getElementById('cal-title').textContent = calCursor.toLocaleDateString('he-IL', { month: 'long', year: 'numeric' });

  const dow = document.createElement('div');
  dow.className = 'cal-dow';
  ['א','ב','ג','ד','ה','ו','ש'].forEach(d => { const el = document.createElement('div'); el.textContent = d; dow.appendChild(el); });
  grid.appendChild(dow);

  const cells = document.createElement('div');
  cells.className = 'cal-cells';
  const today = todayISO();
  const list = [];

  if (calView === 'week') {
    const s = new Date(calCursor); s.setDate(s.getDate() - s.getDay());
    for (let i = 0; i < 7; i++) { const d = new Date(s); d.setDate(s.getDate() + i); list.push({ d, cur: true }); }
  } else {
    const first = new Date(calCursor.getFullYear(), calCursor.getMonth(), 1);
    const s = new Date(first); s.setDate(first.getDate() - first.getDay());
    for (let i = 0; i < 35; i++) { const d = new Date(s); d.setDate(s.getDate() + i); list.push({ d, cur: d.getMonth() === calCursor.getMonth() }); }
  }

  list.forEach(({ d, cur }) => {
    const iso = d.toISOString().split('T')[0];
    const dot = state.tasks.some(t => t.due === iso);
    const el = document.createElement('div');
    el.className = `cell ${!cur ? 'dim' : ''} ${iso === today ? 'today' : ''} ${iso === selectedDate ? 'picked' : ''}`;
    el.innerHTML = `<span>${d.getDate()}</span>${dot ? '<i class="cell-dot"></i>' : ''}`;
    el.onclick = () => { selectedDate = iso; renderCalendar(); };
    cells.appendChild(el);
  });
  grid.appendChild(cells);

  document.getElementById('selected-date-label').textContent = `לו״ז · ${fmtDate(selectedDate)}`;
  const ag = document.getElementById('agenda-list');
  const day = state.tasks.filter(t => t.due === selectedDate);
  ag.innerHTML = day.length ? '' : `<div class="empty">יום פנוי</div>`;
  day.forEach(t => ag.appendChild(taskCard(t)));
}

function renderTeam() {
  const wrap = document.getElementById('team-chips');
  wrap.innerHTML = '';
  TEAM_MEMBERS.forEach(name => {
    const all = state.tasks.filter(t => t.team === name);
    const open = all.filter(t => !t.done).length;
    const tile = document.createElement('div');
    tile.className = `team-tile ${selectedTeam === name ? 'active' : ''}`;
    tile.innerHTML = `<strong>${name}</strong><small>${open} פתוחות</small>`;
    tile.onclick = () => { selectedTeam = name; renderTeam(); };
    wrap.appendChild(tile);
  });

  const list = state.tasks.filter(t => t.team === selectedTeam);
  const box = document.getElementById('team-tasks-container');
  box.innerHTML = list.length ? '' : `<div class="empty">אין משימות ל-${selectedTeam}</div>`;
  list.forEach(t => box.appendChild(taskCard(t)));
}

function runBrief(mode) {
  const box = document.getElementById('assistant-messages');
  const today = todayISO();
  if (mode === 'plan') {
    const open = state.tasks.filter(t => !t.team && !t.done).sort((a,b) => a.due.localeCompare(b.due));
    box.textContent = open.length ? `סדר פעולות מומלץ:\n` + open.slice(0, 6).map(t => `· ${t.title} (${fmtDate(t.due)})`).join('\n') : 'הכל סגור להיום.';
  } else if (mode === 'overdue') {
    const over = state.tasks.filter(t => !t.done && t.due && t.due < today);
    box.textContent = over.length ? `חריגות תג״ב (${over.length}):\n` + over.map(t => `· ${t.title} (${t.team || 'אישי'})`).join('\n') : 'אין חריגות תג״ב.';
  } else if (mode === 'team') {
    box.textContent = TEAM_MEMBERS.map(m => {
      const all = state.tasks.filter(t => t.team === m);
      const done = all.filter(t => t.done).length;
      return `· ${m}: ${done}/${all.length} בוצעו`;
    }).join('\n');
  } else {
    const r = state.tasks.filter(t => t.routine && !t.done);
    box.textContent = r.length ? `שוטפות פתוחות:\n` + r.map(t => `· ${t.title}`).join('\n') : 'השוטפות הושלמו.';
  }
}

function renderAll() { renderHome(); renderCalendar(); renderTeam(); }

const teamReport = () => TEAM_MEMBERS.map(name => {
  const tasks = state.tasks.filter(t => t.team === name);
  const open = tasks.filter(t => !t.done);
  return `${name} · ${open.length} פתוחות\n` + (open.map(t => `• ${t.title} (${fmtDate(t.due)})`).join('\n') || 'אין משימות פתוחות');
}).join('\n\n');
document.getElementById('copy-team-report').onclick = async () => {
  try { await navigator.clipboard.writeText(teamReport()); toast('הדו״ח הועתק'); }
  catch { toast('לא ניתן להעתיק בדפדפן זה'); }
};
document.getElementById('send-team-report').onclick = () => {
  window.open('https://wa.me/?text=' + encodeURIComponent(teamReport()), '_blank', 'noopener');
};
