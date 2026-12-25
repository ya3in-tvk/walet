const STORAGE_KEY = "koozeh.finance.v1";
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const money = (n) => `${Number(n || 0).toLocaleString("fa-IR")} تومان`;
const faNum = (n) => Number(n || 0).toLocaleString("fa-IR");
const uid = () =>
  crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const todayTehran = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
const timeTehran = () =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tehran",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date());
const nowTehranISO = () => `${todayTehran()}T${timeTehran()}`;
const displayDate = (s) => {
  if (!s) return "—";
  try {
    const [y, m, d] = s.split("-").map(Number);
    const j = jalaali.toJalaali(y, m, d);
    const monthNames = [
      "فروردین",
      "اردیبهشت",
      "خرداد",
      "تیر",
      "مرداد",
      "شهریور",
      "مهر",
      "آبان",
      "آذر",
      "دی",
      "بهمن",
      "اسفند",
    ];
    return `${faNum(j.jd)} ${monthNames[j.jm - 1]} ${faNum(j.jy)}`;
  } catch {
    return s;
  }
};
const escapeHTML = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
let state = loadState();
let currentReportId = null;
let confirmCallback = null;
let toastTimer = null;

function loadState() {
  try {
    const x = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{"jars":[]}');
    return x && Array.isArray(x.jars) ? x : { jars: [] };
  } catch {
    return { jars: [] };
  }
}
function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
function tehranDateTimeToUTC(date, time) {
  const [y, m, d] = date.split("-").map(Number),
    [hh, mm] = time.split(":").map(Number);
  const desired = Date.UTC(y, m - 1, d, hh, mm);
  let guess = desired;
  for (let i = 0; i < 3; i++) {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Tehran",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(guess));
    const o = {};
    parts.forEach((p) => (o[p.type] = p.value));
    const represented = Date.UTC(
      +o.year,
      +o.month - 1,
      +o.day,
      +o.hour,
      +o.minute,
    );
    guess += desired - represented;
  }
  return guess;
}
function jarStatus(jar) {
  const start = tehranDateTimeToUTC(jar.startDate, "00:00");
  const end = tehranDateTimeToUTC(jar.endDate, "23:59");
  const now = Date.now();
  if (jar.finishedManually) return "finished";
  if (now > end) return "finished";
  if (now < start) return "upcoming";
  return "active";
}
function income(j) {
  return j.transactions
    .filter((t) => t.kind === "income")
    .reduce((s, t) => s + t.amount, 0);
}
function expense(j) {
  return j.transactions
    .filter((t) => t.kind !== "income")
    .reduce((s, t) => s + t.amount, 0);
}
function surpriseTotal(j) {
  return j.transactions
    .filter((t) => t.kind === "surprise")
    .reduce((s, t) => s + t.amount, 0);
}
function balance(j) {
  return j.initial + income(j) - expense(j);
}
function plannedTotal(j) {
  return j.planned.reduce((s, p) => s + p.amount, 0);
}

function showToast(message) {
  const t = $("#toast");
  t.textContent = message;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 3000);
}
function showCelebration(title, text) {
  $("#celebrationTitle").textContent = title;
  $("#celebrationText").textContent = text;
  $("#celebration").classList.remove("hidden");
  makeConfetti();
}
function makeConfetti() {
  const colors = ["#9c8ce8", "#7bc59a", "#f6c76d", "#f49a83", "#d8b8ff"];
  for (let i = 0; i < 42; i++) {
    const e = document.createElement("i");
    e.className = "confetti";
    e.style.left = `${Math.random() * 100}%`;
    e.style.background = colors[i % colors.length];
    e.style.animationDelay = `${Math.random() * 0.7}s`;
    e.style.transform = `rotate(${Math.random() * 180}deg)`;
    document.body.append(e);
    setTimeout(() => e.remove(), 2600);
  }
}
function openDialog(id) {
  const d = $("#" + id);
  if (d.showModal) d.showModal();
  else d.setAttribute("open", "");
}
function closeDialog(id) {
  const d = $("#" + id);
  if (d.close) d.close();
  else d.removeAttribute("open");
}
function getJar(id) {
  return state.jars.find((j) => j.id === id);
}
function activeJars() {
  return state.jars.filter((j) => jarStatus(j) !== "finished");
}
function finishedJars() {
  return state.jars.filter((j) => jarStatus(j) === "finished");
}

