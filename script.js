const PB_URL = 'http://127.0.0.1:8090';
const AUTH_STORAGE_KEY = 'automate_task_pb_auth';
const $ = id => document.getElementById(id);

/* ---------- 1. SELF-CONTAINED POCKETBASE CLIENT ---------- */
const pb = {
  token: '',
  record: null,
  get isValid() {
    return Boolean(this.token && this.record && this.record.id);
  },
  saveAuth(token, record) {
    this.token = token || '';
    this.record = record || null;
    try {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ token: this.token, record: this.record }));
    } catch {}
  },
  loadAuth() {
    try {
      const raw = JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY));
      if (raw && raw.token && raw.record) {
        this.token = raw.token;
        this.record = raw.record;
      }
    } catch {}
  },
  clear() {
    this.token = '';
    this.record = null;
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {}
  },
  async request(path, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    };
    if (this.token) {
      headers['Authorization'] = this.token;
    }
    const res = await fetch(`${PB_URL}${path}`, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      let msg = data.message || `Request failed (${res.status})`;
      if (data.data && typeof data.data === 'object') {
        const details = Object.entries(data.data)
          .map(([k, v]) => `${k}: ${v.message || v}`)
          .join(' · ');
        if (details) msg += ` (${details})`;
      }
      throw new Error(msg);
    }
    return data;
  },
  collection(name) {
    return {
      authWithPassword: async (identity, password) => {
        const authData = await pb.request(`/api/collections/${name}/auth-with-password`, {
          method: 'POST',
          body: { identity, password }
        });
        pb.saveAuth(authData.token, authData.record);
        return authData;
      },
      create: async body => pb.request(`/api/collections/${name}/records`, {
        method: 'POST',
        body
      }),
      update: async (id, body) => pb.request(`/api/collections/${name}/records/${id}`, {
        method: 'PATCH',
        body
      }),
      delete: async id => pb.request(`/api/collections/${name}/records/${id}`, {
        method: 'DELETE'
      }),
      getFullList: async (params = {}) => {
        const query = new URLSearchParams({ perPage: '200' });
        if (params.sort) query.set('sort', params.sort);
        const data = await pb.request(`/api/collections/${name}/records?${query.toString()}`);
        return Array.isArray(data.items) ? data.items : [];
      }
    };
  }
};

pb.loadAuth();

/* ---------- 2. HELPERS, SNOWFALL & CONFETTI ---------- */
function toDateStr(d = new Date()) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text ?? '';
  return div.innerHTML;
}

let toastTimer;
function showToast(message, isError = false) {
  const toast = $('toast');
  toast.textContent = message;
  toast.className = 'toast show' + (isError ? ' error' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2600);
}

function fireConfetti() {
  const canvas = $('confettiCanvas');
  const ctx = canvas.getContext('2d');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const colors = ['#6c4cf1', '#38bdf8', '#10b981', '#e11d48', '#f59e0b'];
  const pieces = Array.from({ length: 65 }, () => ({
    x: canvas.width * (0.25 + Math.random() * 0.5),
    y: canvas.height * 0.45,
    vx: (Math.random() - 0.5) * 11,
    vy: -Math.random() * 10 - 4,
    size: 6 + Math.random() * 5,
    color: colors[Math.floor(Math.random() * colors.length)],
    rot: Math.random() * 360
  }));

  let frame = 0;
  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    pieces.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.35;
      p.rot += 6;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate((p.rot * Math.PI) / 180);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
      ctx.restore();
    });
    if (++frame < 55) requestAnimationFrame(draw);
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
  requestAnimationFrame(draw);
}

let snowEnabled = true;
let snowFlakes = [];
let snowAnimId = null;

function syncSnowButtons() {
  if ($('toggleSnowBtn')) {
    $('toggleSnowBtn').textContent = snowEnabled ? '🌨️ Snow: ON' : '🌨️ Snow: OFF';
  }
  if ($('authSnowBtn')) {
    $('authSnowBtn').textContent = snowEnabled ? '❄️ Snow ON' : '❄️ Snow OFF';
  }
}

