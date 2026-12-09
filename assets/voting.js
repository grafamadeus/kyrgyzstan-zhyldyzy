// ════════════════════════════════════════════════════════════════════
// Кыргызстан жылдызы — зрительское голосование (self-hosted API)
// Жюри нет: только голоса зрителей, один голос на Google-аккаунт.
// ════════════════════════════════════════════════════════════════════

// ── Настройки (заполнить перед запуском) ──
const API_BASE         = "https://api.2-29-104-96.sslip.io";
const GOOGLE_CLIENT_ID = "700285529551-246s21rd8n1oodgovfq8ijdqe3fmpm62.apps.googleusercontent.com";
const POLL_MS          = 4000;

// Запасное окно голосования — используется, только пока API не ответил.
// Настоящее окно приходит с сервера (/api/results → opensAt / closesAt / frozen).
// Голосование останавливают вручную (POST /api/admin/freeze), поэтому закрытие на
// сервере стоит с запасом, а таймер на сайте считает до COUNTDOWN_TO.
const VOTE_OPEN    = new Date("2026-12-07T00:00:00+06:00");
const VOTE_CLOSE   = new Date("2026-12-31T23:59:00+06:00");
const COUNTDOWN_TO = new Date("2026-12-09T22:00:00+06:00");  // до чего тикает таймер, пока голосование открыто

// ?demo в адресе — показать случайные голоса без сервера (для презентации макета).
const DEMO = new URLSearchParams(location.search).has('demo');

// Итог после выключения сервера (assets/final-results.js): цифры зашиты, запросов к API нет.
const FINAL = window.FINAL_RESULTS || null;

const STORAGE_KEY = 'kz_star_vote';

// Финалисты в порядке макета. slug должен совпадать с server/data/participants.json.
// Порядок выступлений по жеребьёвке (07.12.2026); на сервере то же самое задаётся `zhyldyzy number`.
const RUNNING_ORDER = { bekbol: 2, azamat: 8, ilimbek: 7, aizat: 5, nurmukhammad: 3, nurdoolot: 4, elnur: 6, erzhan: 1 };

const PARTICIPANTS = [
  { slug: "bekbol",       surname: "Бакыт уулу",  name: "Бекбол",      region: "batken" },
  { slug: "azamat",       surname: "Абдыкаимов",  name: "Азамат",      region: "osh" },
  { slug: "ilimbek",      surname: "Бакиров",     name: "Илимбек",     region: "jalalabad" },
  { slug: "aizat",        surname: "Кыялбекова",  name: "Айзат",       region: "talas" },
  { slug: "nurmukhammad", surname: "Мустапаев",   name: "Нурмухаммад", region: "naryn" },
  { slug: "nurdoolot",    surname: "Деркембаев",  name: "Нурдөөлөт",   region: "issykkul" },
  { slug: "elnur",        surname: "Токтоноев",   name: "Элнур",       region: "chui" },
  { slug: "erzhan",       surname: "Нурбек уулу", name: "Эржан",       region: "bishkek" },
].map((p) => ({
  ...p,
  photo: `./assets/media/members/${p.slug}.webp`,
  number: RUNNING_ORDER[p.slug],   // номер выступления (жеребьёвка); сервер может переопределить (perform_no)
}));

const REGIONS = {
  ky: {
    batken: "Баткен облусу", osh: "Ош облусу", jalalabad: "Жалал-Абад облусу",
    talas: "Талас облусу", naryn: "Нарын облусу", issykkul: "Ысык-Көл облусу",
    chui: "Чүй облусу", bishkek: "Бишкек шаары",
  },
  ru: {
    batken: "Баткенская область", osh: "Ошская область", jalalabad: "Джалал-Абадская область",
    talas: "Таласская область", naryn: "Нарынская область", issykkul: "Иссык-Кульская область",
    chui: "Чуйская область", bishkek: "город Бишкек",
  },
};

const bySlug  = (slug) => PARTICIPANTS.find(p => p.slug === slug) || null;
const fullName = (p) => p ? `${p.surname} ${p.name}` : "—";
const nameOf  = (slug) => fullName(bySlug(slug)) || slug;

