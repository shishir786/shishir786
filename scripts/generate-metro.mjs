import fs from "node:fs";
import path from "node:path";

const USERNAME = process.env.GH_USERNAME || "shishir786";
const TOKEN = process.env.GITHUB_TOKEN;
const OUT_DIR = path.resolve("assets");

// Customize your featured Station 01-04 repos (in order)
const FEATURED_REPOS = [
  "employee-management-system-Nest-Js",
  "dashboard-template-next",
  "employee-management-system-spring-boot",
  "EMS-frontend-Next-Js",
];

// Exclude repos from language bar calculation
const EXCLUDED_REPOS = new Set(["Train-journy-view-using-open-gl"]);

const THEMES = {
  dark: {
    bg: "#0d1117",
    card: "#151b23",
    border: "#30363d",
    accent: "#3b82f6",
    text: "#e6edf3",
    muted: "#8b949e",
    track: "#21262d",
    heat: ["#161b22", "#0e4429", "#006d32", "#26a641", "#39d353"],
    lineColors: ["#3b82f6", "#facc15", "#f97316", "#a855f7", "#14b8a6", "#ec4899"],
  },
  light: {
    bg: "#ffffff",
    card: "#f6f8fa",
    border: "#d0d7de",
    accent: "#0969da",
    text: "#1f2328",
    muted: "#59636e",
    track: "#eaeef2",
    heat: ["#ebedf0", "#9be9a8", "#40c463", "#30a14e", "#216e39"],
    lineColors: ["#0969da", "#d97706", "#ea580c", "#7e22ce", "#0d9488", "#db2777"],
  },
};

const LANG_COLORS = {
  TypeScript: "#3178c6",
  JavaScript: "#f1e05a",
  Python: "#3572a5",
  Java: "#b07219",
  PHP: "#4f5d95",
  "C++": "#f34b7d",
  C: "#555555",
  "C#": "#178600",
  HTML: "#e34c26",
  CSS: "#563d7c",
};

const esc = (s = "") =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");

const truncate = (s = "", max = 72) => (s.length > max ? s.slice(0, max - 1).trimEnd() + "…" : s);

