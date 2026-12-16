"use strict";

(() => {
  const german = /^de(?:-|$)/i.test(document.documentElement.lang || navigator.language);
  const t = (english, deutsch) => german ? deutsch : english;
  const libraryLabel = /^(?:(?:your |my )?library|(?:ihre |meine )?bibliothek)$/i;
  let current;
  let scheduled = false;

  function element(tag, value) {
    const node = document.createElement(tag);
    if (value) node.textContent = value;
    return node;
  }

  function imageURL(value) {
    try {
      const url = new URL(value);
      if (url.protocol === "https:" &&
          /(?:^|\.)(?:steamstatic\.com|steamcontent\.com|akamaihd\.net|imgix\.net|humblebundle\.com)$/.test(url.hostname)) {
        return url.href;
      }
    } catch {
      return "";
    }
    return "";
  }

  function picture(url, alt) {
    const img = element("img");
    img.alt = alt;
    img.src = url;
    img.loading = "lazy";
    img.referrerPolicy = "no-referrer";
    return img;
  }

  function link(label, url) {
    const anchor = element("a", label);
    anchor.href = url;
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    return anchor;
  }

  function display(panel, title, game) {
    const summary = element("div");
    summary.className = "hgo-summary";
    const copy = element("div");
    const cover = imageURL(game.cover);
    if (cover) summary.append(picture(cover, ""));
    if (game.description) copy.append(element("p", game.description));
    const facts = element("dl");
    const platforms = { windows: "Windows", mac: "macOS", linux: "Linux" };
    for (const [label, value] of [
      [t("Developer", "Entwicklung"), game.developer],
      [t("Release", "Veröffentlichung"), game.release],
      [t("Genres", "Genres"), game.genres],
      [t("Platforms", "Plattformen"), game.platforms?.map(key => platforms[key]).join(", ")],
    ]) {
      if (value) facts.append(element("dt", label), element("dd", value));
    }
    if (facts.childElementCount) copy.append(facts);
    copy.append(link(t(`View on ${game.source}`, `Bei ${game.source} ansehen`), game.url));
    summary.append(copy);
    panel.append(summary);

    const gallery = element("ul");
    gallery.className = "hgo-gallery";
    for (const [index, shot] of game.screenshots.entries()) {
      const full = imageURL(shot.full);
      if (!full) continue;
      const item = element("li");
      const anchor = link("", full);
      anchor.append(picture(imageURL(shot.thumb) || full,
        t(`${title}, screenshot ${index + 1}`, `${title}, Screenshot ${index + 1}`)));
      item.append(anchor);
      gallery.append(item);
    }
    if (gallery.childElementCount) {
      panel.append(element("h3", "Screenshots"), gallery);
    }
  }

  async function load(panel, details) {
    const status = element("p", t("Loading game information…", "Spielinformationen werden geladen…"));
    status.setAttribute("role", "status");
    panel.append(status);
    let result;
    try {
      result = await browser.runtime.sendMessage({ type: "game-overview", german, ...details });
    } catch {
      result = { failed: true };
    }
    if (!panel.isConnected) return;
    if (result?.game) {
      status.remove();
      display(panel, details.title, result.game);
      return;
    }
    status.textContent = result?.failed
      ? t("Game information is temporarily unavailable.", "Spielinformationen sind vorübergehend nicht verfügbar.")
      : t("No matching store listing found.", "Kein passender Store-Eintrag gefunden.");
    const query = new URLSearchParams({ term: details.title });
    const search = link(t("Search Steam", "Steam durchsuchen"), `https://store.steampowered.com/search/?${query}`);
    if (result?.failed) {
      const retry = element("button", t("Try again", "Erneut versuchen"));
      retry.type = "button";
      retry.addEventListener("click", () => {
        retry.remove();
        status.remove();
        search.remove();
        load(panel, details);
      });
      panel.append(retry);
    }
    panel.append(search);
  }

  function findEntry() {
    const headings = [...document.querySelectorAll("h1, main h2, [role='main'] h2, [role='heading'][aria-level='1']")];
    const anchors = [...document.querySelectorAll("a[href]")];
    const libraryLinks = anchors.filter(anchor =>
      anchor.origin === location.origin && libraryLabel.test(anchor.textContent.trim()),
    );
    for (const heading of headings) {
      const title = heading.textContent.trim();
      if (!title || title.length > 180 || libraryLabel.test(title) ||
          /^(?:games|keys|bundles|spiele|schlüssel|pakete)$/i.test(title) || heading.closest(".hgo-panel")) continue;
      const scope = heading.closest("main, [role='main']") || heading.parentElement?.parentElement;
      if (!scope) continue;
      const scopedLinks = anchors.filter(anchor => scope.contains(anchor) && !anchor.closest(".hgo-panel"));
      const steamLink = scopedLinks.find(anchor =>
        anchor.hostname === "store.steampowered.com" && /^\/app\/\d+(?:\/|$)/.test(anchor.pathname),
      );
      const steamKey = Boolean(steamLink || scopedLinks.some(anchor =>
        /steam.*(?:instructions|anleitung)|(?:instructions|anleitung).*steam/i.test(anchor.textContent),
      ));
      const breadcrumb = libraryLinks.some(anchor => {
        for (let parent = anchor.parentElement, depth = 0; parent && depth < 5; parent = parent.parentElement, depth++) {
          if (parent.contains(heading)) return false;
          if (parent.textContent.trim().endsWith(title)) return true;
        }
        return false;
      });
      const nestedLibrary = libraryLinks.some(anchor => {
        const path = anchor.pathname.replace(/\/$/, "");
        return path && location.pathname.startsWith(path + "/");
      });
      const libraryRoute = /\/(?:library|home\/keys)(?:\/|$)/i.test(location.pathname);
      if (!breadcrumb && !nestedLibrary && !(steamKey && (libraryRoute || libraryLinks.length))) continue;
      const storeLink = scopedLinks.find(anchor =>
        anchor.origin === location.origin && /^\/store\/[\w%-]+\/?$/.test(anchor.pathname) &&
        anchor.textContent.trim().toLowerCase() === title.toLowerCase(),
      );
      return {
        heading,
        details: { title, steamKey, appId: steamLink?.pathname.split("/")[2], storePath: storeLink?.pathname },
      };
    }
    return null;
  }

  function update() {
    scheduled = false;
    const entry = findEntry();
    const key = entry && JSON.stringify([location.href, entry.details]);
    if (current?.key === key && current.heading === entry.heading && current.panel.isConnected) return;
    current?.panel.remove();
    current = undefined;
    if (!entry) return;
    const { heading, details } = entry;
    const panel = element("section");
    panel.className = "hgo-panel";
    const label = element("h2", t("Game overview", "Spielübersicht"));
    label.id = "humble-game-overview-heading";
    panel.setAttribute("aria-labelledby", label.id);
    panel.append(label);
    // Keep the bundle subtitle with the native heading.
    const subtitle = heading.nextElementSibling;
    const insertion = subtitle?.matches("p") || /Humble Choice/i.test(subtitle?.textContent ?? "")
      ? subtitle : heading;
    insertion.after(panel);
    current = { key, heading, panel };
    load(panel, details);
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(update);
  }

  new MutationObserver(records => {
    if (records.some(record => !record.target.parentElement?.closest(".hgo-panel") &&
        !record.target.closest?.(".hgo-panel"))) schedule();
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
  window.addEventListener("popstate", schedule);
  schedule();
})();