// ════════════════════════════════════
// 🌐 Переводы
// ════════════════════════════════════
const i18n = {
  ky: {
    nav_finalists:   "Финалисттер",
    nav_results:     "Жыйынтыктар",
    nav_how:         "Кантип добуш берүү",
    ministry:        "Кыргыз Республикасынын<br>Маданият, маалымат жана<br>жаштар саясаты министрлиги",
    subtitle:        "Көрүүчүлөрдүн добушу",
    cta_btn:         "Добуш берүү",
    cd_day:          "күн",
    cd_hour:         "саат",
    cd_min:          "мүнөт",
    cd_sec:          "секунд",
    status_before:   "Добуш берүү башталганга чейин",
    status_open:     "Добуш берүү ачык · аяктаганга чейин",
    status_closed:   "Добуш берүү аяктады",
    finalists_title: "Биздин финалисттер",
    finalists_sub:   "Сүйүктүү катышуучуңузду тандап, ага добуш бериңиз",
    results_title:   "Добуштар",
    votes_total:     "Жалпы добуштар:",
    votes_label:     "добуш",
    vote_btn:        "Добуш берүү",
    voted_btn:       "Сиздин добушуңуз",
    how_title:       "Кантип добуш берүү керек",
    how1_t:          "Финалистти тандаңыз",
    how1_d:          "Катышуучунун карточкасындагы «Добуш берүү» баскычын басыңыз.",
    how2_t:          "Google аркылуу кириңиз",
    how2_d:          "Бул бир адам бир гана жолу добуш бериши үчүн керек. Биз сиздин маалыматыңызды сактабайбыз.",
    how3_t:          "Жыйынтыкты көрүңүз",
    how3_d:          "Добуштар реалдуу убакытта эсептелет. Бир аккаунт — бир добуш.",
    modal_title:     "Добуш берүү",
    modal_for:       "Сиз тандадыңыз:",
    modal_hint:      "Добуш берүү үчүн Google аркылуу кириңиз.<br>Бир аккаунт — бир добуш.",
    success_title:   "Добушуңуз кабыл алынды!",
    success_for:     "Сиз добуш бердиңиз:",
    success_note:    "Жыйынтыктар реалдуу убакытта жаңыланат",
    already_title:   "Сиз буга чейин добуш бергенсиз",
    already_for:     "Сиздин добушуңуз эсептелген:",
    already_note:    "Кайра добуш берүүгө болбойт",
    close_btn:       "Жабуу",
    alert_not_yet:   "Добуш берүү азырынча башталган жок.",
    alert_closed:    "Добуш берүү аяктады. Катышканыңыз үчүн рахмат!",
    error_auth:      "Кирүүдө ката кетти. Кайра аракет кылыңыз.",
    error_general:   "Ката кетти. Кайра аракет кылыңыз.",
    privacy:         "Купуялык саясаты",
  },
  ru: {
    nav_finalists:   "Финалисты",
    nav_results:     "Результаты",
    nav_how:         "Как голосовать",
    ministry:        "Министерство культуры,<br>информации и молодёжной политики<br>Кыргызской Республики",
    subtitle:        "Зрительское голосование",
    cta_btn:         "Голосовать",
    cd_day:          "дней",
    cd_hour:         "часов",
    cd_min:          "минут",
    cd_sec:          "секунд",
    status_before:   "До начала голосования",
    status_open:     "Голосование открыто · до завершения",
    status_closed:   "Голосование завершено",
    finalists_title: "Наши финалисты",
    finalists_sub:   "Выберите любимого участника и отдайте ему свой голос",
    results_title:   "Голоса",
    votes_total:     "Всего голосов:",
    votes_label:     "голосов",
    vote_btn:        "Голосовать",
    voted_btn:       "Ваш голос",
    how_title:       "Как проголосовать",
    how1_t:          "Выберите финалиста",
    how1_d:          "Нажмите «Голосовать» на карточке участника.",
    how2_t:          "Войдите через Google",
    how2_d:          "Это нужно, чтобы каждый голосовал один раз. Мы не храним ваши данные.",
    how3_t:          "Следите за результатами",
    how3_d:          "Голоса считаются в реальном времени. Один аккаунт — один голос.",
    modal_title:     "Голосование",
    modal_for:       "Ваш выбор:",
    modal_hint:      "Чтобы проголосовать, войдите через Google.<br>Один аккаунт — один голос.",
    success_title:   "Голос принят!",
    success_for:     "Вы проголосовали за:",
    success_note:    "Результаты обновляются в реальном времени",
    already_title:   "Вы уже голосовали",
    already_for:     "Ваш голос учтён за:",
    already_note:    "Повторное голосование невозможно",
    close_btn:       "Закрыть",
    alert_not_yet:   "Голосование ещё не началось.",
    alert_closed:    "Голосование завершено. Спасибо за участие!",
    error_auth:      "Ошибка входа. Попробуйте снова.",
    error_general:   "Ошибка. Попробуйте снова.",
    privacy:         "Политика конфиденциальности",
  },
};