function render() {
  const active = activeJars(),
    finished = finishedJars();
  $("#activeCount").textContent = faNum(active.length);
  $("#totalBalance").textContent = money(
    active.reduce((s, j) => s + balance(j), 0),
  );
  $("#totalBudget").textContent = money(
    active.reduce((s, j) => s + j.initial + income(j), 0),
  );
  $("#totalSurprise").textContent = money(
    active.reduce((s, j) => s + surpriseTotal(j), 0),
  );
  $("#periodSummary").textContent = active.length
    ? `${faNum(active.length)} کوزهٔ فعال`
    : "هنوز کوزه‌ای نساختی";
  const d = displayDate(todayTehran());
  $("#todayLabel").textContent = `امروز به وقت تهران · ${d}`;
  $("#dashboardJars").innerHTML = active
    .slice(0, 4)
    .map((j) => jarCard(j))
    .join("");
  $("#activeJars").innerHTML = active.map((j) => jarCard(j)).join("");
  $("#finishedJars").innerHTML = finished.map((j) => jarCard(j, true)).join("");
  $("#emptyDashboard").classList.toggle("hidden", active.length > 0);
  $("#emptyActive").classList.toggle("hidden", active.length > 0);
  $("#emptyFinished").classList.toggle("hidden", finished.length > 0);
  $$(".nav-item").forEach((b) =>
    b.classList.toggle(
      "active",
      b.dataset.view ===
        (
          document.querySelector(".view:not(.hidden)")?.id || "dashboardView"
        ).replace("View", ""),
    ),
  );
}
function jarCard(j, finished = false) {
  const spent = expense(j),
    available = j.initial + income(j),
    ratio =
      available > 0
        ? Math.min(100, Math.round((spent / available) * 100))
        : spent > 0
          ? 100
          : 0;
  const status = jarStatus(j),
    statusText =
      status === "finished"
        ? "پایان‌یافته"
        : status === "upcoming"
          ? "شروع نشده"
          : "فعال";
  const palette =
    j.color || ["", "purple", "orange"][Math.abs(j.name.length) % 3];
  return `<article class="jar-card"><div class="jar-card-top"><div class="jar-title-wrap"><div class="mini-jar ${palette}">🏺</div><div><h3>${escapeHTML(j.name)}</h3><div class="jar-note">${escapeHTML(j.note || "کوزهٔ مالی تو")}</div></div></div><span class="status-pill ${finished ? "finished" : ""}">${statusText}</span></div>
  <div class="jar-money-row"><div><small>ماندهٔ واقعی</small><strong>${money(balance(j))}</strong></div><div class="budget-side"><small>کل منابع</small><strong>${money(available)}</strong></div></div>
  <div class="progress-track"><div class="progress-fill" style="width:${ratio}%"></div></div><div class="progress-meta"><span>${faNum(ratio)}٪ از منابع خرج شده</span><span>خرج: ${money(spent)}</span></div>
  <p class="jar-dates">شروع: ${displayDate(j.startDate)} · پایان: ${displayDate(j.endDate)}</p>
  <div class="jar-actions">${!finished && status !== "upcoming" ? `<button class="small-action surprise" data-action="surprise" data-id="${j.id}">🏺 کوزه شکوندم</button><button class="small-action" data-action="income" data-id="${j.id}">＋ واریزی</button><button class="small-action" data-action="expense" data-id="${j.id}">− ثبت خرج</button>` : ""}<button class="small-action" data-action="plan" data-id="${j.id}">خرج‌های برنامه</button><button class="small-action" data-action="report" data-id="${j.id}">گزارش بازه</button><button class="small-action" data-action="delete" data-id="${j.id}">حذف کوزه</button></div></article>`;
}