function initSnowfall() {
  const canvas = $('snowCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  snowFlakes = Array.from({ length: 50 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height,
    r: 1.8 + Math.random() * 3.2,
    vy: 0.6 + Math.random() * 1.1,
    drift: (Math.random() - 0.5) * 0.6,
    alpha: 0.4 + Math.random() * 0.45
  }));

  function step() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (snowEnabled) {
      for (const f of snowFlakes) {
        f.y += f.vy;
        f.x += f.drift + Math.sin(f.y * 0.015) * 0.25;
        if (f.y > canvas.height + 10) {
          f.y = -10;
          f.x = Math.random() * canvas.width;
        }
        if (f.x > canvas.width + 10) f.x = -10;
        if (f.x < -10) f.x = canvas.width + 10;

        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = document.documentElement.dataset.theme === 'dark'
          ? `rgba(224, 242, 254, ${f.alpha})`
          : `rgba(255, 255, 255, ${Math.min(0.95, f.alpha + 0.35)})`;
        ctx.fill();
      }
    }
    snowAnimId = requestAnimationFrame(step);
  }

  if (!snowAnimId) step();
}

/* ---------- 3. CHRISTMAS COUNTDOWN ---------- */
function getNextChristmas() {
  const now = new Date();
  const year = now.getFullYear();
  let target = new Date(year, 11, 25, 0, 0, 0);
  if (now > target) {
    target = new Date(year + 1, 11, 25, 0, 0, 0);
  }
  return target;
}

function updateChristmasCountdown() {
  const diff = Math.max(0, getNextChristmas().getTime() - Date.now());
  const days = String(Math.floor(diff / (1000 * 60 * 60 * 24))).padStart(2, '0');
  const hours = String(Math.floor((diff / (1000 * 60 * 60)) % 24)).padStart(2, '0');
  const mins = String(Math.floor((diff / (1000 * 60)) % 60)).padStart(2, '0');
  const secs = String(Math.floor((diff / 1000) % 60)).padStart(2, '0');

  if ($('authDays')) $('authDays').textContent = days;
  if ($('authHours')) $('authHours').textContent = hours;
  if ($('authMins')) $('authMins').textContent = mins;
  if ($('authSecs')) $('authSecs').textContent = secs;

  if ($('appDays')) $('appDays').textContent = days;
  if ($('appHours')) $('appHours').textContent = hours;
  if ($('appMins')) $('appMins').textContent = mins;
  if ($('appSecs')) $('appSecs').textContent = secs;
}

updateChristmasCountdown();
setInterval(updateChristmasCountdown, 1000);

$('authSparkleBtn')?.addEventListener('click', () => {
  fireConfetti();
  $('authForm').closest('.auth-card')?.classList.toggle('festive-pulse');
  showToast('🎄 Merry Christmas! Let’s automate your tasks.');
});

$('authSnowBtn')?.addEventListener('click', () => {
  snowEnabled = !snowEnabled;
  syncSnowButtons();
});

/* ---------- 4. PLAYFUL DYNAMIC GREETINGS ---------- */
function getGreetingData(name) {
  const hour = new Date().getHours();
  const pools = {
    lateNight: [
      { tag: '⛄ Midnight Frost', title: `Late-night cook, ${name} — frosty & focused.` },
      { tag: '🍜 Noodles & Snow', title: `Noodles & nodes mode, ${name} — let’s automate.` },
      { tag: '🎄 Quiet Glow', title: `Winter night ideas brewing, ${name}.` }
    ],
    morning: [
      { tag: '☕ Cocoa & Focus', title: `Good morning, ${name}! Warm drink, crisp plan.` },
      { tag: '⛄ Fresh Snow Sprint', title: `Crisp morning energy, ${name} — let’s roll.` },
      { tag: '✨ Holiday Kickoff', title: `Morning, ${name}! Make today count.` }
    ],
    afternoon: [
      { tag: '❄️ Midday Breeze', title: `Afternoon flow, ${name} — keep the momentum.` },
      { tag: '🎁 Steady Wins', title: `Locked in, ${name} — check off the big one.` },
      { tag: '🚀 Winter Pace', title: `You’re cruising, ${name} — one task at a time.` }
    ],
    evening: [
      { tag: '🕯️ Cozy Evening', title: `Evening wrap-up, ${name} — finish strong.` },
      { tag: '⛄ Frosty Finish', title: `Still cooking, ${name}? Let’s wrap up clean.` },
      { tag: '🎄 Festivities & Flow', title: `Good evening, ${name} — great pace today.` }
    ]
  };

  let bucket = pools.evening;
  if (hour < 5 || hour >= 23) bucket = pools.lateNight;
  else if (hour < 12) bucket = pools.morning;
  else if (hour < 18) bucket = pools.afternoon;

  return bucket[Math.floor(Math.random() * bucket.length)];
}

