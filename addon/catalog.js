"use strict";

const steam = "https://store.steampowered.com";
const humble = "https://www.humblebundle.com";
const cache = new Map();

function titleKey(title) {
  return title.normalize("NFKD").toLowerCase()
    .replace(/[\p{M}™®©]/gu, "").replace(/[^\p{L}\p{N}]+/gu, "");
}

async function request(url, format) {
  const response = await fetch(url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(6000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Store request failed");
  return response[format]();
}

function plainText(value) {
  const doc = new DOMParser().parseFromString(
    String(value ?? "").replace(/<br\s*\/?>|<\/p>/gi, " "), "text/html",
  );
  return doc.body.textContent.replace(/\s+/g, " ").trim();
}

async function fromSteam(title, appId, german) {
  const language = german ? "german" : "english";
  if (!appId) {
    const query = new URLSearchParams({ term: title, l: language, cc: german ? "DE" : "US" });
    const results = await request(`${steam}/api/storesearch/?${query}`, "json");
    const matches = (results?.items ?? []).filter(item =>
      item.type === "app" && titleKey(item.name) === titleKey(title),
    );
    if (matches.length !== 1) return null;
    appId = matches[0].id;
  }

  const result = await request(`${steam}/api/appdetails?appids=${appId}&l=${language}`, "json");
  const game = result?.[appId]?.data;
  if (!game || !["game", "dlc", "demo"].includes(game.type)) return null;
  return {
    source: "Steam",
    url: `${steam}/app/${appId}/`,
    description: plainText(game.short_description),
    cover: game.header_image,
    screenshots: (game.screenshots ?? []).slice(0, 12).map(shot => ({
      thumb: shot.path_thumbnail,
      full: shot.path_full,
    })),
    developer: game.developers?.join(", "),
    release: game.release_date?.date,
    genres: game.genres?.map(genre => genre.description).join(", "),
    platforms: ["windows", "mac", "linux"].filter(platform => game.platforms?.[platform]),
  };
}

async function fromHumble(title, storePath) {
  const slug = title.toLowerCase().replace(/[™®©'’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
  const url = humble + (storePath || `/store/${encodeURIComponent(slug)}`);
  const html = await request(url, "text");
  if (!html) return null;
  const page = new DOMParser().parseFromString(html, "text/html");
  const meta = name => page.querySelector(`meta[property="og:${name}"]`)?.content;
  const name = meta("title")?.replace(/\s*[|–-]\s*Humble (?:Bundle|Store).*$/i, "")
    .replace(/^buy\s+/i, "");
  if (!name || titleKey(name) !== titleKey(title)) return null;
  const description = plainText(meta("description"));
  const cover = meta("image");
  const screenshots = [...page.querySelectorAll('img[alt*="screenshot" i]')].slice(0, 12)
    .map(img => img.getAttribute("src")).filter(Boolean).map(src => ({ thumb: src, full: src }));
  if (!description && !cover && !screenshots.length) return null;
  return { source: "Humble Store", url, description, cover, screenshots };
}

async function lookup(title, appId, storePath, german, steamKey) {
  const sources = steamKey || appId
    ? [() => fromSteam(title, appId, german), () => fromHumble(title, storePath)]
    : [() => fromHumble(title, storePath), () => fromSteam(title, appId, german)];
  let failed = false;
  let partial;
  for (const source of sources) {
    try {
      const game = await source();
      if (game?.description && game.screenshots.length) return { game };
      partial ??= game;
    } catch {
      failed = true;
    }
  }
  return partial ? { game: partial } : { failed };
}

browser.runtime.onMessage.addListener((message, sender) => {
  if (message?.type !== "game-overview" || !sender.url ||
      !/^https:\/\/(www\.)?humblebundle\.com\//.test(sender.url)) return undefined;
  const title = typeof message.title === "string" && message.title.trim().slice(0, 180);
  if (!title || !titleKey(title)) return undefined;
  const appId = /^\d{1,10}$/.test(message.appId) ? message.appId : "";
  const storePath = /^\/store\/[\w%-]+\/?$/.test(message.storePath) ? message.storePath : "";
  const german = message.german === true;
  const steamKey = message.steamKey === true;
  const key = JSON.stringify([title, appId, storePath, german, steamKey]);
  const existing = cache.get(key);
  if (existing) return existing;
  if (cache.size >= 100) cache.delete(cache.keys().next().value);
  const pending = lookup(title, appId, storePath, german, steamKey).then(result => {
    if (!result.game && cache.get(key) === pending) cache.delete(key);
    return result;
  });
  cache.set(key, pending);
  return pending;
});