function switchView(name) {
  $$(".view").forEach((v) => v.classList.add("hidden"));
  $("#" + name + "View").classList.remove("hidden");
  const titles = {
    dashboard: "",
    active: "کوزه‌های فعال",
    finished: "بازه‌های پایان‌یافته",
  };
  $("#pageTitle").textContent = titles[name] || "کوزه‌ی حانیه";
  $$(".nav-item").forEach((b) =>
    b.classList.toggle("active", b.dataset.view === name),
  );
  render();
}
function addPlannedRow(title = "", amount = "") {
  const row = document.createElement("div");
  row.className = "planned-row";
  row.innerHTML = `<input aria-label="عنوان خرج پیش‌بینی‌شده" placeholder="مثلاً رفت‌وآمد" value="${escapeHTML(title)}" maxlength="60"><input aria-label="مبلغ خرج پیش‌بینی‌شده به تومان" type="number" min="0" step="1" placeholder="مبلغ (تومان)" value="${amount}"><button type="button" class="remove-row" aria-label="حذف خرج">×</button>`;
  $(".remove-row", row).addEventListener("click", () => row.remove());
  $("#plannedRows").append(row);
}
function openNewJar() {
  const form = $("#jarForm");
  form.reset();
  $("#plannedRows").innerHTML = "";
  const now = nowTehranISO(),
    [date] = now.split("T");
  const end = new Date(
    Date.UTC(...date.split("-").map((x, i) => (i === 1 ? +x - 1 : +x))),
  );
  end.setUTCDate(end.getUTCDate() + 14);
  const endDate = `${end.getUTCFullYear()}-${String(end.getUTCMonth() + 1).padStart(2, "0")}-${String(end.getUTCDate()).padStart(2, "0")}`;
  form.elements.startDate.value = date;
  form.elements.endDate.value = endDate;
  addPlannedRow();
  openDialog("jarDialog");
}
$("#addPlanned").addEventListener("click", () => addPlannedRow());
$("#jarForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.currentTarget,
    fd = new FormData(f);
  const jar = {
    id: uid(),
    name: String(fd.get("name")).trim(),
    note: String(fd.get("note") || "").trim(),
    initial: Number(fd.get("initial")),
    startDate: String(fd.get("startDate")),
    endDate: String(fd.get("endDate")),
    planned: $$(".planned-row", $("#plannedRows"))
      .map((r) => ({
        id: uid(),
        title: $("input:nth-child(1)", r).value.trim(),
        amount: Number($("input:nth-child(2)", r).value) || 0,
      }))
      .filter((p) => p.title && p.amount > 0),
    transactions: [],
    createdAt: new Date().toISOString(),
  };
  if (!jar.name || !Number.isFinite(jar.initial) || jar.initial < 0) {
    showToast("نام و موجودی اولیه رو درست وارد کن.");
    return;
  }
  if (jar.endDate <= jar.startDate) {
    showToast("تاریخ پایان باید بعد از تاریخ شروع باشه.");
    return;
  }
  if (tehranDateTimeToUTC(jar.endDate, "23:59") <= Date.now()) {
    showToast("تاریخ پایان باید امروز یا در آینده باشه.");
    return;
  }
  state.jars.unshift(jar);
  saveState();
  closeDialog("jarDialog");
  render();
  switchView("active");
  showToast("کوزه‌ات با موفقیت ساخته شد 🌱");
});
function openTransaction(jarId, kind) {
  const jar = getJar(jarId);
  if (!jar) return;
  const f = $("#transactionForm");
  f.reset();
  f.elements.jarId.value = jarId;
  f.elements.kind.value = kind;
  f.elements.date.value = todayTehran();
  const config = {
    income: ["واریزی تازه", "ثبت درآمد", "یک پول تازه وارد کوزه می‌شه!"],
    expense: ["ثبت هزینه", "ثبت خرج", "خرجی که از قبل در نظر گرفته بودی."],
    surprise: [
      "🏺 کوزه شکوندم",
      "خرج غیرمنتظره",
      "یه خرج یهویی پیش اومده؟ ثبتش کن؛ اتفاقه دیگه!",
    ],
  }[kind];
  $("#transactionEyebrow").textContent = config[0];
  $("#transactionTitle").textContent = config[1];
  f.elements.title.placeholder =
    kind === "surprise"
      ? "مثلاً تعمیر ناگهانی گوشی"
      : kind === "income"
        ? "مثلاً هدیه یا حقوق"
        : "مثلاً خرید روزانه";
  openDialog("transactionDialog");
}
$("#transactionForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.currentTarget,
    fd = new FormData(f),
    jar = getJar(String(fd.get("jarId"))),
    kind = String(fd.get("kind")),
    amount = Number(fd.get("amount"));
  if (!jar || !Number.isFinite(amount) || amount <= 0) {
    showToast("مبلغ رو بررسی کن.");
    return;
  }
  const tx = {
    id: uid(),
    kind,
    title: String(fd.get("title")).trim(),
    amount,
    date: String(fd.get("date")),
    createdAt: new Date().toISOString(),
  };
  jar.transactions.push(tx);
  saveState();
  closeDialog("transactionDialog");
  render();
  if (kind === "surprise") {
    showCelebration(
      "کوزه شکوندم! 🏺",
      `«${tx.title}» ثبت شد. ماندهٔ کوزه: ${money(balance(jar))}`,
    );
  } else if (kind === "income") {
    const isStartDay = jar.startDate === todayTehran();
    if (isStartDay)
      showCelebration(
        "تو پول غرقم! 💸🤑",
        `واریزی ثبت شد؛ شروع کوزه با خبر خوب! مانده: ${money(balance(jar))}`,
      );
    else showToast(`واریزی ثبت شد. ماندهٔ کوزه: ${money(balance(jar))}`);
  } else showToast(`خرج ثبت شد. ماندهٔ کوزه: ${money(balance(jar))}`);
});
function showPlan(jarId) {
  const j = getJar(jarId);
  if (!j) return;
  const rows = j.planned.length
    ? j.planned
        .map((p) => {
          const spent = j.transactions
            .filter((t) => t.plannedId === p.id)
            .reduce((s, t) => s + t.amount, 0);
          return `<div class="report-line"><span>${escapeHTML(p.title)} <small>(${money(p.amount)})</small></span><span>${money(spent)} پرداخت‌شده</span></div>`;
        })
        .join("")
    : '<p class="muted">برای این کوزه خرج پیش‌بینی‌شده‌ای ثبت نشده.</p>';
  $("#reportContent").innerHTML =
    `<div class="report-header"><div><p class="eyebrow">برنامهٔ اولیه</p><h2>${escapeHTML(j.name)}</h2><p class="muted">این‌ها پیش‌بینی‌اند؛ فقط پس از پرداخت، خرج واقعی محسوب می‌شوند.</p></div></div><h3 class="report-subtitle">خرج‌های پیش‌بینی‌شده</h3><div class="report-list">${rows}</div><div class="report-stats"><div class="report-stat"><small>جمع پیش‌بینی‌ها</small><strong>${money(plannedTotal(j))}</strong></div><div class="report-stat"><small>جمع خرج‌های ثبت‌شده</small><strong>${money(expense(j))}</strong></div></div>`;
  $("#deleteJarBtn").classList.remove("hidden");
  openDialog("reportDialog");
}
function showReport(jarId) {
  const j = getJar(jarId);
  if (!j) return;
  currentReportId = jarId;
  const txs = [...j.transactions].sort((a, b) => b.date.localeCompare(a.date));
  const rows = txs.length
    ? txs
        .map(
          (t) =>
            `<div class="report-line"><span>${escapeHTML(t.title)}<small class="muted"> · ${displayDate(t.date)}${t.kind === "surprise" ? " · کوزه شکوندم" : ""}</small></span><span class="${t.kind === "income" ? "" : "negative"}">${t.kind === "income" ? "+" : "−"}${money(t.amount)}</span></div>`,
        )
        .join("")
    : '<div class="report-line"><span>هنوز تراکنشی ثبت نشده.</span><span>—</span></div>';
  const actual = expense(j),
    remain = balance(j),
    planned = plannedTotal(j),
    surprises = surpriseTotal(j);
  const variance = planned - actual;
  $("#reportContent").innerHTML =
    `<div class="report-header"><div><p class="eyebrow">${jarStatus(j) === "finished" ? "گزارش بازهٔ پایان‌یافته" : "گزارش تا این لحظه"}</p><h2>${escapeHTML(j.name)}</h2><p class="muted">${displayDate(j.startDate)} تا ${displayDate(j.endDate)}</p></div><span class="status-pill ${jarStatus(j) === "finished" ? "finished" : ""}">${jarStatus(j) === "finished" ? "پایان‌یافته" : jarStatus(j) === "upcoming" ? "شروع نشده" : "فعال"}</span></div>
  <div class="report-number">${money(remain)} <span class="muted">ماندهٔ واقعی</span></div>
  <div class="report-stats"><div class="report-stat"><small>موجودی اولیه</small><strong>${money(j.initial)}</strong></div><div class="report-stat"><small>واریزی‌های بعدی</small><strong>${money(income(j))}</strong></div><div class="report-stat"><small>کل هزینهٔ واقعی</small><strong>${money(actual)}</strong></div><div class="report-stat"><small>خرج‌های یهویی</small><strong>${money(surprises)}</strong></div><div class="report-stat"><small>خرج‌های پیش‌بینی‌شده</small><strong>${money(planned)}</strong></div><div class="report-stat"><small>اختلاف پیش‌بینی با خرج واقعی</small><strong>${money(variance)}</strong></div></div>
  <h3 class="report-subtitle">تراکنش‌ها</h3><div class="report-list">${rows}</div>`;
  $("#deleteJarBtn").classList.remove("hidden");
  openDialog("reportDialog");
}
function requestDelete(jarId) {
  const j = getJar(jarId);
  if (!j) return;
  $("#confirmTitle").textContent = "این کوزه حذف بشه؟";
  $("#confirmText").textContent =
    `«${j.name}» و تمام تراکنش‌ها و گزارشش برای همیشه از این مرورگر حذف می‌شه.`;
  confirmCallback = () => {
    state.jars = state.jars.filter((x) => x.id !== jarId);
    saveState();
    closeDialog("confirmDialog");
    closeDialog("reportDialog");
    render();
    showToast("کوزه حذف شد.");
  };
  openDialog("confirmDialog");
}
document.addEventListener("click", (e) => {
  const close = e.target.closest("[data-close]");
  if (close) {
    closeDialog(close.dataset.close);
    return;
  }
  const nav = e.target.closest("[data-view]");
  if (nav) {
    switchView(nav.dataset.view);
    return;
  }
  const action = e.target.closest("[data-action]");
  if (!action) return;
  const { id } = action.dataset,
    act = action.dataset.action;
  if (act === "surprise") openTransaction(id, "surprise");
  if (act === "income") openTransaction(id, "income");
  if (act === "expense") openTransaction(id, "expense");
  if (act === "report") showReport(id);
  if (act === "plan") showPlan(id);
  if (act === "delete") requestDelete(id);
});
$("#newJarTop").addEventListener("click", openNewJar);
$("#emptyCreate").addEventListener("click", openNewJar);
$("#activeEmptyCreate").addEventListener("click", openNewJar);
$("#deleteJarBtn").addEventListener("click", () => {
  if (currentReportId) requestDelete(currentReportId);
});
$("#confirmAction").addEventListener("click", () => {
  if (confirmCallback) confirmCallback();
  confirmCallback = null;
});
$("#celebrationClose").addEventListener("click", () =>
  $("#celebration").classList.add("hidden"),
);
window.addEventListener("focus", () => {
  render();
});
setInterval(() => {
  const before = state.jars.map((j) => `${j.id}:${jarStatus(j)}`).join("|");
  render();
  const after = state.jars.map((j) => `${j.id}:${jarStatus(j)}`).join("|");
  if (before !== after) saveState();
}, 30000);