async function ghGraphQL(query, variables = {}) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${TOKEN}`,
      "User-Agent": "commit-metro-generator",
    },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`GitHub GraphQL error ${res.status}: ${await res.text()}`);
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data;
}

async function fetchData() {
  if (!TOKEN) throw new Error("Missing GITHUB_TOKEN environment variable.");

  const data = await ghGraphQL(
    `
    query($login: String!) {
      user(login: $login) {
        name
        login
        bio
        location
        company
        followers { totalCount }
        repositories(first: 100, ownerAffiliations: OWNER, isFork: false, orderBy: { field: UPDATED_AT, direction: DESC }) {
          totalCount
          nodes {
            name
            description
            url
            stargazerCount
            forkCount
            primaryLanguage { name color }
            languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
              edges {
                size
                node { name color }
              }
            }
          }
        }
        contributionsCollection {
          contributionCalendar {
            totalContributions
            weeks {
              contributionDays {
                date
                contributionCount
              }
            }
          }
        }
      }
    }
    `,
    { login: USERNAME }
  );

  const user = data.user;
  const repos = user.repositories.nodes;

  // Aggregate stars & languages (excluding specified repos)
  let totalStars = 0;
  const langBytes = new Map();
  const langColors = new Map();

  for (const r of repos) {
    totalStars += r.stargazerCount;
    if (EXCLUDED_REPOS.has(r.name)) continue;
    for (const edge of r.languages.edges) {
      const name = edge.node.name;
      langBytes.set(name, (langBytes.get(name) || 0) + edge.size);
      if (edge.node.color) langColors.set(name, edge.node.color);
    }
  }

  const totalBytes = [...langBytes.values()].reduce((a, b) => a + b, 0) || 1;
  const topLangs = [...langBytes.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, bytes]) => ({
      name,
      pct: Math.max(1, Math.round((bytes / totalBytes) * 100)),
      color: langColors.get(name) || LANG_COLORS[name] || "#6e7681",
    }));

  // Compute streaks from contribution calendar
  const allDays = user.contributionsCollection.contributionCalendar.weeks.flatMap(
    (w) => w.contributionDays
  );
  let longestStreak = 0;
  let tempStreak = 0;
  for (const d of allDays) {
    if (d.contributionCount > 0) {
      tempStreak++;
      if (tempStreak > longestStreak) longestStreak = tempStreak;
    } else {
      tempStreak = 0;
    }
  }
  let currentStreak = 0;
  for (let i = allDays.length - 1; i >= 0; i--) {
    if (allDays[i].contributionCount > 0) currentStreak++;
    else if (i < allDays.length - 1) break;
  }

  const recentWeeks = user.contributionsCollection.contributionCalendar.weeks.slice(-26);

  return {
    user,
    repos,
    totalStars,
    topLangs,
    recentWeeks,
    totalContributions: user.contributionsCollection.contributionCalendar.totalContributions,
    currentStreak,
    longestStreak,
  };
}

function renderMetroMap(d, t) {
  const w = 900;
  const h = 360;
  const cx = w / 2;
  const cy = 205;

  // Group repos by primary language
  const groups = new Map();
  for (const r of d.repos) {
    const lang = r.primaryLanguage?.name;
    if (!lang) continue;
    if (!groups.has(lang)) groups.set(lang, []);
    groups.get(lang).push(r.name);
  }
  const lines = [...groups.entries()]
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 4);

  const anchors = [
    { x1: cx - 320, y1: 110, x2: cx - 90, y2: cy - 35, labelX: 46, labelY: 110 },
    { x1: cx + 90, y1: cy - 35, x2: cx + 320, y2: 110, labelX: w - 166, labelY: 110 },
    { x1: cx - 320, y1: 295, x2: cx - 90, y2: cy + 35, labelX: 46, labelY: 295 },
    { x1: cx + 90, y1: cy + 35, x2: cx + 320, y2: 295, labelX: w - 166, labelY: 295 },
  ];

  let linesSvg = "";
  lines.forEach(([lang, repoNames], idx) => {
    const a = anchors[idx];
    const color = LANG_COLORS[lang] || t.lineColors[idx % t.lineColors.length];
    const stops = repoNames.slice(0, 3);
    linesSvg += `<path d="M ${a.x1} ${a.y1} L ${a.x2} ${a.y2} L ${cx} ${cy}" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity="0.9"/>`;
    linesSvg += `<rect x="${a.labelX}" y="${a.labelY - 12}" width="120" height="24" rx="12" fill="${color}"/>`;
    linesSvg += `<text x="${a.labelX + 60}" y="${a.labelY + 4}" text-anchor="middle" font-family="system-ui,-apple-system,sans-serif" font-size="11" font-weight="700" fill="#0d1117">${esc(lang.toUpperCase())}</text>`;

    stops.forEach((name, sIdx) => {
      const ratio = (sIdx + 1) / (stops.length + 1);
      const sx = a.x1 + (a.x2 - a.x1) * ratio;
      const sy = a.y1 + (a.y2 - a.y1) * ratio;
      const label = truncate(name, 20);
      linesSvg += `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="5" fill="${t.bg}" stroke="${color}" stroke-width="3"/>`;
      linesSvg += `<text x="${sx.toFixed(1)}" y="${(sy - 12).toFixed(1)}" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,monospace" font-size="10" fill="${t.text}">${esc(label)}</text>`;
    });
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" rx="12" fill="${t.bg}" stroke="${t.border}" stroke-width="1"/>
  <text x="28" y="34" font-family="ui-monospace,SFMono-Regular,monospace" font-size="11" font-weight="700" fill="#2ea043" letter-spacing="1.5">COMMIT METRO</text>
  <text x="28" y="60" font-family="system-ui,-apple-system,sans-serif" font-size="22" font-weight="700" fill="${t.text}">Every line is a language, every stop a project</text>
  ${linesSvg}
  <circle cx="${cx}" cy="${cy}" r="34" fill="${t.card}" stroke="${t.accent}" stroke-width="4"/>
  <text x="${cx}" y="${cy + 5}" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,monospace" font-size="12" font-weight="700" fill="${t.text}">@${esc(d.user.login)}</text>