function updateGreeting() {
  const userName = getUserDisplayName();
  const g = getGreetingData(userName);
  $('greetingTag').textContent = g.tag;
  $('dashTitle').textContent = g.title;
}

$('shuffleGreeting')?.addEventListener('click', updateGreeting);

/* ---------- 5. SNOWMAN CHRISTMAS EVENT ---------- */
let snowballsTossed = 0;
const snowmanMoods = [
  'Frosty is cheering you on!',
  'Merry productivity! 🎄',
  'Top hat polished & ready!',
  'Brrr-illiant task streak!',
  'Snowball volley complete!'
];

$('tossSnowballBtn')?.addEventListener('click', () => {
  snowballsTossed++;
  $('snowballCounter').textContent = `☃️ ${snowballsTossed} Snowball${snowballsTossed === 1 ? '' : 's'} Tossed`;

  const art = document.querySelector('.snowman-art');
  if (art) {
    art.classList.remove('bounce');
    void art.offsetWidth;
    art.classList.add('bounce');
  }
  $('snowmanMood').textContent = snowmanMoods[snowballsTossed % snowmanMoods.length];
  fireConfetti();
  showToast('❄️ Snowball tossed! Merry Christmas!');
});

$('addHolidayTaskBtn')?.addEventListener('click', async () => {
  if (!pb.isValid) return;
  const holidayIdeas = [
    '🎄 Plan Christmas gift list & wrap-up tasks',
    '⛄ Review year-end goals & top priorities',
    '🎁 Clear pending work before holiday break'
  ];
  const title = holidayIdeas[tasks.length % holidayIdeas.length];
  try {
    const created = await pb.collection('tasks').create({
      title,
      category: 'Personal',
      priority: 'Medium',
      due: toDateStr(),
      completed: false,
      completedAt: '',
      owner: pb.record.id
    });
    tasks.unshift(created);
    refreshAll();
    fireConfetti();
    showToast('🎁 Festive task added to PocketBase!');
  } catch (err) {
    showToast('Could not add holiday task: ' + err.message, true);
  }
});

$('toggleSnowBtn')?.addEventListener('click', () => {
  snowEnabled = !snowEnabled;
  syncSnowButtons();
  showToast(snowEnabled ? 'Snowfall turned on' : 'Snowfall paused');
});

/* ---------- 6. APP STATE ---------- */
let tasks = [];
let viewDate = new Date();
let selectedDate = toDateStr();
let searchText = '';
let authMode = 'login';

function getUserDisplayName() {
  const rec = pb.record;
  if (!rec) return 'User';
  if (rec.name && rec.name.trim()) return rec.name.trim();
  if (rec.email) return rec.email.split('@')[0];
  return 'User';
}

function getPrefsKey() {
  return 'prefs_' + (pb.record?.id || 'guest');
}

function loadPrefs() {
  try {
    return JSON.parse(localStorage.getItem(getPrefsKey())) ?? { theme: 'light', notifications: true };
  } catch {
    return { theme: 'light', notifications: true };
  }
}

function savePrefs(prefs) {
  localStorage.setItem(getPrefsKey(), JSON.stringify(prefs));
}

/* ---------- 7. AUTHENTICATION FLOW ---------- */
document.querySelectorAll('.auth-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    authMode = tab.dataset.authMode;
    document.querySelectorAll('.auth-tab').forEach(t => t.classList.toggle('active', t === tab));
    const isSignup = authMode === 'signup';
    $('authNameWrap').hidden = !isSignup;
    $('authHeading').textContent = isSignup ? 'Create your account' : 'Welcome back';
    $('authSubtext').textContent = isSignup
      ? 'Join Automate Task and sync your holiday sprint in PocketBase.'
      : 'Sign in to sync your tasks, focus sessions, and analytics.';
    $('authSubmitBtn').querySelector('span').textContent = isSignup ? 'Create Account' : 'Sign In';
    $('authError').textContent = '';
    $('authForm').closest('.auth-card')?.classList.toggle('festive-pulse', isSignup);
  });
});

$('togglePass')?.addEventListener('click', () => {
  const inp = $('authPassword');
  inp.type = inp.type === 'password' ? 'text' : 'password';
});

