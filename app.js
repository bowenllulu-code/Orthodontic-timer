const defaultPlan = {
  startDate: "2026-05-25",
  intervalDays: 14,
  trayCount: 55,
  reminderDays: 2
};

const state = loadState();
const dateFormatter = new Intl.DateTimeFormat("zh-CN", {
  year: "numeric",
  month: "long",
  day: "numeric",
  weekday: "short"
});

const shortFormatter = new Intl.DateTimeFormat("zh-CN", {
  month: "long",
  day: "numeric",
  weekday: "short"
});

const fields = {
  startDate: document.querySelector("#startDate"),
  intervalDays: document.querySelector("#intervalDays"),
  trayCount: document.querySelector("#trayCount"),
  reminderDays: document.querySelector("#reminderDays")
};

const currentTray = document.querySelector("#currentTray");
const currentRange = document.querySelector("#currentRange");
const nextChange = document.querySelector("#nextChange");
const daysLeft = document.querySelector("#daysLeft");
const totalSpan = document.querySelector("#totalSpan");
const finishDate = document.querySelector("#finishDate");
const timeline = document.querySelector("#timeline");
const downloadCalendar = document.querySelector("#downloadCalendar");
const jumpNext = document.querySelector("#jumpNext");

Object.entries(fields).forEach(([key, field]) => {
  field.value = state[key];
  field.addEventListener("input", () => {
    state[key] = field.type === "number" ? Number(field.value) : field.value;
    saveState(state);
    render();
  });
});

downloadCalendar.addEventListener("click", () => {
  const trays = buildTraySchedule(state);
  const ics = buildCalendarFile(trays, state);
  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "orthodontic-aligner-schedule.ics";
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
});

jumpNext.addEventListener("click", () => {
  const target = document.querySelector(".tray-item.next") || document.querySelector(".tray-item.current");
  target?.scrollIntoView({ behavior: "smooth", block: "center" });
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("service-worker.js").catch(() => {});
  });
}

render();

function render() {
  const plan = sanitizePlan(state);
  const trays = buildTraySchedule(plan);
  const today = startOfLocalDay(new Date());
  const current = findCurrentTray(trays, today);
  const next = trays.find((tray) => tray.startDate > today);
  const nextNumber = next?.number;
  const finalTray = trays.at(-1);
  const finalEnd = addDays(finalTray.startDate, plan.intervalDays - 1);

  currentTray.textContent = current ? `第 ${current.number} 副` : "已完成";
  currentRange.textContent = current
    ? `${formatShort(current.startDate)} - ${formatShort(current.endDate)}`
    : `完成于 ${formatFull(finalEnd)}`;
  nextChange.textContent = next ? formatFull(next.startDate) : "全部完成";
  daysLeft.textContent = next
    ? `${daysBetween(today, next.startDate)} 天后更换第 ${next.number} 副`
    : "请继续按医嘱复诊";
  totalSpan.textContent = `${plan.trayCount} 副`;
  finishDate.textContent = `预计结束：${formatFull(finalEnd)}`;

  timeline.innerHTML = trays.map((tray) => renderTrayItem(tray, today, plan, nextNumber)).join("");
}

function renderTrayItem(tray, today, plan, nextNumber) {
  const status = tray.endDate < today ? "done" : tray.startDate <= today && tray.endDate >= today ? "current" : "";
  const isNext = tray.number === nextNumber;
  const classes = ["tray-item", status, isNext ? "next" : ""].filter(Boolean).join(" ");
  const badge = status === "current" ? "佩戴中" : isNext ? "下一副" : status === "done" ? "已过" : "待佩戴";
  const reminder = tray.number === 1
    ? "开始佩戴第一副牙套"
    : `${formatShort(addDays(tray.startDate, -plan.reminderDays))} 提醒`;

  return `
    <li class="${classes}" id="tray-${tray.number}">
      <div class="tray-topline">
        <span class="tray-number">第 ${tray.number} 副</span>
        <span class="badge">${badge}</span>
      </div>
      <p class="date-line">${formatFull(tray.startDate)}</p>
      <p class="detail-line">佩戴至 ${formatShort(tray.endDate)}。${reminder}</p>
    </li>
  `;
}

function buildTraySchedule(plan) {
  const start = parseLocalDate(plan.startDate);
  return Array.from({ length: plan.trayCount }, (_, index) => {
    const trayStart = addDays(start, index * plan.intervalDays);
    return {
      number: index + 1,
      startDate: trayStart,
      endDate: addDays(trayStart, plan.intervalDays - 1)
    };
  });
}

function findCurrentTray(trays, today) {
  return trays.find((tray) => tray.startDate <= today && tray.endDate >= today);
}