</svg>`;
}

function renderAbout(d, t) {
  const w = 900;
  const h = 152;
  const name = d.user.name || d.user.login;
  const bio = d.user.bio || "Full-stack & backend developer building reliable APIs and clean UIs.";
  const meta = [
    d.user.location || "Dhaka, Bangladesh",
    d.user.company ? d.user.company.replace(/^@/, "") : "Startup",
    `${d.user.followers.totalCount} followers`,
    `${d.user.repositories.totalCount} repositories`,
    `★ ${d.totalStars} stars`,
  ].join(" · ");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" rx="12" fill="${t.card}" stroke="${t.border}" stroke-width="1"/>
  <rect x="0" y="0" width="${w}" height="4" rx="2" fill="${t.accent}"/>
  <circle cx="38" cy="34" r="11" fill="${t.accent}"/>
  <text x="38" y="38" text-anchor="middle" font-family="system-ui,sans-serif" font-size="12" font-weight="800" fill="#ffffff">M</text>
  <text x="58" y="38" font-family="system-ui,sans-serif" font-size="12" font-weight="600" fill="${t.muted}">Interchange</text>
  <text x="28" y="78" font-family="system-ui,-apple-system,sans-serif" font-size="26" font-weight="700" fill="${t.text}">${esc(name)}</text>
  <text x="28" y="106" font-family="system-ui,-apple-system,sans-serif" font-size="14" fill="${t.muted}">${esc(truncate(bio, 90))}</text>
  <text x="28" y="132" font-family="ui-monospace,SFMono-Regular,monospace" font-size="12" fill="${t.muted}">${esc(meta)}</text>
</svg>`;
}

function renderCard(repo, index, t) {
  const w = 442;
  const h = 160;
  const lang = repo?.primaryLanguage?.name || "Code";
  const langColor = repo?.primaryLanguage?.color || LANG_COLORS[lang] || t.accent;
  const title = truncate(repo?.name || "Project", 34);
  const desc = repo?.description || "A project in progress.";
  const line1 = desc.slice(0, 52);
  const line2 = desc.length > 52 ? truncate(desc.slice(52).trimStart(), 52) : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" rx="12" fill="${t.card}" stroke="${t.border}" stroke-width="1"/>
  <rect x="0" y="0" width="${w}" height="4" rx="2" fill="${langColor}"/>
  <circle cx="30" cy="30" r="10" fill="${t.accent}"/>
  <text x="30" y="34" text-anchor="middle" font-family="system-ui,sans-serif" font-size="11" font-weight="800" fill="#ffffff">M</text>
  <text x="48" y="34" font-family="system-ui,sans-serif" font-size="12" font-weight="600" fill="${t.muted}">Station 0${index + 1}</text>
  <rect x="${w - 110}" y="18" width="90" height="22" rx="11" fill="${t.track}"/>
  <text x="${w - 65}" y="33" text-anchor="middle" font-family="ui-monospace,monospace" font-size="11" font-weight="600" fill="${langColor}">${esc(lang)}</text>
  <text x="24" y="72" font-family="system-ui,-apple-system,sans-serif" font-size="17" font-weight="700" fill="${t.text}">${esc(title)}</text>
  <text x="24" y="96" font-family="system-ui,-apple-system,sans-serif" font-size="12.5" fill="${t.muted}">${esc(line1)}</text>
  ${line2 ? `<text x="24" y="114" font-family="system-ui,-apple-system,sans-serif" font-size="12.5" fill="${t.muted}">${esc(line2)}</text>` : ""}
  <text x="24" y="140" font-family="ui-monospace,SFMono-Regular,monospace" font-size="11.5" fill="${t.muted}">★ ${repo?.stargazerCount ?? 0}   ⑂ ${repo?.forkCount ?? 0}   ● ${esc(lang)}</text>
</svg>`;
}

function renderStack(d, t) {
  const w = 900;
  const rowH = 34;
  const h = 76 + d.topLangs.length * rowH;

  let rows = "";
  d.topLangs.forEach((l, i) => {
    const y = 66 + i * rowH;
    const barW = Math.max(10, Math.round((560 * l.pct) / 100));
    rows += `
    <circle cx="34" cy="${y + 6}" r="6" fill="${l.color}"/>
    <text x="50" y="${y + 10}" font-family="system-ui,sans-serif" font-size="13" font-weight="600" fill="${t.text}">${esc(l.name)}</text>
    <rect x="200" y="${y - 1}" width="560" height="12" rx="6" fill="${t.track}"/>
    <rect x="200" y="${y - 1}" width="${barW}" height="12" rx="6" fill="${l.color}"/>
    <text x="868" y="${y + 10}" text-anchor="end" font-family="ui-monospace,monospace" font-size="12" fill="${t.muted}">${l.pct}%</text>`;
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" rx="12" fill="${t.card}" stroke="${t.border}" stroke-width="1"/>
  <rect x="0" y="0" width="${w}" height="4" rx="2" fill="${t.accent}"/>
  <circle cx="34" cy="30" r="10" fill="${t.accent}"/>
  <text x="34" y="34" text-anchor="middle" font-family="system-ui,sans-serif" font-size="11" font-weight="800" fill="#ffffff">M</text>
  <text x="52" y="34" font-family="system-ui,sans-serif" font-size="12" font-weight="600" fill="${t.muted}">Lines</text>
  ${rows}
</svg>`;
}

