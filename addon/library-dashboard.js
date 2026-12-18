"use strict";

const humbleDashboard = (() => {
  const day = 86400000;
  const months = [
    "january januar jan", "february februar feb", "march märz mar mrz mär", "april apr",
    "may mai", "june juni jun", "july juli jul", "august aug", "september sep sept",
    "october oktober oct okt", "november nov", "december dezember dec dez",
  ].flatMap((names, index) => names.split(" ").map(name => [name, index + 1]));
  const monthNumber = new Map(months);
  const deadlineLabel = /(?:\b(?:redeem\s+(?:your\s+)?keys?\s+(?:before|by)|(?:keys?|this key)\s+(?:will\s+)?expir(?:e|es|ing)(?:\s+(?:on|at))?)\b|\b(?:keys?\s+l(?:äuft|aufen)\s+ab|lösen\s+sie\s+ihren\s+key\s+vor)\b)/gi;
  const iso = /(\d{4})-(\d{2})-(\d{2})/;
  const dotted = /(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/;
  const slashed = /(\d{1,2})\/(\d{1,2})\/(\d{4})/;
  const monthFirst = /([\p{L}]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?[,]?\s+(\d{4})/iu;
  const dayFirst = /(\d{1,2})\.?\s+([\p{L}]+)\.?[,]?\s+(\d{4})/iu;

  function calendarDate(year, month, date) {
    const result = new Date(Date.UTC(year, month - 1, date));
    if (result.getUTCFullYear() === Number(year) && result.getUTCMonth() === Number(month) - 1 &&
        result.getUTCDate() === Number(date)) return result;
    return null;
  }

  function parseDeadline(text, german) {
    for (const match of [...text.matchAll(deadlineLabel)].reverse()) {
      const notice = text.slice(match.index + match[0].length, match.index + match[0].length + 85);
      let date = notice.match(iso);
      if (date) return calendarDate(date[1], date[2], date[3]);
      date = notice.match(dotted);
      if (date) return calendarDate(date[3], date[2], date[1]);
      date = notice.match(monthFirst);
      if (date) return calendarDate(date[3], monthNumber.get(date[1].toLowerCase()), date[2]);
      date = notice.match(dayFirst);
      if (date) return calendarDate(date[3], monthNumber.get(date[2].toLowerCase()), date[1]);
      date = notice.match(slashed);
      if (date) return calendarDate(date[3], date[german ? 2 : 1], date[german ? 1 : 2]);
    }
    return null;
  }

  function detailLink(row) {
    const selector = 'a[href*="/home/library/content/"]';
    const anchor = row.matches(selector) ? row : row.querySelector(selector);
    return anchor?.origin === location.origin && anchor.pathname.startsWith("/home/library/content/")
      ? anchor : null;
  }

  function textParts(element) {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const parts = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.textContent.trim() && !node.parentElement.closest("svg, script, style")) {
        parts.push(node.textContent.trim());
      }
    }
    return parts;
  }

  function entriesFor(rows, german) {
    const entries = new Map();
    for (const { row, expired } of rows) {
      if (expired) continue;
      const link = detailLink(row);
      if (!link || entries.has(link.pathname)) continue;
      const title = link.querySelector("h2, h3, [role='heading']")?.textContent.trim()
        || textParts(link)[0] || textParts(row)[0];
      if (!title) continue;
      const date = parseDeadline(textParts(row).join(" ").replace(/\s+/g, " "), german);
      entries.set(link.pathname, { title, date, href: link.pathname });
    }
    return [...entries.values()];
  }

  function deadlineDays(date, now) {
    return (date.getTime() - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / day;
  }

  function create(german) {
    const t = (english, deutsch) => german ? deutsch : english;
    function element(tag, value) {
      const node = document.createElement(tag);
      if (value) node.textContent = value;
      return node;
    }

    const panel = element("section");
    panel.className = "hgo-dashboard";
    panel.setAttribute("aria-label", t("Library dashboard", "Bibliotheksübersicht"));
    const header = element("header");
    header.append(element("h2", t("Library dashboard", "Bibliotheksübersicht")));
    const options = element("div");
    options.className = "hgo-dashboard-options";

    function option(label, values, defaultValue, format) {
      const wrapper = element("label", label);
      const select = element("select");
      for (const value of values) {
        const item = element("option", format(value));
        item.value = value;
        select.append(item);
      }
      select.value = defaultValue;
      wrapper.append(select);
      options.append(wrapper);
      return select;
    }

    const preferenceKey = "hgo-dashboard-options";
    let preferences;
    try {
      preferences = JSON.parse(sessionStorage.getItem(preferenceKey));
    } catch {
      preferences = null;
    }
    const windowDays = option(t("Redemption window", "Einlösezeitraum"), [7, 30, 90, 180, 365],
      [7, 30, 90, 180, 365].includes(preferences?.days) ? preferences.days : 30,
      value => t(`Next ${value} days`, `Nächste ${value} Tage`));
    const recentLimit = option(t("Recent games", "Neueste Spiele"), [4, 8, 12],
      [4, 8, 12].includes(preferences?.limit) ? preferences.limit : 4, String);
    header.append(options);
    const columns = element("div");
    columns.className = "hgo-dashboard-columns";
    const dateFormat = new Intl.DateTimeFormat(german ? "de" : "en", { dateStyle: "medium", timeZone: "UTC" });
    const hint = element("p", t(
      "Based on the currently loaded results. Use Humble’s newest-first sort for the latest purchases.",
      "Basiert auf den aktuell geladenen Ergebnissen. Sortiere bei Humble nach den neuesten Käufen.",
    ));
    hint.className = "hgo-dashboard-hint";
    panel.append(header, columns, hint);
    let entries = [];
    let previousRender = "";

    function column(title, games, empty) {
      const section = element("section");
      section.append(element("h3", title));
      if (!games.length) {
        section.append(element("p", empty));
        return section;
      }
      const list = element("ul");
      for (const game of games) {
        const item = element("li");
        const anchor = element("a", game.title);
        anchor.href = game.href;
        item.append(anchor);
        if (game.remaining >= 0) {
          const label = game.remaining === 0 ? t("Redeem today", "Heute einlösen")
            : game.remaining === 1 ? t("1 day left", "Noch 1 Tag")
              : t(`${game.remaining} days left`, `Noch ${game.remaining} Tage`);
          const badge = element("time", `${label} · ${dateFormat.format(game.date)}`);
          badge.dateTime = game.date.toISOString().slice(0, 10);
          badge.className = "hgo-dashboard-deadline";
          if (game.remaining <= 7) badge.classList.add("hgo-dashboard-urgent");
          item.append(badge);
        }
        list.append(item);
      }
      section.append(list);
      return section;
    }

    function render() {
      const now = new Date();
      const maxDays = Number(windowDays.value);
      const games = entries.map(game => ({
        ...game, remaining: game.date ? deadlineDays(game.date, now) : undefined,
      })).filter(game => !(game.remaining < 0));
      const key = JSON.stringify([games, maxDays, recentLimit.value]);
      if (key === previousRender) return;
      previousRender = key;
      const upcoming = games.filter(game => game.remaining <= maxDays)
        .sort((a, b) => a.remaining - b.remaining);
      columns.replaceChildren(
        column(t("Expiring soon", "Bald ablaufende Keys"), upcoming,
          t("No redemption deadlines in this window.", "Keine Einlösefristen in diesem Zeitraum.")),
        column(t("Recent games", "Neueste Spiele"), games.slice(0, Number(recentLimit.value)),
          t("No games to show.", "Keine Spiele vorhanden.")),
      );
    }

    options.addEventListener("change", () => {
      try {
        sessionStorage.setItem(preferenceKey, JSON.stringify({
          days: Number(windowDays.value), limit: Number(recentLimit.value),
        }));
      } catch {
        // The dashboard still works when browser storage is unavailable.
      }
      render();
    });
    window.setInterval(() => { if (panel.isConnected) render(); }, 60000);
    return {
      panel,
      update(rows) {
        entries = entriesFor(rows, german);
        render();
      },
    };
  }

  return { create, detailLink };
})();