$('authForm')?.addEventListener('submit', async e => {
  e.preventDefault();
  const email = $('authEmail').value.trim();
  const password = $('authPassword').value;
  const name = $('authName').value.trim();
  const errEl = $('authError');
  const btn = $('authSubmitBtn');
  errEl.textContent = '';

  if (!email || password.length < 8) {
    errEl.textContent = 'Enter a valid email and a password of at least 8 characters.';
    return;
  }

  btn.disabled = true;
  btn.querySelector('span').textContent = authMode === 'signup' ? 'Creating...' : 'Signing in...';

  try {
    if (authMode === 'signup') {
      await pb.collection('users').create({
        email,
        password,
        passwordConfirm: password,
        name: name || email.split('@')[0]
      });
    }
    await pb.collection('users').authWithPassword(email, password);
    $('authForm').reset();
    fireConfetti();
    await enterWorkspace();
  } catch (err) {
    errEl.textContent = err.message || 'Authentication failed. Check that PocketBase is running.';
  } finally {
    btn.disabled = false;
    btn.querySelector('span').textContent = authMode === 'signup' ? 'Create Account' : 'Sign In';
  }
});

$('logoutBtn')?.addEventListener('click', () => {
  pb.clear();
  tasks = [];
  $('chatMessages').innerHTML = '';
  $('appShell').classList.add('hidden');
  $('authScreen').classList.remove('hidden');
  document.documentElement.dataset.theme = 'light';
  showToast('Logged out');
});

/* ---------- 8. NAVIGATION & SHORTCUTS ---------- */
function showSection(name) {
  document.querySelectorAll('.page').forEach(p => p.classList.toggle('active', p.id === name));
  document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.section === name));
  $('sidebar').classList.remove('open');
  $('sidebarBackdrop').classList.remove('show');
  window.scrollTo(0, 0);
}

document.querySelectorAll('.nav-item').forEach(btn => btn.addEventListener('click', () => showSection(btn.dataset.section)));
document.querySelectorAll('[data-jump]').forEach(btn => btn.addEventListener('click', () => showSection(btn.dataset.jump)));

$('menuToggle')?.addEventListener('click', () => {
  $('sidebar').classList.toggle('open');
  $('sidebarBackdrop').classList.toggle('show');
});
$('sidebarBackdrop')?.addEventListener('click', () => {
  $('sidebar').classList.remove('open');
  $('sidebarBackdrop').classList.remove('show');
});

document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    $('globalSearch')?.focus();
  }
});

/* ---------- 9. POCKETBASE TASKS CRUD ---------- */
const priorityOrder = { High: 0, Medium: 1, Low: 2 };
function isOverdue(task) { return !task.completed && task.due && task.due < toDateStr(); }

async function fetchTasksFromPB() {
  if (!pb.isValid) return;
  try {
    tasks = await pb.collection('tasks').getFullList({
      sort: '-created'
    });
  } catch (err) {
    showToast('Could not load tasks: ' + err.message, true);
    tasks = [];
  }
  refreshAll();
}

function taskCardHtml(task) {
  const overdue = isOverdue(task);
  return `
    <article class="task ${escapeHtml(task.priority)} ${task.completed ? 'done' : ''}" data-id="${task.id}">
      <input type="checkbox" data-action="toggle" ${task.completed ? 'checked' : ''} aria-label="Mark ${escapeHtml(task.title)} as completed">
      <div class="task-body">
        <div class="task-title">${escapeHtml(task.title)}</div>
        <div class="task-meta">
          <span class="tag">${escapeHtml(task.category || 'Work')}</span>
          <span class="tag">${escapeHtml(task.priority || 'Medium')} priority</span>
          <span class="tag ${overdue ? 'overdue' : ''}">${task.due ? (overdue ? 'Overdue: ' : 'Due ') + escapeHtml(task.due) : 'No due date'}</span>
        </div>
      </div>
      <div class="task-actions">
        <button type="button" data-action="edit" aria-label="Edit task">✏️</button>
        <button type="button" data-action="delete" aria-label="Delete task">🗑️</button>
      </div>
    </article>`;
}