function buildCalendarFile(trays, plan) {
  const created = toIcsDateTime(new Date());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Orthodontic Timer//Aligner Schedule//ZH-CN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:隐形牙套换新日程",
    "X-WR-TIMEZONE:Asia/Shanghai"
  ];

  trays.forEach((tray) => {
    const dateStamp = toIcsDate(tray.startDate);
    const summary = tray.number === 1 ? "开始佩戴第 1 副隐形牙套" : `更换第 ${tray.number} 副隐形牙套`;
    lines.push(
      "BEGIN:VEVENT",
      `UID:aligner-${tray.number}-${dateStamp}@orthodontic-timer.local`,
      `DTSTAMP:${created}`,
      `DTSTART;VALUE=DATE:${dateStamp}`,
      `DTEND;VALUE=DATE:${toIcsDate(addDays(tray.startDate, 1))}`,
      `SUMMARY:${escapeIcs(summary)}`,
      `DESCRIPTION:${escapeIcs(`第 ${tray.number} 副，共 ${plan.trayCount} 副。建议按正畸医生医嘱确认佩戴与复诊安排。`)}`,
      "BEGIN:VALARM",
      `TRIGGER:-P${plan.reminderDays}D`,
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeIcs(summary)}`,
      "END:VALARM",
      "END:VEVENT"
    );

    if (tray.number > 1 && plan.reminderDays > 0) {
      const reminderDate = addDays(tray.startDate, -plan.reminderDays);
      lines.push(
        "BEGIN:VEVENT",
        `UID:aligner-reminder-${tray.number}-${toIcsDate(reminderDate)}@orthodontic-timer.local`,
        `DTSTAMP:${created}`,
        `DTSTART;TZID=Asia/Shanghai:${toIcsDate(reminderDate)}T090000`,
        `DTEND;TZID=Asia/Shanghai:${toIcsDate(reminderDate)}T091000`,
        `SUMMARY:${escapeIcs(`${plan.reminderDays} 天后更换第 ${tray.number} 副牙套`)}`,
        `DESCRIPTION:${escapeIcs(`请准备第 ${tray.number} 副隐形牙套，换新日期是 ${formatFull(tray.startDate)}。`)}`,
        "BEGIN:VALARM",
        "TRIGGER:-PT0M",
        "ACTION:DISPLAY",
        `DESCRIPTION:${escapeIcs(`${plan.reminderDays} 天后更换第 ${tray.number} 副牙套`)}`,
        "END:VALARM",
        "END:VEVENT"
      );
    }
  });

  lines.push("END:VCALENDAR");
  return foldIcsLines(lines).join("\r\n");
}

function sanitizePlan(plan) {
  return {
    startDate: plan.startDate || defaultPlan.startDate,
    intervalDays: clamp(Number(plan.intervalDays), 1, 60),
    trayCount: clamp(Number(plan.trayCount), 1, 120),
    reminderDays: clamp(Number(plan.reminderDays), 0, 14)
  };
}

function loadState() {
  try {
    return { ...defaultPlan, ...JSON.parse(localStorage.getItem("alignerPlan")) };
  } catch {
    return { ...defaultPlan };
  }
}

function saveState(plan) {
  localStorage.setItem("alignerPlan", JSON.stringify(sanitizePlan(plan)));
}

function parseLocalDate(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function startOfLocalDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date, amount) {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
}

function daysBetween(start, end) {
  return Math.round((startOfLocalDay(end) - startOfLocalDay(start)) / 86400000);
}

function formatFull(date) {
  return dateFormatter.format(date);
}

function formatShort(date) {
  return shortFormatter.format(date);
}

function toIcsDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}${month}${day}`;
}

function toIcsDateTime(date) {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  const hour = String(date.getUTCHours()).padStart(2, "0");
  const minute = String(date.getUTCMinutes()).padStart(2, "0");
  const second = String(date.getUTCSeconds()).padStart(2, "0");
  return `${year}${month}${day}T${hour}${minute}${second}Z`;
}

function escapeIcs(value) {
  return String(value)
    .replaceAll("\\", "\\\\")
    .replaceAll(";", "\\;")
    .replaceAll(",", "\\,")
    .replaceAll("\n", "\\n");
}

function foldIcsLines(lines) {
  return lines.flatMap((line) => {
    if (line.length <= 73) return line;
    const chunks = [];
    let rest = line;
    while (rest.length > 73) {
      chunks.push(rest.slice(0, 73));
      rest = ` ${rest.slice(73)}`;
    }
    chunks.push(rest);
    return chunks;
  });
}

function clamp(value, min, max) {
  if (Number.isNaN(value)) return min;
  return Math.min(Math.max(value, min), max);
}