/* ===== تقویم شمسی ===== */
function initJalaliPicker() {
  let picker = null;
  let targetInput = null;
  let viewYear = 0,
    viewMonth = 0;

  function closePicker() {
    if (picker) {
      picker.remove();
      picker = null;
    }
    targetInput = null;
  }
  function buildPicker() {
    picker = document.createElement("div");
    picker.className = "jalali-picker";
    document.body.appendChild(picker);
    renderPicker();
  }
  function renderPicker() {
    const monthNames = [
      "فروردین",
      "اردیبهشت",
      "خرداد",
      "تیر",
      "مرداد",
      "شهریور",
      "مهر",
      "آبان",
      "آذر",
      "دی",
      "بهمن",
      "اسفند",
    ];
    const firstDay = jalaali.jalaaliMonthLength(viewYear, viewMonth);
    const g = jalaali.toGregorian(viewYear, viewMonth, 1);
    const gDate = new Date(g.gy, g.gm - 1, g.gd);
    const weekday = (gDate.getDay() + 1) % 7;
    let cells = "";
    for (let i = 0; i < weekday; i++)
      cells += `<button class="jp-day empty"></button>`;
    const today = jalaali.toJalaali(...todayTehran().split("-").map(Number));
    let selected = null;
    if (targetInput && targetInput.value) {
      const [y, m, d] = targetInput.value.split("-").map(Number);
      selected = jalaali.toJalaali(y, m, d);
    }
    for (let d = 1; d <= firstDay; d++) {
      const isToday =
        today.jy === viewYear && today.jm === viewMonth && today.jd === d;
      const isSel =
        selected &&
        selected.jy === viewYear &&
        selected.jm === viewMonth &&
        selected.jd === d;
      cells += `<button class="jp-day ${isToday ? "today" : ""} ${isSel ? "selected" : ""}" data-day="${d}">${faNum(d)}</button>`;
    }
    picker.innerHTML = `
      <div class="jp-head">
        <button class="jp-nav" data-nav="prev">‹</button>
        <span class="jp-title">${monthNames[viewMonth - 1]} ${faNum(viewYear)}</span>
        <button class="jp-nav" data-nav="next">›</button>
      </div>
      <div class="jp-weekdays">
        <span>ش</span><span>ی</span><span>د</span><span>س</span><span>چ</span><span>پ</span><span>ج</span>
      </div>
      <div class="jp-days">${cells}</div>
      <div class="jp-foot">
        <button class="jp-quick" data-quick="today">امروز</button>
        <button class="jp-quick" data-quick="close">بستن</button>
      </div>
    `;
  }
  function positionPicker(input) {
    const r = input.getBoundingClientRect();
    const p = picker;
    const pw = p.offsetWidth,
      ph = p.offsetHeight;
    let top = r.bottom + 6;
    let left = r.left;
    if (left + pw > window.innerWidth - 8) left = window.innerWidth - pw - 8;
    if (left < 8) left = 8;
    if (top + ph > window.innerHeight - 8) top = r.top - ph - 6;
    p.style.top = top + "px";
    p.style.left = left + "px";
  }
  document.addEventListener("focusin", (e) => {
    const input = e.target.closest('input[type="date"]');
    if (!input) return;
    targetInput = input;
    const val = input.value || todayTehran();
    const [y, m, d] = val.split("-").map(Number);
    const j = jalaali.toJalaali(y, m, d);
    viewYear = j.jy;
    viewMonth = j.jm;
    if (!picker) {
      buildPicker();
    } else {
      renderPicker();
    }
    positionPicker(input);
  });
  document.addEventListener("mousedown", (e) => {
    if (!picker) return;
    if (picker.contains(e.target)) return;
    if (e.target.closest('input[type="date"]')) return;
    closePicker();
  });
  document.addEventListener("click", (e) => {
    if (!picker) return;
    const nav = e.target.closest("[data-nav]");
    if (nav) {
      if (nav.dataset.nav === "prev") {
        viewMonth--;
        if (viewMonth < 1) {
          viewMonth = 12;
          viewYear--;
        }
      } else {
        viewMonth++;
        if (viewMonth > 12) {
          viewMonth = 1;
          viewYear++;
        }
      }
      renderPicker();
      positionPicker(targetInput);
      return;
    }
    const quick = e.target.closest("[data-quick]");
    if (quick) {
      if (quick.dataset.quick === "close") {
        closePicker();
        return;
      }
      if (quick.dataset.quick === "today") {
        const [y, m, d] = todayTehran().split("-").map(Number);
        targetInput.value = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
        targetInput.dispatchEvent(new Event("change", { bubbles: true }));
        closePicker();
        return;
      }
    }
    const day = e.target.closest(".jp-day:not(.empty)");
    if (day && targetInput) {
      const d = Number(day.dataset.day);
      const g = jalaali.toGregorian(viewYear, viewMonth, d);
      targetInput.value = `${g.gy}-${String(g.gm).padStart(2, "0")}-${String(g.gd).padStart(2, "0")}`;
      targetInput.dispatchEvent(new Event("change", { bubbles: true }));
      closePicker();
    }
  });
  window.addEventListener("resize", () => {
    if (picker && targetInput) positionPicker(targetInput);
  });
  window.addEventListener(
    "scroll",
    () => {
      if (picker && targetInput) positionPicker(targetInput);
    },
    true,
  );
}
initJalaliPicker();
render();