function renderTasks() {
  const filter = $('taskFilter').value;
  const sort = $('taskSort').value;

  let list = tasks.filter(t => filter === 'all' || (filter === 'completed') === Boolean(t.completed));
  list = list.filter(t => (t.title + ' ' + (t.category || '')).toLowerCase().includes(searchText.toLowerCase()));
  list.sort((a, b) => {
    if (sort === 'priority') return (priorityOrder[a.priority] ?? 1) - (priorityOrder[b.priority] ?? 1);
    return (a.due || '9999-12-31').localeCompare(b.due || '9999-12-31');
  });

  $('taskList').innerHTML = list.length
    ? list.map(taskCardHtml).join('')
    : `<p class="empty">${tasks.length ? 'No tasks match your search or filter.' : 'No tasks yet. Add your first task above.'}</p>`;
}

async function toggleTaskStatus(taskId, completed) {
  const task = tasks.find(t => t.id === taskId);
  if (!task) return;
  const completedAt = completed ? toDateStr() : '';
  try {
    const updated = await pb.collection('tasks').update(taskId, { completed, completedAt });
    Object.assign(task, updated);
    if (completed) fireConfetti();
    refreshAll();
  } catch (err) {
    showToast('Update failed: ' + err.message, true);
    refreshAll();
  }
}

$('taskList')?.addEventListener('click', async event => {
  const card = event.target.closest('.task');
  const action = event.target.dataset.action;
  if (!card || !action) return;
  const task = tasks.find(t => t.id === card.dataset.id);
  if (!task) return;

  if (action === 'toggle') {
    await toggleTaskStatus(task.id, event.target.checked);
  } else if (action === 'delete') {
    if (confirm('Delete this task?')) {
      try {
        await pb.collection('tasks').delete(task.id);
        tasks = tasks.filter(t => t.id !== task.id);
        refreshAll();
        showToast('Task deleted');
      } catch (err) {
        showToast('Delete failed: ' + err.message, true);
      }
    }
  } else if (action === 'edit') {
    startEdit(task);
  }
});

function startEdit(task) {
  $('taskId').value = task.id;
  $('taskTitle').value = task.title;
  $('taskCategory').value = task.category || 'Work';
  $('taskPriority').value = task.priority || 'Medium';
  $('taskDue').value = task.due || '';
  $('formTitle').textContent = 'Edit task';
  $('taskSubmit').textContent = 'Save changes';
  $('taskCancel').hidden = false;
  showSection('tasks');
  $('taskTitle').focus();
}

function resetTaskForm() {
  $('taskForm').reset();
  $('taskId').value = '';
  $('taskError').textContent = '';
  $('formTitle').textContent = 'Add a task';
  $('taskSubmit').textContent = 'Add task';
  $('taskCancel').hidden = true;
}
$('taskCancel')?.addEventListener('click', resetTaskForm);

$('taskForm')?.addEventListener('submit', async event => {
  event.preventDefault();
  const title = $('taskTitle').value.trim();
  if (title.length < 3) {
    $('taskError').textContent = 'Please enter a task title with at least 3 characters.';
    return;
  }

  const payload = {
    title,
    category: $('taskCategory').value,
    priority: $('taskPriority').value,
    due: $('taskDue').value,
    owner: pb.record.id
  };

  const editingId = $('taskId').value;
  try {
    if (editingId) {
      const updated = await pb.collection('tasks').update(editingId, payload);
      Object.assign(tasks.find(t => t.id === editingId), updated);
      showToast('Task updated');
    } else {
      const created = await pb.collection('tasks').create({
        ...payload,
        completed: false,
        completedAt: ''
      });
      tasks.unshift(created);
      showToast('Task saved to PocketBase');
    }
    resetTaskForm();
    refreshAll();
  } catch (err) {
    $('taskError').textContent = 'Save error: ' + err.message;
  }
});

$('quickAddForm')?.addEventListener('submit', async e => {
  e.preventDefault();
  const title = $('quickTaskInput').value.trim();
  if (title.length < 2) return;
  try {
    const created = await pb.collection('tasks').create({
      title,
      category: 'Work',
      priority: $('quickPriority').value,
      due: toDateStr(),
      completed: false,
      completedAt: '',
      owner: pb.record.id
    });
    tasks.unshift(created);
    $('quickTaskInput').value = '';
    refreshAll();
    showToast('Quick task added!');
  } catch (err) {
    showToast('Could not add task: ' + err.message, true);
  }
});

['taskFilter', 'taskSort'].forEach(id => $(id)?.addEventListener('change', renderTasks));

