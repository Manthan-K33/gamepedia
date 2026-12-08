// Enriches every game in the catalog with wiki-style detail:
//   - Steam store media: screenshots, trailer (HLS), system requirements,
//     languages, long description sections, achievement/recommendation counts
//   - Wikipedia intro: overview text + link, used for story/setting context
//
//   node scripts/enrich-games.cjs                 # every game missing data
//   node scripts/enrich-games.cjs --redo          # re-fetch everything
//   node scripts/enrich-games.cjs --slug=balatro  # one game
//   node scripts/enrich-games.cjs --limit=5       # first five
//   node scripts/enrich-games.cjs --skip-wiki     # Steam only
//
// The catalog is written after each game, so an interrupted run keeps its work.

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const CATALOG_PATH = path.join(ROOT, 'src', 'data', 'catalog.json');
const STORE_IDS_PATH = path.join(__dirname, 'store-ids.json');
const MEDIA_PINS_PATH = path.join(__dirname, 'media-pins.json');
const WIKI_OVERRIDES_PATH = path.join(__dirname, 'wiki-overrides.json');

const args = process.argv.slice(2);
const argValue = (name) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : null;
};
const REDO = args.includes('--redo');
const SKIP_WIKI = args.includes('--skip-wiki');
const SKIP_MEDIA = args.includes('--skip-media');
const ONLY_SLUG = argValue('slug');
const LIMIT = Number(argValue('limit') || 0);

const UA =
  'GamePedia/1.0 (game library enrichment; +https://gamepedia-2q9.pages.dev)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
const storeIds = JSON.parse(fs.readFileSync(STORE_IDS_PATH, 'utf8'));
const mediaPins = fs.existsSync(MEDIA_PINS_PATH)
  ? JSON.parse(fs.readFileSync(MEDIA_PINS_PATH, 'utf8'))
  : {};
const wikiOverrides = fs.existsSync(WIKI_OVERRIDES_PATH)
  ? JSON.parse(fs.readFileSync(WIKI_OVERRIDES_PATH, 'utf8'))
  : {};

async function getJson(url, attempt = 0) {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, 'Accept-Language': 'en' },
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (error) {
    if (attempt < 2) {
      await sleep(1200 * (attempt + 1));
      return getJson(url, attempt + 1);
    }
    throw error;
  }
}

function decodeEntities(value) {
  return value
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

// Steam returns store HTML. Keep the words, drop the media blocks and tags.
function steamHtmlToText(html) {
  if (!html) return '';
  const text = decodeEntities(
    String(html)
      .replace(/<video[\s\S]*?<\/video>/gi, '')
      .replace(/<img[^>]*>/gi, '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<li[^>]*>/gi, '\n• ')
      .replace(/<\/(p|div|ul|ol|h[1-6])>/gi, '\n\n')
      .replace(/<h[1-6][^>]*>/gi, '\n\n## ')
      .replace(/<[^>]+>/g, '')
  );
  return text
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Wikipedia's parser output can include the section's table of contents,
// image captions, hatnotes and reference lists. Drop a whole <div> block,
// counting nested divs so the walk stops at the matching close tag.
function removeDivBlocks(html, startRe) {
  let result = html;
  for (let guard = 0; guard < 50; guard++) {
    const start = result.search(startRe);
    if (start === -1) return result;
    const tagRe = /<\/?div\b[^>]*>/gi;
    tagRe.lastIndex = start;
    let depth = 0;
    let end = -1;
    let match;
    while ((match = tagRe.exec(result))) {
      depth += match[0][1] === '/' ? -1 : 1;
      if (depth === 0) {
        end = tagRe.lastIndex;
        break;
      }
    }
    if (end === -1) return result;
    result = result.slice(0, start) + result.slice(end);
  }
  return result;
}

function toSections(text, maxSections = 6, maxChars = 5200) {
  const blocks = text.split(/\n##\s+/).map((chunk, index) => {
    const lines = chunk.trim().split('\n');
    if (index === 0 && !/^\s*##/.test(chunk)) {
      return { heading: 'Overview', body: chunk.trim() };
    }
    const heading = (lines.shift() || 'Overview').trim().replace(/\s*:$/, '');
    return { heading, body: lines.join('\n').trim() };
  });

  const sections = [];
  let used = 0;
  for (const block of blocks) {
    const body = block.body.replace(/\n{2,}/g, '\n\n').trim();
    if (body.length < 40) continue;
    if (used + body.length > maxChars) {
      const room = maxChars - used;
      if (room < 200) break;
      sections.push({ heading: block.heading, body: trimAtSentence(body, room) });
      break;
    }
    sections.push({ heading: block.heading, body: trimAtSentence(body, 1900) });
    used += body.length;
    if (sections.length >= maxSections) break;
  }
  return sections;
}

function trimAtSentence(text, max) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('.\n'));
  if (end > max * 0.55) return cut.slice(0, end + 1).trim();
  return `${cut.trimEnd()}…`;
}