let currentLang = 'ky';
try { const s = localStorage.getItem('kz_lang'); if (i18n[s]) currentLang = s; } catch { /* ignore */ }
let currentSlug = null;

// Живое состояние из GET /api/results
const live = { ready: false, open: null, opensAt: null, closesAt: null, total: 0, counts: {} };

let myVote = null;
try { myVote = localStorage.getItem(STORAGE_KEY) || null; } catch { /* private mode */ }

const fmt = (n) => Number(n || 0).toLocaleString('ru-RU');

// ── Язык ──
window.setLang = (lang) => {
  if (!i18n[lang]) return;
  currentLang = lang;
  try { localStorage.setItem('kz_lang', lang); } catch { /* ignore */ }
  document.documentElement.lang = lang === 'ru' ? 'ru' : 'ky';
  const t = i18n[lang];
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const v = t[el.getAttribute('data-i18n')];
    if (v !== undefined) el.textContent = v;
  });
  document.querySelectorAll('[data-i18n-html]').forEach(el => {
    const v = t[el.getAttribute('data-i18n-html')];
    if (v !== undefined) el.innerHTML = v;
  });
  document.querySelectorAll('.header__lang-btn').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-lang') === lang);
  });
  renderFinalists();
  renderResults();
  tickCountdown();
};

// ════════════════════════════════════
// API
// ════════════════════════════════════
function applyFinal() {
  live.ready = true;
  live.open = false;
  live.counts = { ...FINAL };
  live.total = Object.values(FINAL).reduce((a, b) => a + (b || 0), 0);
}

