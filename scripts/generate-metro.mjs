import fs from "node:fs";
import path from "node:path";

const USERNAME = process.env.GH_USERNAME || "shishir786";
const TOKEN = process.env.GITHUB_TOKEN;
const BRAND = process.env.METRO_BRAND || "SHISHIR METRO";
const MAX_MAP_LANGS = 6;
const OUT_DIR = path.resolve("assets");

// Fallback order if pinnedItems is empty
const FEATURED_REPOS = [
  "dashboard-template-next",
  "flexytache-website",
  "employee-management-system-spring-boot",
  "EMS-frontend-Next-Js",
];

const EXCLUDED_REPOS = new Set(["Train-journy-view-using-open-gl"]);
const EXCLUDED_LANGUAGES = new Set(["Jupyter Notebook"]);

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
  TypeScript: "#3b82f6",
  JavaScript: "#facc15",
  PHP: "#6366f1",
  Java: "#b4690e",
  "C#": "#9b4f96",
  Python: "#3572a5",
  "C++": "#f34b7d",
  C: "#555555",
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

const truncate = (s = "", max = 64) =>
  s.length > max ? s.slice(0, max - 1).trimEnd() + "…" : s;

function makeBadge(name = "") {
  if (name === "TypeScript") return "TS";
  if (name === "JavaScript") return "JS";
  if (name === "C#") return "CS";
  const clean = name.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  return clean.slice(0, 3) || "CODE";
}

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
      "User-Agent": "shishir-metro-generator",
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
              isFork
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
            isFork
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
  const repos = user.repositories.nodes.filter((r) => !r.isFork);
  const pinnedRepos = (user.pinnedItems?.nodes || []).filter(
    (r) => r && r.name && !r.isFork
  );

  let totalStars = 0;
  const langBytes = new Map();
  const langColors = new Map();

  for (const r of repos) {
    totalStars += r.stargazerCount;
    if (EXCLUDED_REPOS.has(r.name)) continue;
    for (const edge of r.languages.edges) {
      const name = edge.node.name;
      if (EXCLUDED_LANGUAGES.has(name)) continue;
      langBytes.set(name, (langBytes.get(name) || 0) + edge.size);
      if (edge.node.color && !LANG_COLORS[name]) {
        langColors.set(name, edge.node.color);
      }
    }
  }

  const totalBytes = [...langBytes.values()].reduce((a, b) => a + b, 0) || 1;
  const topLangs = [...langBytes.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, bytes]) => ({
      name,
      pct: Math.max(1, Math.round((bytes / totalBytes) * 100)),
      color: LANG_COLORS[name] || langColors.get(name) || "#6e7681",
    }));

  const allDays = user.contributionsCollection.contributionCalendar.weeks.flatMap(
    (w) => w.contributionDays
  );
  let longestStreak = 0;
  let tempStreak = 0;
  for (const day of allDays) {
    if (day.contributionCount > 0) {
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
  const w = 1160;
  const h = 650;
  const cx = w / 2;
  const cy = 358;

  const groups = new Map();
  for (const r of d.repos) {
    if (r.isFork || EXCLUDED_REPOS.has(r.name)) continue;
    const lang = r.primaryLanguage?.name;
    if (!lang || EXCLUDED_LANGUAGES.has(lang)) continue;
    if (!groups.has(lang)) groups.set(lang, []);
    groups.get(lang).push(r.name);
  }

  for (const pin of d.pinnedRepos) {
    if (pin.isFork || EXCLUDED_REPOS.has(pin.name)) continue;
    const lang = pin.primaryLanguage?.name;
    if (!lang || EXCLUDED_LANGUAGES.has(lang)) continue;
    const arr = groups.get(lang) || [];
    if (!arr.includes(pin.name)) arr.unshift(pin.name);
    groups.set(lang, arr);
  }

  const activeLangs = d.topLangs
    .filter((l) => !EXCLUDED_LANGUAGES.has(l.name))
    .slice(0, MAX_MAP_LANGS);

  const slots = [
    {
      pillX: 48,
      pillY: 130,
      yLeft: 146,
      xL1: 190,
      xL2: 416,
      elbowL: 500,
      hubY: cy - 42,
      elbowR: 660,
      xR2: 1112,
      yRight: 244,
      leftStops: [255, 365],
      rightStops: [770, 925, 1052],
      dur: "12s",
      begin: "0s",
    },
    {
      pillX: 96,
      pillY: 204,
      yLeft: 220,
      xL1: 238,
      xL2: 432,
      elbowL: 512,
      hubY: cy - 22,
      elbowR: 672,
      xR2: 1112,
      yRight: 164,
      leftStops: [345],
      rightStops: [895],
      dur: "13.2s",
      begin: "2.2s",
    },
    {
      pillX: 48,
      pillY: 280,
      yLeft: 296,
      xL1: 190,
      xL2: 422,
      elbowL: 504,
      hubY: cy - 4,
      elbowR: 664,
      xR2: 1112,
      yRight: 326,
      leftStops: [305],
      rightStops: [895],
      dur: "14s",
      begin: "4.6s",
    },
    {
      pillX: 48,
      pillY: 446,
      yLeft: 462,
      xL1: 190,
      xL2: 412,
      elbowL: 506,
      hubY: cy + 20,
      elbowR: 658,
      xR2: 1112,
      yRight: 434,
      leftStops: [265, 368],
      rightStops: [905],
      dur: "14.8s",
      begin: "7.1s",
    },
    {
      pillX: 96,
      pillY: 522,
      yLeft: 538,
      xL1: 238,
      xL2: 404,
      elbowL: 518,
      hubY: cy + 38,
      elbowR: 646,
      xR2: 1112,
      yRight: 528,
      leftStops: [338],
      rightStops: [895],
      dur: "15.6s",
      begin: "9.5s",
    },
    {
      pillX: 132,
      pillY: 590,
      yLeft: 606,
      xL1: 274,
      xL2: 392,
      elbowL: 528,
      hubY: cy + 52,
      elbowR: 632,
      xR2: 1112,
      yRight: 606,
      leftStops: [345],
      rightStops: [895],
      dur: "16.5s",
      begin: "12s",
    },
  ];

  let linesSvg = "";
  activeLangs.forEach((langObj, idx) => {
    const spec = slots[idx];
    if (!spec) return;
    const langName = langObj.name;
    const badge = makeBadge(langName);
    const reposForLang = [
      ...new Set([
        ...(groups.get(langName) || []),
        ...d.pinnedRepos.map((p) => p.name),
      ]),
    ];
    const color =
      langObj.color ||
      LANG_COLORS[langName] ||
      t.lineColors[idx % t.lineColors.length];

    const dPath =
      `M ${spec.xL1} ${spec.yLeft} L ${spec.xL2} ${spec.yLeft} ` +
      `L ${spec.elbowL} ${spec.hubY} L ${cx} ${cy} ` +
      `L ${spec.elbowR} ${spec.yRight} L ${spec.xR2} ${spec.yRight}`;

    linesSvg += `<path id="metro-track-${idx}" d="${dPath}" fill="none" stroke="${color}" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.95"/>`;

    linesSvg += `
      <g>
        <rect x="-15" y="-5.5" width="30" height="11" rx="5.5" fill="#ffffff" stroke="${color}" stroke-width="2.5"/>
        <animateMotion dur="${spec.dur}" begin="${spec.begin}" repeatCount="indefinite" rotate="auto">
          <mpath href="#metro-track-${idx}"/>
        </animateMotion>
      </g>`;

    linesSvg += `
      <rect x="${spec.pillX}" y="${spec.pillY}" width="142" height="32" rx="16" fill="${color}"/>
      <rect x="${spec.pillX + 9}" y="${spec.pillY + 6}" width="28" height="20" rx="4" fill="#0d1117" opacity="0.9"/>
      <text x="${spec.pillX + 23}" y="${spec.pillY + 20}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="9.5" font-weight="800" fill="${color}">${esc(badge)}</text>
      <text x="${spec.pillX + 91}" y="${spec.pillY + 20}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="11" font-weight="800" fill="#0d1117">${esc(truncate(langName.toUpperCase(), 11))}</text>`;

    spec.leftStops.forEach((sx, sIdx) => {
      const name = reposForLang[sIdx];
      if (!name) return;
      const above = sIdx % 2 === 0;
      linesSvg += `
        <circle cx="${sx}" cy="${spec.yLeft}" r="6.5" fill="#0d1117" stroke="${color}" stroke-width="3.2"/>
        <text x="${sx}" y="${above ? spec.yLeft - 15 : spec.yLeft + 24}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="10.5" font-weight="600" fill="${t.text}">${esc(truncate(name, 15))}</text>`;
    });

    const rightRepos = reposForLang.slice(spec.leftStops.length);
    spec.rightStops.forEach((sx, sIdx) => {
      const name = rightRepos[sIdx] || reposForLang[sIdx];
      if (!name) return;
      const above = sIdx % 2 === 0;
      linesSvg += `
        <circle cx="${sx}" cy="${spec.yRight}" r="6.5" fill="#0d1117" stroke="${color}" stroke-width="3.2"/>
        <text x="${sx}" y="${above ? spec.yRight - 15 : spec.yRight + 24}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="10.5" font-weight="600" fill="${t.text}">${esc(truncate(name, 18))}</text>`;
    });
  });

  const avatarClip = avatarDataUri
    ? `<defs><clipPath id="hubAvatar"><circle cx="${cx}" cy="${cy}" r="40"/></clipPath></defs>
       <image href="${avatarDataUri}" x="${cx - 40}" y="${cy - 40}" width="80" height="80" clip-path="url(#hubAvatar)"/>`
    : `<text x="${cx}" y="${cy + 5}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="12" font-weight="700" fill="${t.text}">@${esc(d.user.login)}</text>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" rx="14" fill="${t.bg}" stroke="${t.border}" stroke-width="1"/>
  <text x="54" y="54" font-family="ui-monospace,monospace" font-size="12.5" font-weight="700" fill="#2ea043" letter-spacing="2.5">${esc(BRAND.toUpperCase())}</text>
  <text x="54" y="90" font-family="system-ui,-apple-system,sans-serif" font-size="31" font-weight="800" fill="${t.text}">Every line is a language, every stop a project</text>

  ${linesSvg}

  <circle cx="${cx}" cy="${cy}" r="52" fill="none" stroke="#2ea043" stroke-width="2.5" opacity="0.55">
    <animate attributeName="r" values="46;62;46" dur="3.2s" repeatCount="indefinite"/>
    <animate attributeName="opacity" values="0.65;0.08;0.65" dur="3.2s" repeatCount="indefinite"/>
  </circle>
  <circle cx="${cx}" cy="${cy}" r="43" fill="${t.card}" stroke="#ffffff" stroke-width="3.5"/>
  ${avatarClip}

  <rect x="${cx - 64}" y="${cy + 50}" width="128" height="26" rx="13" fill="#0d1117" stroke="${t.border}"/>
  <text x="${cx}" y="${cy + 68}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="12.5" font-weight="700" fill="#e6edf3">@${esc(d.user.login)}</text>
</svg>`;
}

function renderAbout(d, t) {
  const w = 1160;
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
  <text x="28" y="106" font-family="system-ui,-apple-system,sans-serif" font-size="14" fill="${t.muted}">${esc(truncate(bio, 114))}</text>
  <text x="28" y="132" font-family="ui-monospace,monospace" font-size="12" fill="${t.muted}">${esc(meta)}</text>
</svg>`;
}

function renderCard(repo, index, t) {
  const w = 572;
  const h = 160;
  const lang = repo?.primaryLanguage?.name || "Code";
  const langColor = LANG_COLORS[lang] || repo?.primaryLanguage?.color || t.accent;
  const title = truncate(repo?.name || "Project", 42);
  const desc = repo?.description || "Pinned repository.";
  const line1 = desc.slice(0, 68);
  const line2 =
    desc.length > 68 ? truncate(desc.slice(68).trimStart(), 68) : "";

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
  const w = 1160;
  const filtered = d.topLangs.filter((l) => !EXCLUDED_LANGUAGES.has(l.name));
  const rowH = 36;
  const h = 76 + filtered.length * rowH;

  let rows = "";
  filtered.forEach((l, i) => {
    const y = 68 + i * rowH;
    const barW = Math.max(12, Math.round((780 * l.pct) / 100));
    rows += `
    <circle cx="34" cy="${y + 6}" r="6" fill="${l.color}"/>
    <text x="52" y="${y + 10}" font-family="system-ui,sans-serif" font-size="13.5" font-weight="600" fill="${t.text}">${esc(l.name)}</text>
    <rect x="215" y="${y - 1}" width="780" height="12" rx="6" fill="${t.track}"/>
    <rect x="215" y="${y - 1}" width="${barW}" height="12" rx="6" fill="${l.color}"/>
    <text x="1128" y="${y + 10}" text-anchor="end" font-family="ui-monospace,monospace" font-size="12.5" fill="${t.muted}">${l.pct}%</text>`;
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
  const w = 1160;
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
  const w = 1160;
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
  const w = 1160;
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

  const sx = 760;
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
  <text x="${sx + 205}" y="76" font-family="ui-monospace,monospace" font-size="11" fill="${t.muted}">TRIPS THIS YEAR</text>
  <text x="${sx + 205}" y="98" font-family="system-ui,sans-serif" font-size="20" font-weight="700" fill="${t.text}">${d.totalContributions.toLocaleString("en-US")}</text>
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

  console.log(`Generated ${BRAND} SVGs in ${OUT_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});