function parseRequirements(html) {
  const text = steamHtmlToText(html);
  if (!text) return null;
  return text
    .replace(/^\s*(Minimum|Recommended):?\s*\n?/i, '')
    .split('\n')
    .map((line) => line.replace(/^•\s*/, '').trim())
    .filter(Boolean)
    .join('\n');
}

function parseLanguages(html) {
  if (!html) return [];
  const text = decodeEntities(
    String(html)
      .replace(/<br\s*\/?>/gi, ', ')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/languages? with full audio support/gi, '')
    .replace(/\*+/g, '');
  return [
    ...new Set(
      text
        .split(',')
        .map((lang) => lang.replace(/[.;]+$/, '').trim())
        .filter((lang) => lang.length > 1 && lang.length < 60)
    ),
  ];
}

async function fetchSteam(appId) {
  // cc=us matters: without a country Steam omits price and, for some apps,
  // returns success=false or an empty About section.
  const url = `https://store.steampowered.com/api/appdetails?appids=${appId}&cc=us&l=english`;
  const payload = await getJson(url);
  const entry = payload[String(appId)];
  if (!entry || !entry.success || !entry.data) return null;
  const d = entry.data;

  const screenshots = (d.screenshots || [])
    .slice(0, 8)
    .map((shot) => ({ thumb: shot.path_thumbnail, full: shot.path_full }));

  const movies = [...(d.movies || [])]
    .sort((a, b) => Number(Boolean(b.highlight)) - Number(Boolean(a.highlight)))
    .slice(0, 2)
    .map((movie) => ({
      name: movie.name || 'Official trailer',
      poster: movie.thumbnail || '',
      hls: movie.hls_h264 || '',
      dash: movie.dash_h264 || '',
    }))
    .filter((movie) => movie.hls || movie.dash);

  const minimum = parseRequirements(d.pc_requirements?.minimum);
  const recommended = parseRequirements(d.pc_requirements?.recommended);
  const requirements =
    minimum || recommended ? { minimum: minimum || '', recommended: recommended || null } : null;

  const aboutSections = toSections(steamHtmlToText(d.about_the_game || ''));
  const sections =
    aboutSections.length > 0
      ? aboutSections
      : toSections(steamHtmlToText(d.detailed_description || ''));

  return {
    steam_app_id: Number(appId),
    screenshots,
    videos: movies,
    requirements,
    languages: parseLanguages(d.supported_languages),
    description_sections: sections,
    recommendations: d.recommendations?.total ?? null,
    achievements: d.achievements?.total ?? null,
  };
}

