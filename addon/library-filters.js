"use strict";

(() => {
  const german = /^de(?:-|$)/i.test(document.documentElement.lang || navigator.language);
  const t = (english, deutsch) => german ? deutsch : english;
  const expired = /\b(?:keys?\s+(?:(?:has|have)\s+)?expired|keys?\s+(?:ist\s+)?abgelaufen|schlüssel\s+(?:ist\s+)?abgelaufen)\b/i;
  const deadline = /\b(?:keys?\s+(?:will\s+)?expir(?:es?|ing)\b|(?:please\s+)?redeem\s+(?:your\s+)?keys?\s+before\b|keys?\s+l(?:äuft|aufen)\s+ab\b)/i;
  const choice = /\bHumble Choice\b/i;
  const filters = [
    { label: t("Hide expired keys", "Abgelaufene Keys ausblenden"), matches: entry => !entry.expired },
    { label: t("Upcoming deadlines only", "Nur Keys mit Einlösefrist"), matches: entry => entry.deadline && !entry.expired },
    { label: t("Humble Choice only", "Nur Humble Choice"), matches: entry => entry.choice },
  ];
  const hiddenClass = "hgo-filter-hidden";
  const panel = document.createElement("details");
  panel.className = "hgo-filters";
  const summary = document.createElement("summary");
  const heading = t("Custom filters", "Eigene Filter");
  summary.textContent = heading;
  const controls = document.createElement("div");
  controls.className = "hgo-filter-controls";
  const dropdown = document.createElement("div");
  dropdown.className = "hgo-filter-dropdown";
  const inputs = filters.map(filter => {
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "checkbox";
    label.append(input, filter.label);
    controls.append(label);
    return input;
  });
  const reset = document.createElement("button");
  reset.type = "button";
  reset.textContent = t("Reset filters", "Filter zurücksetzen");
  controls.append(reset);
  const status = document.createElement("p");
  status.className = "hgo-filter-status";
  status.setAttribute("role", "status");
  dropdown.append(controls, status);
  panel.append(summary, dropdown);

  let list;
  let dashboard;
  let hidden = new Set();
  let scheduled = false;

  function classify(text) {
    return { expired: expired.test(text), deadline: deadline.test(text), choice: choice.test(text) };
  }

  function classifyRow(row) {
    // Adjacent labels can share no whitespace in textContent. Read the text
    // nodes with separators so the notice still matches after the card is hidden.
    const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
    const parts = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) parts.push(node.textContent);
    return classify(parts.join(" ").replace(/\s+/g, " "));
  }

  function resemblesCard(row, sample) {
    if (row === sample) return true;
    if (row.tagName !== sample.tagName || row.matches("button, nav, [role='navigation'], .hgo-filters")) {
      return false;
    }
    if (row.matches("li, article, [role='listitem']")) return true;
    const sharesClass = [...sample.classList].some(name => name !== hiddenClass && row.classList.contains(name));
    const hasHeader = row.matches("a[href], [role='button']") ||
      row.querySelector("a[href], button, [role='button'], svg, img");
    return Boolean(sharesClass && hasHeader);
  }

  function findList() {
    const search = [...document.querySelectorAll("input")].find(input =>
      /(?:search by name|nach name suchen)/i.test(input.placeholder || input.getAttribute("aria-label") || ""),
    );
    const scope = search?.closest("main, [role='main']") || document.querySelector("main") || document.body;
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
    let best;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const notice = classify(node.textContent);
      if (!notice.expired && !notice.deadline && !notice.choice) continue;
      if (search && !(search.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
      for (let row = node.parentElement; row && row !== scope; row = row.parentElement) {
        const container = row.parentElement;
        if (container === document.body || container.contains(search)) break;
        const rows = [...container.children].filter(child => resemblesCard(child, row));
        if (rows.length < 2 && !(rows.length === 1 && row === list?.sample)) continue;
        if (!row.matches("a[href], li, article, [role='listitem']") &&
            !row.querySelector("a[href], button, [role='button'], svg, img")) continue;
        const evidence = rows.filter(child => Object.values(classifyRow(child)).some(Boolean)).length;
        if (evidence < 2 && !notice.expired && !notice.deadline) continue;
        if (!best || evidence > best.evidence) best = { container, sample: row, evidence };
        break;
      }
    }
    if (best) return best;
    // Native search can replace all rows with results that have no expiry badge.
    if (list && !list.links && list.container.isConnected && scope.contains(list.container)) return list;
    // A results page can contain only games with no Choice or expiry notice.
    // Identify each linked game without guessing which surrounding wrapper is a list.
    const links = [...scope.querySelectorAll('a[href*="/home/library/content/"]')].filter(link =>
      humbleDashboard.detailLink(link) && search &&
      (search.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING),
    );
    if (links.length) {
      const sample = links[0];
      return { container: sample.parentElement, sample, links };
    }
    return null;
  }

  function sync() {
    scheduled = false;
    const library = /^\/home\/library\/?$/i.test(location.pathname);
    const filterButton = library && [...document.querySelectorAll("button, [role='button']")]
      .find(button => /^(?:sort\s*&\s*filter|sortieren\s*(?:&|und)\s*filtern)/i.test(button.textContent.trim()));
    list = filterButton ? findList() : null;
    if (filterButton) {
      if (filterButton.nextElementSibling !== panel) filterButton.after(panel);
    } else {
      panel.remove();
    }

    const selected = filters.filter((_, index) => inputs[index].checked);
    const rows = !list ? [] : list.links || [...list.container.children].filter(row => resemblesCard(row, list.sample));
    const entries = rows.map(row => ({ row, ...classifyRow(row) }));
    if (list) {
      dashboard ??= humbleDashboard.create(german);
      // The headline belongs above the results, outside the native card list.
      const results = list.links ? filterButton.parentElement.parentElement : list.container;
      if (results.previousElementSibling !== dashboard.panel) results.before(dashboard.panel);
      dashboard.update(entries);
    } else {
      dashboard?.panel.remove();
    }
    // Only hide complete cards when the native list structure is recognized.
    const nextHidden = new Set(list?.links ? [] : entries
      .filter(entry => !selected.every(filter => filter.matches(entry))).map(entry => entry.row));
    for (const row of hidden) {
      if (!nextHidden.has(row)) row.classList.remove(hiddenClass);
    }
    for (const row of nextHidden) row.classList.add(hiddenClass);
    hidden = nextHidden;
    reset.disabled = !selected.length;
    const title = selected.length ? `${heading} (${selected.length})` : heading;
    if (summary.textContent !== title) summary.textContent = title;
    const count = rows.length - hidden.size;
    const message = selected.length && rows.length && !list?.links
      ? t(`${count} of ${rows.length} entries shown on this page`, `${count} von ${rows.length} Einträgen auf dieser Seite sichtbar`)
      : "";
    if (status.textContent !== message) status.textContent = message;
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(sync);
  }

  panel.addEventListener("change", schedule);
  reset.addEventListener("click", () => {
    for (const input of inputs) input.checked = false;
    inputs[0].focus();
    schedule();
  });
  new MutationObserver(records => {
    if (records.some(record => !panel.contains(record.target) && !dashboard?.panel.contains(record.target))) schedule();
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
  window.addEventListener("popstate", schedule);
  schedule();
})();