async function fetchResults() {
  if (DEMO || FINAL) return;
  if (document.hidden && live.ready) return;
  try {
    const res = await fetch(`${API_BASE}/api/results`, { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    live.open     = !!data.open;
    live.opensAt  = data.opensAt || null;
    live.closesAt = data.closesAt || null;
    live.total    = data.total || 0;
    live.counts   = {};
    for (const p of data.participants || []) {
      live.counts[p.slug] = p.votes || 0;
      const local = bySlug(p.slug);
      if (local) {
        local.id = p.id;
        if (p.number != null) local.number = p.number;
      }
    }
    live.ready = true;

    // На сервере 0 голосов (например, после сброса админом) — убираем локальную отметку.
    if (live.total === 0 && myVote) {
      myVote = null;
      try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    }
    updateCounts();
  } catch { /* оставляем последний снимок */ }
}

function startDemo() {
  live.ready = true;
  live.open = true;
  live.opensAt = new Date(Date.now() - 86400000).toISOString();
  live.closesAt = new Date(Date.now() + 3 * 86400000 + 5 * 3600000).toISOString();
  PARTICIPANTS.forEach(p => { live.counts[p.slug] = 200 + Math.floor(Math.random() * 3000); });
  const recount = () => { live.total = Object.values(live.counts).reduce((a, b) => a + b, 0); };
  recount();
  setInterval(() => {
    const p = PARTICIPANTS[Math.floor(Math.random() * PARTICIPANTS.length)];
    live.counts[p.slug] += 1 + Math.floor(Math.random() * 6);
    recount();
    updateCounts();
  }, 1500);
}

function opensAtMs()  { return live.ready && live.opensAt  ? Date.parse(live.opensAt)  : VOTE_OPEN.getTime(); }
function closesAtMs() { return live.ready && live.closesAt ? Date.parse(live.closesAt) : VOTE_CLOSE.getTime(); }

function votingOpen() {
  if (live.ready) return live.open === true;
  const now = Date.now();
  return now >= opensAtMs() && now <= closesAtMs();
}
function beforeOpen() { return Date.now() < opensAtMs(); }

// ════════════════════════════════════
// Обратный отсчёт + статус
// ════════════════════════════════════
const pad = (n) => String(n).padStart(2, '0');
function tickCountdown() {
  const t = i18n[currentLang];
  const now = Date.now();
  let target = null, state;
  if (now < opensAtMs()) { state = 'before'; target = opensAtMs(); }
  else if (votingOpen() || (!live.ready && now <= closesAtMs())) { state = 'open'; target = COUNTDOWN_TO.getTime(); }
  else state = 'closed';

  const statusEl = document.getElementById('voteStatus');
  const textEl = document.getElementById('voteStatusText');
  if (statusEl) statusEl.dataset.state = state;
  if (textEl) textEl.textContent = t['status_' + state];

  const cd = document.getElementById('countdown');
  if (cd) cd.hidden = state === 'closed';
  const diff = Math.max(0, (target || now) - now);
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = pad(v); };
  set('cd-days',  Math.floor(diff / 86400000));
  set('cd-hours', Math.floor((diff % 86400000) / 3600000));
  set('cd-mins',  Math.floor((diff % 3600000) / 60000));
  set('cd-secs',  Math.floor((diff % 60000) / 1000));
}

// ════════════════════════════════════
// Карточки финалистов (порядок макета, не меняется)
// ════════════════════════════════════
function renderFinalists() {
  const grid = document.getElementById('finalistsGrid');
  if (!grid) return;
  const t = i18n[currentLang];
  grid.innerHTML = '';
  PARTICIPANTS.forEach((p, i) => {
    const voted = myVote === p.slug;
    const card = document.createElement('article');
    card.className = 'card reveal' + (voted ? ' card--voted' : '');
    card.style.setProperty('--d', `${(i % 3) * 0.08}s`);
    card.dataset.slug = p.slug;
    card.innerHTML = `
      <div class="card__frame">
        <img class="card__photo" src="${p.photo}" alt="${fullName(p)}" loading="lazy" width="700" height="930">
        ${p.number != null ? `<span class="card__num">№${p.number}</span>` : ''}
        <div class="card__name"><span>${p.surname}</span><strong>${p.name}</strong></div>
        <div class="card__region">${REGIONS[currentLang][p.region]}</div>
      </div>
      <div class="card__meta">
        <div class="card__votes"><b data-count="${p.slug}">${live.ready ? fmt(live.counts[p.slug]) : '…'}</b> ${t.votes_label}</div>
        <button class="btn ${voted ? 'btn--ghost' : 'btn--gold'} card__btn" data-slug="${p.slug}">${voted ? '✓ ' + t.voted_btn : t.vote_btn}</button>
      </div>
    `;
    grid.appendChild(card);
  });
  grid.querySelectorAll('.card__btn').forEach(b => {
    b.addEventListener('click', () => window.openVoteModal(b.dataset.slug));
  });
  if (window.observeReveals) window.observeReveals();
}

// ════════════════════════════════════
// Таблица результатов (сортировка по голосам)
// ════════════════════════════════════
function renderResults() {
  const list = document.getElementById('resultsList');
  if (!list) return;
  const rows = PARTICIPANTS.map(p => ({ p, votes: live.counts[p.slug] || 0 }));
  if (rows.some(r => r.votes > 0)) rows.sort((a, b) => b.votes - a.votes);
  const max = Math.max(1, ...rows.map(r => r.votes));
  const total = Math.max(1, live.total);

  // FLIP: запоминаем старые позиции, чтобы строки плавно переезжали
  const prev = {};
  list.querySelectorAll('.res').forEach(el => { prev[el.dataset.slug] = el.getBoundingClientRect().top; });

  list.innerHTML = '';
  rows.forEach(({ p, votes }, i) => {
    const li = document.createElement('li');
    li.className = 'res' + (i === 0 && votes > 0 ? ' res--lead' : '') + (myVote === p.slug ? ' res--mine' : '');
    li.dataset.slug = p.slug;
    const pct = live.ready ? (votes / max) * 100 : 0;
    const share = live.ready && live.total ? Math.round((votes / total) * 1000) / 10 : 0;
    li.innerHTML = `
      <span class="res__num" title="№">${p.number}</span>
      <img class="res__photo" src="${p.photo}" alt="" loading="lazy">
      <div class="res__body">
        <div class="res__top">
          <span class="res__name">${fullName(p)}</span>
          <span class="res__votes">${live.ready ? fmt(votes) : '…'}<small>${live.ready ? share + '%' : ''}</small></span>
        </div>
        <div class="res__region">${REGIONS[currentLang][p.region]}</div>
        <div class="res__bar"><i style="--pct:${pct}%"></i></div>
      </div>
    `;
    list.appendChild(li);
  });
  list.querySelectorAll('.res').forEach(el => {
    const old = prev[el.dataset.slug];
    if (old == null) return;
    const dy = old - el.getBoundingClientRect().top;
    if (!dy) return;
    el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 500, easing: 'cubic-bezier(.2,.7,.2,1)' });
  });

  const totalEl = document.getElementById('totalVotes');
  if (totalEl) totalEl.textContent = live.ready ? fmt(live.total) : '—';
}