function setSearch(value) {
  searchText = value;
  $('globalSearch').value = value;
  $('taskSearch').value = value;
  renderTasks();
}
$('globalSearch')?.addEventListener('input', e => { setSearch(e.target.value); if (e.target.value) showSection('tasks'); });
$('taskSearch')?.addEventListener('input', e => setSearch(e.target.value));

/* ---------- 10. DASHBOARD & FOCUS TIMER ---------- */
function renderDashboard() {
  const total = tasks.length;
  const done = tasks.filter(t => t.completed).length;
  const overdueCount = tasks.filter(isOverdue).length;
  const score = total ? Math.max(0, Math.round((done / total) * 100) - overdueCount * 5) : 0;

  $('statTotal').textContent = total;
  $('statDone').textContent = done;
  $('statPending').textContent = total - done;
  $('statScore').textContent = score + '%';
  $('dashSubtitle').textContent = total - done
    ? `You have ${total - done} pending task${total - done === 1 ? '' : 's'} waiting.`
    : 'Zero pending tasks — enjoy the clean slate!';

  const upcoming = tasks.filter(t => !t.completed)
    .sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999')).slice(0, 4);
  $('upcomingList').innerHTML = upcoming.length
    ? upcoming.map(taskCardHtml).join('')
    : '<p class="empty">Nothing pending. Use the quick-add bar above to start!</p>';
}

$('upcomingList')?.addEventListener('click', async event => {
  if (event.target.dataset.action === 'toggle') {
    await toggleTaskStatus(event.target.closest('.task').dataset.id, event.target.checked);
  }
});

let focusSeconds = 25 * 60;
let focusIsBreak = false;
let focusInterval = null;

function renderFocusClock() {
  const mins = String(Math.floor(focusSeconds / 60)).padStart(2, '0');
  const secs = String(focusSeconds % 60).padStart(2, '0');
  $('focusClock').textContent = `${mins}:${secs}`;
}

$('focusStartBtn')?.addEventListener('click', () => {
  if (focusInterval) {
    clearInterval(focusInterval);
    focusInterval = null;
    $('focusStartBtn').textContent = 'Resume';
    return;
  }
  $('focusStartBtn').textContent = 'Pause';
  focusInterval = setInterval(() => {
    focusSeconds--;
    renderFocusClock();
    if (focusSeconds <= 0) {
      clearInterval(focusInterval);
      focusInterval = null;
      $('focusStartBtn').textContent = 'Start';
      fireConfetti();
      showToast(focusIsBreak ? 'Break over — back to work!' : 'Focus session complete!');
    }
  }, 1000);
});

$('focusResetBtn')?.addEventListener('click', () => {
  clearInterval(focusInterval);
  focusInterval = null;
  focusSeconds = (focusIsBreak ? 5 : 25) * 60;
  $('focusStartBtn').textContent = 'Start';
  renderFocusClock();
});

$('focusModeSwitch')?.addEventListener('click', () => {
  clearInterval(focusInterval);
  focusInterval = null;
  focusIsBreak = !focusIsBreak;
  focusSeconds = (focusIsBreak ? 5 : 25) * 60;
  $('focusModeLabel').textContent = focusIsBreak ? '☕ Short Break (5m)' : '⏱️ Deep Focus (25m)';
  $('focusModeSwitch').textContent = focusIsBreak ? 'Focus 25m' : 'Break 5m';
  $('focusStartBtn').textContent = 'Start';
  renderFocusClock();
});

/* ---------- 11. CALENDAR ---------- */
function renderCalendar() {
  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  $('calMonth').textContent = viewDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  let html = '<span class="cal-cell cal-blank"></span>'.repeat(firstWeekday);

  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = toDateStr(new Date(year, month, day));
    const count = tasks.filter(t => t.due === dateStr).length;
    const classes = ['cal-cell', dateStr === toDateStr() ? 'today' : '', dateStr === selectedDate ? 'selected' : ''].join(' ');
    html += `<button type="button" class="${classes}" data-date="${dateStr}">${day}${count ? `<small>${count} task${count > 1 ? 's' : ''}</small>` : ''}</button>`;
  }
  $('calGrid').innerHTML = html;

  const dayTasks = tasks.filter(t => t.due === selectedDate);
  $('selectedDateTitle').textContent = 'Tasks on ' + selectedDate;
  $('selectedDateTasks').innerHTML = dayTasks.length ? dayTasks.map(taskCardHtml).join('') : '<p class="empty">No tasks scheduled on this date.</p>';
}