function normalize(value) {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const WIKI_API = 'https://en.wikipedia.org/w/api.php';

function scoreHit(hit, title, year) {
  const wanted = normalize(title);
  const found = normalize(hit.title);
  let score = 0;
  if (found === wanted) score += 12;
  else if (found.startsWith(wanted)) score += 6;
  else if (found.includes(wanted)) score += 3;
  const snippet = hit.snippet || '';
  if (/video game|computer game|game/i.test(snippet)) score += 2;
  if (year && snippet.includes(String(year))) score += 4;
  return score;
}

async function fetchWikiGameplay(pageTitle) {
  try {
    const sections = await getJson(
      `${WIKI_API}?action=parse&format=json&prop=sections&page=` + encodeURIComponent(pageTitle)
    );
    const list = sections?.parse?.sections ?? [];
    // Some articles describe play under "Game modes", "Features" or
    // "Contents" instead of a dedicated "Gameplay" heading.
    const headings = [/^gameplay$/i, /gameplay/i, /game modes/i, /features/i, /contents/i];
    let hit = null;
    for (const heading of headings) {
      hit = list.find((section) => heading.test((section.line || '').trim()));
      if (hit) break;
    }
    if (!hit) return null;
    const parsed = await getJson(
      `${WIKI_API}?action=parse&format=json&prop=text&disableeditsection=1&section=${hit.index}&page=` +
        encodeURIComponent(pageTitle)
    );
    const html = parsed?.parse?.text?.['*'];
    if (!html) return null;
    let cleaned = removeDivBlocks(html, /<div[^>]*\bid="toc"/i);
    cleaned = removeDivBlocks(cleaned, /<div[^>]*class="[^"]*thumbcaption/i);
    cleaned = removeDivBlocks(cleaned, /<div[^>]*class="[^"]*hatnote/i);
    cleaned = removeDivBlocks(cleaned, /<div[^>]*class="[^"]*(reflist|refbegin)/i);
    cleaned = cleaned
      .replace(/<figure[\s\S]*?<\/figure>/gi, '')
      .replace(/<table[\s\S]*?<\/table>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<sup[^>]*class="reference"[^>]*>[\s\S]*?<\/sup>/gi, '');
    const text = steamHtmlToText(cleaned)
      .replace(/\[\d+\]/g, '')
      .replace(/\[[a-z]\]/gi, '')
      .replace(/\[citation needed\]/gi, '')
      .replace(/\[edit\]/gi, '')
      .replace(/^##\s*Gameplay\s*\n+/i, '')
      .replace(/\n##\s*Gameplay\s*\n/i, '\n')
      .trim();
    return text.length > 200 ? trimAtSentence(text, 2400) : null;
  } catch {
    return null;
  }
}

async function wikiCandidates(titles, year) {
  const candidates = new Map();

  for (const title of titles) {
    const queries = [`intitle:"${title}"`];
    if (year) queries.push(`${title} ${year} video game`);
    queries.push(`${title} video game`);

    for (const query of queries) {
      let hits = [];
      try {
        const data = await getJson(
          `${WIKI_API}?action=query&list=search&format=json&srlimit=8&srsearch=` +
            encodeURIComponent(query)
        );
        hits = data?.query?.search ?? [];
      } catch {
        continue;
      }
      for (const hit of hits) {
        const score = scoreHit(hit, title, year);
        if (score <= 0) continue;
        const previous = candidates.get(hit.title);
        if (!previous || previous.score < score) {
          candidates.set(hit.title, { ...hit, score });
        }
      }
      await sleep(150);
      if ([...candidates.values()].some((candidate) => candidate.score >= 16)) break;
    }
  }

  return candidates;
}

function wikiFromSummary(summary) {
  return {
    title: summary.title,
    description: summary.description || null,
    url:
      summary.content_urls?.desktop?.page ||
      `https://en.wikipedia.org/wiki/${encodeURIComponent(summary.title)}`,
    extract: trimAtSentence(summary.extract, 1800),
  };
}