function updateCounts() {
  document.querySelectorAll('[data-count]').forEach(el => {
    const v = fmt(live.counts[el.dataset.count]);
    if (el.textContent !== v) {
      el.textContent = v;
      el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
    }
  });
  renderResults();
  tickCountdown();
}

// ════════════════════════════════════
// Google Identity Services
// ════════════════════════════════════
let gsiReady = false;
function initGsi() {
  if (!window.google || !google.accounts || !google.accounts.id) {
    return void setTimeout(initGsi, 150);
  }
  google.accounts.id.initialize({
    client_id: GOOGLE_CLIENT_ID,
    callback: onGoogleCredential,
    auto_select: false,
    cancel_on_tap_outside: true,
  });
  gsiReady = true;
}

function renderGsiButton() {
  const el = document.getElementById('gsiButton');
  if (!el) return;
  if (!gsiReady) { el.textContent = '…'; return void setTimeout(renderGsiButton, 200); }
  el.innerHTML = '';
  google.accounts.id.renderButton(el, {
    theme: 'filled_blue', size: 'large', shape: 'pill', text: 'continue_with',
    locale: currentLang === 'ru' ? 'ru' : 'ky', width: 260,
  });
}

async function onGoogleCredential(resp) {
  const t = i18n[currentLang];
  const credential = resp && resp.credential;
  const errEl = document.getElementById('loginError');
  if (errEl) errEl.textContent = '';
  if (!credential || !currentSlug) return;

  try {
    const res = await fetch(`${API_BASE}/api/vote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ participant: currentSlug, credential }),
    });
    const data = await res.json().catch(() => ({}));

    if (res.ok && data.ok) {
      setMyVote(currentSlug);
      document.getElementById('successName').textContent = nameOf(currentSlug);
      showStep('modal-success');
      fetchResults();
    } else if (res.status === 409 && data.error === 'already_voted') {
      if (data.participant) setMyVote(data.participant);
      document.getElementById('alreadyName').textContent = nameOf(data.participant || currentSlug);
      showStep('modal-already');
      fetchResults();
    } else if (res.status === 403) {
      alert(data.error === 'not_open' ? t.alert_not_yet : t.alert_closed);
      window.closeModal();
      fetchResults();
    } else if (res.status === 400 || res.status === 401) {
      if (errEl) errEl.textContent = t.error_auth;
    } else {
      if (errEl) errEl.textContent = t.error_general;
    }
  } catch {
    if (errEl) errEl.textContent = t.error_general;
  }
}

function setMyVote(slug) {
  myVote = slug;
  try { localStorage.setItem(STORAGE_KEY, slug); } catch { /* ignore */ }
  renderFinalists();
  renderResults();
}

// ════════════════════════════════════
// Модалка
// ════════════════════════════════════
function showStep(id) {
  document.querySelectorAll('.modal-step').forEach(s => s.classList.remove('active'));
  const el = document.getElementById(id);
  if (el) el.classList.add('active');
}

window.closeModal = () => {
  document.getElementById('voteModal').classList.remove('open');
  document.body.style.overflow = '';
};

window.handleOverlayClick = (e) => {
  if (e.target.id === 'voteModal') window.closeModal();
};

document.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.closeModal(); });

window.openVoteModal = (slug) => {
  const t = i18n[currentLang];
  if (!votingOpen()) {
    alert(beforeOpen() ? t.alert_not_yet : t.alert_closed);
    return;
  }
  const p = bySlug(slug);
  currentSlug = slug;
  document.getElementById('candidateName').textContent = fullName(p);
  const ph = document.getElementById('candidatePhoto');
  ph.src = p.photo; ph.alt = fullName(p);
  const errEl = document.getElementById('loginError');
  if (errEl) errEl.textContent = '';
  showStep('modal-login');
  document.getElementById('voteModal').classList.add('open');
  document.body.style.overflow = 'hidden';
  if (DEMO) {
    document.getElementById('gsiButton').innerHTML = '<button class="btn btn--gold" id="demoVote">Demo: Google</button>';
    document.getElementById('demoVote').onclick = () => {
      live.counts[slug] += 1; live.total += 1;
      setMyVote(slug);
      document.getElementById('successName').textContent = nameOf(slug);
      showStep('modal-success');
      updateCounts();
    };
    return;
  }
  renderGsiButton();
};

// ── Старт ──
function boot() {
  setLang(currentLang);
  if (DEMO) startDemo(); else if (FINAL) applyFinal(); else fetchResults();
  if (!FINAL) setInterval(fetchResults, POLL_MS);
  setInterval(tickCountdown, 1000);
  if (!DEMO && !FINAL) initGsi();
  updateCounts();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