$('calGrid')?.addEventListener('click', event => {
  const cell = event.target.closest('[data-date]');
  if (cell) { selectedDate = cell.dataset.date; renderCalendar(); }
});
$('selectedDateTasks')?.addEventListener('click', async event => {
  if (event.target.dataset.action === 'toggle') {
    await toggleTaskStatus(event.target.closest('.task').dataset.id, event.target.checked);
  }
});
$('prevMonth')?.addEventListener('click', () => { viewDate = new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1); renderCalendar(); });
$('nextMonth')?.addEventListener('click', () => { viewDate = new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1); renderCalendar(); });

/* ---------- 12. AI ASSISTANT ---------- */
async function getAIResponse(message) {
  const text = message.toLowerCase();
  const name = getUserDisplayName();
  const pending = tasks.filter(t => !t.completed);
  const byPriority = [...pending].sort((a, b) => (priorityOrder[a.priority] ?? 1) - (priorityOrder[b.priority] ?? 1));

  if (text.includes('plan')) {
    if (!pending.length) return `Your board is completely clear, ${name}! Add a task and I’ll build a game plan.`;
    return `Here is your battle plan, ${name}:\n` +
      byPriority.slice(0, 4).map((t, i) => `${i + 1}. ${t.title} [${t.priority}]`).join('\n') +
      '\n\nStart the 25-minute Focus Timer on Dashboard for #1!';
  }
  if (text.includes('prioritize') || text.includes('priority')) {
    if (!pending.length) return 'No pending tasks to prioritize right now.';
    return `Tackle "${byPriority[0].title}" first (${byPriority[0].priority} priority). Clearing overdue or High-priority items early frees up mental bandwidth.`;
  }
  if (text.includes('tip') || text.includes('productiv')) {
    return 'Quick wins:\n• Pick 3 non-negotiable tasks per day.\n• Use the 25-minute Pomodoro timer on your Dashboard.\n• Batch small 2-minute tasks together.';
  }
  if (text.includes('time')) {
    return 'Try time-blocking: assign a due date to each task so it shows up on your Calendar, and protect 25-minute blocks with notifications muted.';
  }
  if (text.includes('hello') || text.includes('hi')) {
    return `Hey ${name}! Merry Christmas productivity vibes — you have ${pending.length} pending task${pending.length === 1 ? '' : 's'}. Want me to plan your day?`;
  }
  return `I can help you plan your day, prioritize your ${pending.length} pending tasks, or share focus tips—just pick a prompt below!`;
}

function addMessage(text, sender) {
  const div = document.createElement('div');
  div.className = 'msg ' + sender;
  div.textContent = text;
  $('chatMessages').appendChild(div);
  $('chatMessages').scrollTop = $('chatMessages').scrollHeight;
  return div;
}

async function sendMessage(message) {
  addMessage(message, 'user');
  const typing = addMessage('', 'ai');
  typing.innerHTML = '<span class="typing"><span></span><span></span><span></span></span>';
  await new Promise(resolve => setTimeout(resolve, 650));
  const reply = await getAIResponse(message);
  typing.remove();
  addMessage(reply, 'ai');
}

$('chatForm')?.addEventListener('submit', event => {
  event.preventDefault();
  const message = $('chatInput').value.trim();
  if (!message) return;
  $('chatInput').value = '';
  sendMessage(message);
});
$('suggestedPrompts')?.addEventListener('click', event => {
  if (event.target.classList.contains('chip')) sendMessage(event.target.textContent);
});

/* ---------- 13. ANALYTICS ---------- */
function progressRow(label, done, total) {
  const percent = total ? Math.round((done / total) * 100) : 0;
  return `<div class="progress-row"><div><span>${label}</span><span>${done}/${total} (${percent}%)</span></div>
    <div class="progress"><div class="progress-fill" style="width:${percent}%"></div></div></div>`;
}

