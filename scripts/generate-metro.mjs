import fs from "node:fs";
import path from "node:path";

const USERNAME = process.env.GH_USERNAME || "shishir786";
const TOKEN = process.env.GITHUB_TOKEN;
const OUT_DIR = path.resolve("assets");

// Fallback order if pinnedItems is empty
const FEATURED_REPOS = [
  "dashboard-template-next",
  "flexytache-website",
  "employee-management-system-spring-boot",
  "EMS-frontend-Next-Js",
];

const EXCLUDED_REPOS = new Set(["Train-journy-view-using-open-gl"]);

const TOOLKIT = [
  { group: "Languages", items: "TypeScript · JavaScript · Python · PHP · Java · C++ · C#" },
  { group: "Frameworks", items: "Next.js · NestJS · Express.js · Node.js · Spring Boot" },
  { group: "Frontend", items: "HTML5 · Tailwind CSS · Shadcn UI" },
  { group: "Databases", items: "PostgreSQL · MySQL · MongoDB · Oracle · MariaDB" },
  { group: "AI / Data", items: "PyTorch · TensorFlow · Pandas" },
  { group: "Systems", items: "Git · Linux · Docker · Arduino · MATLAB" },
];

const THEMES = {
  dark: {
    bg: "#0d1117",
    card: "#151b23",
    border: "#30363d",
    accent: "#3b82f6",
    text: "#e6edf3",
    muted: "#8b949e",
    track: "#21262d",
    pillBg: "#0d1117",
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
    pillBg: "#ffffff",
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
  "Jupyter Notebook": "#da5b0b",
};

const esc = (s = "") =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");

const truncate = (s = "", max = 64) =>
  s.length > max ? s.slice(0, max - 1).trimEnd() + "…" : s;

async function fetchAvatarBase64(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) return "";
    const buf = Buffer.from(await res.arrayBuffer());
    const type = res.headers.get("content-type") || "image/png";
    return `data:${type};base64,${buf.toString("base64")}`;
  } catch {
    return "";
  }
}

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
  if (!res.ok) {
    throw new Error(`GitHub GraphQL error ${res.status}: ${await res.text()}`);
  }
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
        pinnedItems(first: 6, types: [REPOSITORY]) {
          nodes {
            ... on Repository {
              name
              description
              url
              isPrivate
              stargazerCount
              forkCount
              owner { login }
              primaryLanguage { name color }
            }
          }
        }
        repositories(first: 100, ownerAffiliations: [OWNER, COLLABORATOR], orderBy: { field: UPDATED_AT, direction: DESC }) {
          totalCount
          nodes {
            name
            description
            url
            isPrivate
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
  const pinnedRepos = (user.pinnedItems?.nodes || []).filter((r) => r && r.name);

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

  const recentWeeks =
    user.contributionsCollection.contributionCalendar.weeks.slice(-26);

  return {
    user,
    repos,
    pinnedRepos,
    totalStars,
    topLangs,
    recentWeeks,
    totalContributions:
      user.contributionsCollection.contributionCalendar.totalContributions,
    currentStreak,
    longestStreak,
  };
}

function renderMetroMap(d, t, avatarDataUri = "") {
  const w = 960;
  const h = 470;
  const cx = w / 2;
  const cy = 262;

  const leftLines = d.topLangs.slice(0, 4);
  const rightProjects = (
    d.pinnedRepos.length ? d.pinnedRepos : d.repos
  ).slice(0, 4);

  const leftYs = [148, 224, 304, 384];
  const rightYs = [148, 224, 304, 384];

  const shortLang = (name = "") =>
    name === "Jupyter Notebook" ? "JUPYTER" : truncate(name.toUpperCase(), 14);

  let svg = "";

  leftLines.forEach((lang, i) => {
    const y = leftYs[i];
    const hubOffset = (i - 1.5) * 14;
    const dPath = `M 188 ${y} L 348 ${y} L 420 ${cy + hubOffset} L ${cx} ${cy}`;
    svg += `<path id="src-line-${i}" d="${dPath}" fill="none" stroke="${lang.color}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity="0.95"/>`;
    svg += `
      <g>
        <rect x="-12" y="-5" width="24" height="10" rx="5" fill="#ffffff" stroke="${lang.color}" stroke-width="2.5"/>
        <animateMotion dur="9s" begin="${i * 2.2}s" repeatCount="indefinite" rotate="auto">
          <mpath href="#src-line-${i}"/>
        </animateMotion>
      </g>`;
    svg += `
      <rect x="28" y="${y - 15}" width="152" height="30" rx="15" fill="${lang.color}"/>
      <text x="104" y="${y + 4}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="11" font-weight="800" fill="#0d1117">${esc(shortLang(lang.name))}</text>`;
    svg += `
      <circle cx="282" cy="${y}" r="6" fill="${t.bg}" stroke="${lang.color}" stroke-width="3.5"/>
      <text x="282" y="${y - 13}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="11" font-weight="700" fill="${t.text}">${lang.pct}%</text>`;
  });

  rightProjects.forEach((repo, i) => {
    const y = rightYs[i];
    const color =
      repo.primaryLanguage?.color ||
      LANG_COLORS[repo.primaryLanguage?.name] ||
      t.lineColors[i % t.lineColors.length];
    const hubOffset = (i - 1.5) * 14;
    const dPath = `M ${cx} ${cy} L 540 ${cy + hubOffset} L 612 ${y} L 738 ${y}`;
    svg += `<path id="prj-line-${i}" d="${dPath}" fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity="0.95"/>`;
    svg += `
      <g>
        <rect x="-12" y="-5" width="24" height="10" rx="5" fill="#ffffff" stroke="${color}" stroke-width="2.5"/>
        <animateMotion dur="9s" begin="${i * 2.2 + 4.5}s" repeatCount="indefinite" rotate="auto">
          <mpath href="#prj-line-${i}"/>
        </animateMotion>
      </g>`;
    svg += `
      <rect x="746" y="${y - 15}" width="186" height="30" rx="15" fill="${t.card}" stroke="${color}" stroke-width="2"/>
      <text x="839" y="${y + 4}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="10.5" font-weight="700" fill="${t.text}">${esc(truncate(repo.name, 22))}</text>`;
    svg += `
      <circle cx="678" cy="${y}" r="6" fill="${t.bg}" stroke="${color}" stroke-width="3.5"/>`;
    if (repo.stargazerCount > 0) {
      svg += `<text x="678" y="${y - 13}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="10.5" fill="${t.muted}">★ ${repo.stargazerCount}</text>`;
    }
  });

  const avatarClip = avatarDataUri
    ? `<defs><clipPath id="hubAvatar"><circle cx="${cx}" cy="${cy}" r="38"/></clipPath></defs>
       <image href="${avatarDataUri}" x="${cx - 38}" y="${cy - 38}" width="76" height="76" clip-path="url(#hubAvatar)"/>`
    : `<text x="${cx}" y="${cy + 5}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="12" font-weight="700" fill="${t.text}">@${esc(d.user.login)}</text>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" rx="14" fill="${t.bg}" stroke="${t.border}" stroke-width="1"/>
  <text x="34" y="42" font-family="ui-monospace,monospace" font-size="12" font-weight="700" fill="#2ea043" letter-spacing="2">COMMIT METRO</text>
  <text x="34" y="74" font-family="system-ui,-apple-system,sans-serif" font-size="28" font-weight="800" fill="${t.text}">Source code lines → Pinned projects</text>
  <text x="34" y="104" font-family="ui-monospace,monospace" font-size="11" fill="${t.muted}">SOURCE CODE</text>
  <text x="926" y="104" text-anchor="end" font-family="ui-monospace,monospace" font-size="11" fill="${t.muted}">PINNED STATIONS</text>

  ${svg}

  <circle cx="${cx}" cy="${cy}" r="48" fill="none" stroke="#2ea043" stroke-width="2.5" opacity="0.55">
    <animate attributeName="r" values="43;58;43" dur="3.2s" repeatCount="indefinite"/>
    <animate attributeName="opacity" values="0.65;0.08;0.65" dur="3.2s" repeatCount="indefinite"/>
  </circle>
  <circle cx="${cx}" cy="${cy}" r="41" fill="${t.card}" stroke="#ffffff" stroke-width="3.5"/>
  ${avatarClip}

  <rect x="${cx - 58}" y="${cy + 48}" width="116" height="25" rx="12.5" fill="${t.pillBg}" stroke="${t.border}"/>
  <text x="${cx}" y="${cy + 65}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="12" font-weight="700" fill="${t.text}">@${esc(d.user.login)}</text>
</svg>`;
}

function renderAbout(d, t) {
  const w = 960;
  const h = 152;
  const name = d.user.name || d.user.login;
  const bio =
    d.user.bio ||
    "Full-stack & backend developer building reliable APIs and clean UIs.";
  const meta = [
    d.user.location || "Dhaka, Bangladesh",
    d.user.company ? d.user.company.replace(/^@/, "") : "Startup",
    `${d.user.followers.totalCount} followers`,
    `${d.user.repositories.totalCount} repos`,
    `★ ${d.totalStars} stars`,
  ].join(" · ");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" rx="12" fill="${t.card}" stroke="${t.border}" stroke-width="1"/>
  <circle cx="38" cy="34" r="11" fill="${t.accent}"/>
  <text x="38" y="38" text-anchor="middle" font-family="system-ui,sans-serif" font-size="12" font-weight="800" fill="#ffffff">M</text>
  <text x="58" y="38" font-family="system-ui,sans-serif" font-size="12" font-weight="600" fill="${t.muted}">Interchange</text>
  <text x="28" y="78" font-family="system-ui,-apple-system,sans-serif" font-size="26" font-weight="700" fill="${t.text}">${esc(name)}</text>
  <text x="28" y="106" font-family="system-ui,-apple-system,sans-serif" font-size="14" fill="${t.muted}">${esc(truncate(bio, 96))}</text>
  <text x="28" y="132" font-family="ui-monospace,monospace" font-size="12" fill="${t.muted}">${esc(meta)}</text>
</svg>`;
}

function renderCard(repo, index, t) {
  const w = 472;
  const h = 160;
  const lang = repo?.primaryLanguage?.name || "Code";
  const langColor =
    repo?.primaryLanguage?.color || LANG_COLORS[lang] || t.accent;
  const title = truncate(repo?.name || "Project", 36);
  const desc = repo?.description || "Pinned repository.";
  const line1 = desc.slice(0, 56);
  const line2 =
    desc.length > 56 ? truncate(desc.slice(56).trimStart(), 56) : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" rx="12" fill="${t.card}" stroke="${t.border}" stroke-width="1"/>
  <circle cx="30" cy="30" r="10" fill="${langColor}"/>
  <text x="30" y="34" text-anchor="middle" font-family="system-ui,sans-serif" font-size="11" font-weight="800" fill="#0d1117">M</text>
  <text x="48" y="34" font-family="system-ui,sans-serif" font-size="12" font-weight="600" fill="${t.muted}">Pinned 0${index + 1}</text>
  <rect x="${w - 118}" y="18" width="98" height="22" rx="11" fill="${t.track}"/>
  <text x="${w - 69}" y="33" text-anchor="middle" font-family="ui-monospace,monospace" font-size="10.5" font-weight="600" fill="${langColor}">${esc(truncate(lang, 12))}</text>
  <text x="24" y="72" font-family="system-ui,-apple-system,sans-serif" font-size="17" font-weight="700" fill="${t.text}">${esc(title)}</text>
  <text x="24" y="96" font-family="system-ui,-apple-system,sans-serif" font-size="12.5" fill="${t.muted}">${esc(line1)}</text>
  ${line2 ? `<text x="24" y="114" font-family="system-ui,-apple-system,sans-serif" font-size="12.5" fill="${t.muted}">${esc(line2)}</text>` : ""}
  <text x="24" y="140" font-family="ui-monospace,monospace" font-size="11.5" fill="${t.muted}">★ ${repo?.stargazerCount ?? 0}   ⑂ ${repo?.forkCount ?? 0}   ● ${esc(lang)}</text>
</svg>`;
}

function renderStack(d, t) {
  const w = 960;
  const rowH = 36;
  const h = 76 + d.topLangs.length * rowH;

  let rows = "";
  d.topLangs.forEach((l, i) => {
    const y = 68 + i * rowH;
    const barW = Math.max(12, Math.round((610 * l.pct) / 100));
    rows += `
    <circle cx="34" cy="${y + 6}" r="6" fill="${l.color}"/>
    <text x="52" y="${y + 10}" font-family="system-ui,sans-serif" font-size="13.5" font-weight="600" fill="${t.text}">${esc(l.name)}</text>
    <rect x="215" y="${y - 1}" width="610" height="12" rx="6" fill="${t.track}"/>
    <rect x="215" y="${y - 1}" width="${barW}" height="12" rx="6" fill="${l.color}"/>
    <text x="928" y="${y + 10}" text-anchor="end" font-family="ui-monospace,monospace" font-size="12.5" fill="${t.muted}">${l.pct}%</text>`;
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" rx="12" fill="${t.card}" stroke="${t.border}" stroke-width="1"/>
  <circle cx="34" cy="30" r="10" fill="${t.accent}"/>
  <text x="34" y="34" text-anchor="middle" font-family="system-ui,sans-serif" font-size="11" font-weight="800" fill="#ffffff">M</text>
  <text x="52" y="34" font-family="system-ui,sans-serif" font-size="12.5" font-weight="600" fill="${t.muted}">Lines</text>
  ${rows}
</svg>`;
}

function renderToolkit(t) {
  const w = 960;
  const rowH = 42;
  const h = 76 + TOOLKIT.length * rowH;

  let rows = "";
  TOOLKIT.forEach((entry, i) => {
    const y = 70 + i * rowH;
    const color = t.lineColors[i % t.lineColors.length];
    rows += `
    <rect x="28" y="${y - 14}" width="126" height="26" rx="13" fill="${t.track}" stroke="${color}" stroke-width="1.5"/>
    <text x="91" y="${y + 3}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="11" font-weight="700" fill="${color}">${esc(entry.group.toUpperCase())}</text>
    <text x="174" y="${y + 4}" font-family="ui-monospace,monospace" font-size="12.5" fill="${t.text}">${esc(entry.items)}</text>`;
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" rx="12" fill="${t.card}" stroke="${t.border}" stroke-width="1"/>
  <circle cx="34" cy="30" r="10" fill="#2ea043"/>
  <text x="34" y="34" text-anchor="middle" font-family="system-ui,sans-serif" font-size="11" font-weight="800" fill="#ffffff">T</text>
  <text x="52" y="34" font-family="system-ui,sans-serif" font-size="12.5" font-weight="600" fill="${t.muted}">Platform Toolkit</text>
  ${rows}
</svg>`;
}

function renderPrinciples(t) {
  const w = 960;
  const h = 236;
  const rows = [
    ["Role", "Backend / Full-Stack Engineer · Startup"],
    ["Education", "B.Sc. in Computer Science & Engineering · AIUB"],
    ["Location", "Dhaka, Bangladesh"],
    ["Email", "abdullahshishir786@gmail.com"],
    ["Learning", "Backend Engineering · DevOps · Data Analysis"],
    ["Fun Fact", "I am not funny 😉"],
  ];

  const rowsSvg = rows
    .map(([k, v], i) => {
      const y = 74 + i * 26;
      return `
      <text x="28" y="${y}" font-family="ui-monospace,monospace" font-size="12" font-weight="700" fill="${t.accent}">${esc(k)}</text>
      <text x="148" y="${y}" font-family="ui-monospace,monospace" font-size="12.5" fill="${t.text}">${esc(v)}</text>`;
    })
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" rx="12" fill="${t.card}" stroke="${t.border}" stroke-width="1"/>
  <circle cx="34" cy="30" r="10" fill="${t.accent}"/>
  <text x="34" y="34" text-anchor="middle" font-family="system-ui,sans-serif" font-size="11" font-weight="800" fill="#ffffff">O</text>
  <text x="52" y="34" font-family="system-ui,sans-serif" font-size="12.5" font-weight="600" fill="${t.muted}">Operating Principles</text>
  ${rowsSvg}
</svg>`;
}

function renderLog(d, t) {
  const w = 960;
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

  const sx = 600;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" rx="12" fill="${t.card}" stroke="${t.border}" stroke-width="1"/>
  <circle cx="34" cy="30" r="10" fill="${t.accent}"/>
  <text x="34" y="34" text-anchor="middle" font-family="system-ui,sans-serif" font-size="11" font-weight="800" fill="#ffffff">M</text>
  <text x="52" y="34" font-family="system-ui,sans-serif" font-size="12.5" font-weight="600" fill="${t.muted}">Timetable · 26 weeks</text>
  ${grid}
  <text x="${sx}" y="76" font-family="ui-monospace,monospace" font-size="11" fill="${t.muted}">RUNNING FOR</text>
  <text x="${sx}" y="98" font-family="system-ui,sans-serif" font-size="20" font-weight="700" fill="${t.text}">${d.currentStreak} days</text>
  <text x="${sx}" y="124" font-family="ui-monospace,monospace" font-size="11" fill="${t.muted}">LONGEST SERVICE</text>
  <text x="${sx}" y="146" font-family="system-ui,sans-serif" font-size="20" font-weight="700" fill="${t.text}">${d.longestStreak} days</text>
  <text x="${sx + 185}" y="76" font-family="ui-monospace,monospace" font-size="11" fill="${t.muted}">TRIPS THIS YEAR</text>
  <text x="${sx + 185}" y="98" font-family="system-ui,sans-serif" font-size="20" font-weight="700" fill="${t.text}">${d.totalContributions.toLocaleString("en-US")}</text>
</svg>`;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const data = await fetchData();
  const avatarDataUri = await fetchAvatarBase64(
    `https://github.com/${USERNAME}.png?size=160`
  );

  const repoByName = new Map(data.repos.map((r) => [r.name, r]));
  const cards =
    data.pinnedRepos.length >= 4
      ? data.pinnedRepos.slice(0, 4)
      : [
          ...data.pinnedRepos,
          ...FEATURED_REPOS.map((name) => repoByName.get(name)).filter(Boolean),
        ]
          .filter(
            (repo, idx, arr) =>
              repo && arr.findIndex((x) => x.name === repo.name) === idx
          )
          .slice(0, 4);

  for (const [mode, theme] of Object.entries(THEMES)) {
    fs.writeFileSync(
      path.join(OUT_DIR, `metro-map-${mode}.svg`),
      renderMetroMap(data, theme, avatarDataUri)
    );
    fs.writeFileSync(
      path.join(OUT_DIR, `metro-about-${mode}.svg`),
      renderAbout(data, theme)
    );
    fs.writeFileSync(
      path.join(OUT_DIR, `metro-stack-${mode}.svg`),
      renderStack(data, theme)
    );
    fs.writeFileSync(
      path.join(OUT_DIR, `metro-toolkit-${mode}.svg`),
      renderToolkit(theme)
    );
    fs.writeFileSync(
      path.join(OUT_DIR, `metro-principles-${mode}.svg`),
      renderPrinciples(theme)
    );
    fs.writeFileSync(
      path.join(OUT_DIR, `metro-log-${mode}.svg`),
      renderLog(data, theme)
    );
    cards.forEach((repo, i) => {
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