function renderLog(d, t) {
  const w = 900;
  const h = 190;
  const cell = 14;
  const gap = 4;
  const ox = 28;
  const oy = 60;

  let grid = "";
  d.recentWeeks.forEach((week, wi) => {
    week.contributionDays.forEach((day, di) => {
      const c = day.contributionCount;
      const lvl = c === 0 ? 0 : c < 3 ? 1 : c < 6 ? 2 : c < 12 ? 3 : 4;
      grid += `<rect x="${ox + wi * (cell + gap)}" y="${oy + di * (cell + gap)}" width="${cell}" height="${cell}" rx="3" fill="${t.heat[lvl]}"/>`;
    });
  });

  const sx = 560;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" rx="12" fill="${t.card}" stroke="${t.border}" stroke-width="1"/>
  <rect x="0" y="0" width="${w}" height="4" rx="2" fill="${t.accent}"/>
  <circle cx="34" cy="30" r="10" fill="${t.accent}"/>
  <text x="34" y="34" text-anchor="middle" font-family="system-ui,sans-serif" font-size="11" font-weight="800" fill="#ffffff">M</text>
  <text x="52" y="34" font-family="system-ui,sans-serif" font-size="12" font-weight="600" fill="${t.muted}">Timetable · 26 weeks</text>
  ${grid}
  <text x="${sx}" y="76" font-family="ui-monospace,monospace" font-size="11" fill="${t.muted}">RUNNING FOR</text>
  <text x="${sx}" y="98" font-family="system-ui,sans-serif" font-size="20" font-weight="700" fill="${t.text}">${d.currentStreak} days</text>
  <text x="${sx}" y="124" font-family="ui-monospace,monospace" font-size="11" fill="${t.muted}">LONGEST SERVICE</text>
  <text x="${sx}" y="146" font-family="system-ui,sans-serif" font-size="20" font-weight="700" fill="${t.text}">${d.longestStreak} days</text>
  <text x="${sx + 180}" y="76" font-family="ui-monospace,monospace" font-size="11" fill="${t.muted}">TRIPS THIS YEAR</text>
  <text x="${sx + 180}" y="98" font-family="system-ui,sans-serif" font-size="20" font-weight="700" fill="${t.text}">${d.totalContributions.toLocaleString("en-US")}</text>
</svg>`;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const data = await fetchData();

  const repoByName = new Map(data.repos.map((r) => [r.name, r]));
  const featured = FEATURED_REPOS.map((name) => repoByName.get(name)).filter(Boolean);
  while (featured.length < 4 && data.repos.length > featured.length) {
    const next = data.repos.find((r) => !featured.includes(r));
    if (!next) break;
    featured.push(next);
  }

  for (const [mode, theme] of Object.entries(THEMES)) {
    fs.writeFileSync(path.join(OUT_DIR, `metro-map-${mode}.svg`), renderMetroMap(data, theme));
    fs.writeFileSync(path.join(OUT_DIR, `metro-about-${mode}.svg`), renderAbout(data, theme));
    fs.writeFileSync(path.join(OUT_DIR, `metro-stack-${mode}.svg`), renderStack(data, theme));
    fs.writeFileSync(path.join(OUT_DIR, `metro-log-${mode}.svg`), renderLog(data, theme));
    featured.slice(0, 4).forEach((repo, i) => {
      fs.writeFileSync(
        path.join(OUT_DIR, `metro-card-${i}-${mode}.svg`),
        renderCard(repo, i, theme)
      );
    });
  }

  console.log(`Generated Commit Metro SVGs in ${OUT_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});