function renderAnalytics() {
  const total = tasks.length;
  const done = tasks.filter(t => t.completed).length;
  $('anDone').textContent = done;
  $('anPercent').textContent = (total ? Math.round((done / total) * 100) : 0) + '%';
  $('anToday').textContent = tasks.filter(t => t.completedAt === toDateStr()).length;

  const days = [];
  for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); days.push(d); }
  const counts = days.map(d => tasks.filter(t => t.completedAt === toDateStr(d)).length);
  const max = Math.max(...counts, 1);
  $('weekChart').innerHTML = days.map((d, i) => `
    <div class="week-col"><span>${counts[i]}</span>
      <div class="week-bar" style="height:${(counts[i] / max) * 80}%"></div>
      <span>${d.toLocaleDateString('en-US', { weekday: 'short' })}</span></div>`).join('');

  $('priorityBars').innerHTML = ['High', 'Medium', 'Low'].map(p => {
    const group = tasks.filter(t => t.priority === p);
    return progressRow(p + ' priority', group.filter(t => t.completed).length, group.length);
  }).join('');
}

/* ---------- 14. SETTINGS & PROFILE ---------- */
function applyUserAndSettings() {
  const rec = pb.record;
  const name = getUserDisplayName();
  const email = rec?.email || '';
  const initial = name.charAt(0).toUpperCase();
  const prefs = loadPrefs();

  document.documentElement.dataset.theme = prefs.theme;
  $('sideName').textContent = name;
  $('topName').textContent = name;
  $('sideEmail').textContent = email;
  $('sideAvatar').textContent = initial;
  $('topAvatar').textContent = initial;

  $('setName').value = name;
  $('setEmail').value = email;
  $('setDark').checked = prefs.theme === 'dark';
  $('setNotif').checked = prefs.notifications;
}

$('setDark')?.addEventListener('change', e => {
  const prefs = loadPrefs();
  prefs.theme = e.target.checked ? 'dark' : 'light';
  savePrefs(prefs);
  document.documentElement.dataset.theme = prefs.theme;
});

$('settingsForm')?.addEventListener('submit', async event => {
  event.preventDefault();
  const newName = $('setName').value.trim();
  if (!newName) {
    $('settingsError').textContent = 'Please enter your display name.';
    return;
  }
  $('settingsError').textContent = '';

  const prefs = loadPrefs();
  prefs.notifications = $('setNotif').checked;
  savePrefs(prefs);

  try {
    const updatedUser = await pb.collection('users').update(pb.record.id, { name: newName });
    pb.saveAuth(pb.token, { ...pb.record, ...updatedUser, name: newName });
    applyUserAndSettings();
    updateGreeting();
    renderNotifications();
    showToast('Profile & settings saved!');
  } catch (err) {
    $('settingsError').textContent = 'Could not update name in PocketBase: ' + err.message;
  }
});

/* ---------- 15. NOTIFICATIONS ---------- */
function renderNotifications() {
  const today = toDateStr();
  const prefs = loadPrefs();
  const alerts = prefs.notifications
    ? tasks.filter(t => !t.completed && t.due && t.due <= today)
        .map(t => `${t.due < today ? '⚠️ Overdue' : '📌 Due today'}: ${escapeHtml(t.title)}`)
    : [];
  $('notifCount').textContent = alerts.length;
  $('notifCount').hidden = alerts.length === 0;
  $('notifPanel').innerHTML = alerts.length
    ? alerts.map(a => `<p>${a}</p>`).join('')
    : `<p>${prefs.notifications ? 'All clear! No overdue tasks.' : 'Notifications are turned off in Settings.'}</p>`;
}

$('notifBtn')?.addEventListener('click', () => $('notifPanel').classList.toggle('hidden'));
document.addEventListener('click', event => {
  if (!event.target.closest('.notif-wrap')) $('notifPanel').classList.add('hidden');
});

/* ---------- 16. START-UP ---------- */
function refreshAll() {
  renderTasks();
  renderDashboard();
  renderCalendar();
  renderAnalytics();
  renderNotifications();
}

async function enterWorkspace() {
  $('authScreen').classList.add('hidden');
  $('appShell').classList.remove('hidden');
  $('currentDate').textContent = new Date().toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'
  });

  applyUserAndSettings();
  updateGreeting();
  renderFocusClock();
  syncSnowButtons();

  if (!$('chatMessages').children.length) {
    addMessage(`Hey ${getUserDisplayName()}! Welcome to Automate Task & Merry Christmas vibes ⛄. Tap a prompt below or ask me how to tackle your tasks.`, 'ai');
  }

  await fetchTasksFromPB();
}

initSnowfall();
syncSnowButtons();

if (pb.isValid) {
  enterWorkspace();
} else {
  $('authScreen').classList.remove('hidden');
  $('appShell').classList.add('hidden');
}