async function fetchWiki(game, { wantGameplay = false } = {}) {
  const year = game.release_date ? Number(String(game.release_date).slice(0, 4)) : null;
  let best = null;

  // Hand-picked articles win over search, which struggles with shared titles.
  const override = wikiOverrides[game.slug];
  if (override) {
    try {
      const summary = await getJson(
        'https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(override)
      );
      if (summary?.extract) best = { score: 99, wiki: wikiFromSummary(summary) };
    } catch {
      // fall back to search below
    }
  }

  if (!best) {
    const titles = [game.title.replace(/[™®]/g, '').trim()];
    const withoutSuffix = game.title
      .replace(
        /\s*[:(]?\s*(40th Anniversary|Anniversary|Definitive|Deluxe|Ultimate|Legendary|Gold|Complete|Enhanced|Remastered|Director'?s Cut|Game of the Year|Special)\b.*$/i,
        ''
      )
      .replace(/\s*-\s*Remastered$/i, '')
      .trim();
    if (withoutSuffix && withoutSuffix !== titles[0]) titles.push(withoutSuffix);

    const candidates = await wikiCandidates(titles, year);
    const ranked = [...candidates.values()].sort((a, b) => b.score - a.score).slice(0, 3);

    for (const hit of ranked) {
      try {
        const summary = await getJson(
          'https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(hit.title)
        );
        if (!summary?.extract) continue;
        let score = hit.score;
        if (year && summary.extract.includes(String(year))) score += 4;
        if (summary.description && /game/i.test(summary.description)) score += 3;
        if (!best || score > best.score) {
          best = { score, wiki: wikiFromSummary(summary) };
        }
        await sleep(200);
        if (best.score >= 18) break;
      } catch {
        // try the next candidate
      }
    }
  }

  if (!best || best.score < 8) return null;
  if (wantGameplay) {
    const gameplay = await fetchWikiGameplay(best.wiki.title);
    if (gameplay) best.wiki.gameplay = gameplay;
    await sleep(200);
  }
  return best.wiki;
}

function hasEnrichment(game) {
  return Boolean(
    (game.description_sections && game.description_sections.length) ||
      (game.screenshots && game.screenshots.length) ||
      game.wiki
  );
}

function persist() {
  fs.writeFileSync(CATALOG_PATH, `${JSON.stringify(catalog, null, 2)}\n`);
}

async function main() {
  const targets = catalog.games.filter((game) => {
    if (ONLY_SLUG) return game.slug === ONLY_SLUG;
    if (!REDO && hasEnrichment(game)) return false;
    return true;
  });
  const batch = LIMIT > 0 ? targets.slice(0, LIMIT) : targets;

  console.log(
    `${batch.length} of ${catalog.games.length} games need enrichment` +
      (SKIP_WIKI ? ' (Steam only)' : SKIP_MEDIA ? ' (Wikipedia only)' : '')
  );

  let mediaCount = 0;
  let wikiCount = 0;
  let failed = 0;

  for (let i = 0; i < batch.length; i++) {
  const game = batch[i];
  const label = `[${i + 1}/${batch.length}] ${game.slug}`;
  const steamId =
    mediaPins[game.slug]?.steam_app_id ??
    storeIds.steam?.[game.slug]?.id ??
    game.steam_app_id ??
    null;

  if (!SKIP_MEDIA && steamId) {
    try {
      const media = await fetchSteam(steamId);
      if (media) {
        Object.assign(game, media);
        mediaCount += 1;
      }
      console.log(
        `${label} | steam: ${media ? `${media.screenshots.length} shots, ${media.videos.length} videos` : 'no data'}`
      );
    } catch (error) {
      failed += 1;
      console.log(`${label} | steam failed: ${error.message}`);
    }
    await sleep(800);
  }

  if (!SKIP_WIKI) {
    try {
      const wiki = await fetchWiki(game, { wantGameplay: true });
      if (wiki) {
        game.wiki = wiki;
        wikiCount += 1;
      }
      console.log(`${label} | wiki: ${wiki ? wiki.title : 'not found'}`);
    } catch (error) {
      failed += 1;
      console.log(`${label} | wiki failed: ${error.message}`);
    }
    await sleep(300);
  }

  // Store media for games Steam does not sell (Switch/Epic/Xbox exclusives).
  const extra = mediaPins[game.slug];
  if (!SKIP_MEDIA && extra?.screenshots?.length && !game.screenshots?.length) {
    game.screenshots = extra.screenshots;
  }
  // A few Steam pages describe the game only with images and video. Use the
  // hand-written fallback rather than leave the Gameplay section empty.
  if (
    !SKIP_MEDIA &&
    extra?.description_sections?.length &&
    !game.description_sections?.length
  ) {
    game.description_sections = extra.description_sections;
  }

    persist();
  }

  console.log(
    `\nDone. ${mediaCount} Steam entries, ${wikiCount} Wikipedia entries, ${failed} failures.`
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

