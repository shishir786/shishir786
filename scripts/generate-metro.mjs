import fs from "node:fs";
import path from "node:path";

const USERNAME = process.env.GH_USERNAME || "shishir786";
const TOKEN = process.env.GITHUB_TOKEN;
const BRAND = process.env.METRO_BRAND || "SHISHIR METRO";
const MAX_MAP_LANGS = 6;
const MAX_LINE_STOPS = 6;
// GitHub shows panels ~850px wide; drawing them near that keeps text readable.
const PANEL_W = 800;
const OUT_DIR = path.resolve("assets");

// Fallback order if pinnedItems is empty
const FEATURED_REPOS = [
  "dashboard-template-next",
  "flexytache-website",
  "employee-management-system-spring-boot",
  "EMS-frontend-Next-Js",
];

const EXCLUDED_REPOS = new Set(["Train-journy-view-using-open-gl"]);
const EXCLUDED_LANGS = new Set(["HTML", "EJS"]);
const TIE_BREAK_LANG = "Dart"; // wins a map line over languages with as many repos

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
    ringColor: "#c084fc",
    statIcon: "#ec88b6",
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
    ringColor: "#7e22ce",
    statIcon: "#be185d",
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
  "Jupyter Notebook": "#ec4899",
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

function wrapText(text = "", maxChars = 64, maxLines = 2) {
  const words = String(text).trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (lines.length === maxLines) break;
      current =
        word.length > maxChars ? word.slice(0, maxChars - 1) + "…" : word;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);

  if (words.join(" ").length > lines.join(" ").length && lines.length) {
    const last = lines[lines.length - 1];
    lines[lines.length - 1] = last.replace(/…*$/, "") + "…";
  }
  return lines;
}

function makeBadge(name = "") {
  if (name === "TypeScript") return "TS";
  if (name === "JavaScript") return "JS";
  if (name === "C#") return "CS";
  if (name === "Jupyter Notebook") return "JUP";
  const clean = name.replace(/[^A-Za-z0-9+]/g, "").toUpperCase();
  return (clean.length <= 4 ? clean : clean.slice(0, 3)) || "CODE";
}

function isCollaboratorRepo(repo) {
  return (
    Boolean(repo?.owner?.login) &&
    repo.owner.login.toLowerCase() !== USERNAME.toLowerCase()
  );
}

function computeGrade(d) {
  const commitPts = Math.min((d.totalContributions / 1500) * 35, 35);
  const prPts = Math.min((d.pullRequests / 80) * 20, 20);
  const reviewPts = Math.min((d.reviewsPastYear / 40) * 10, 10);
  const starPts = Math.min((d.totalStars / 50) * 15, 15);
  const streakPts = Math.min((d.longestStreak / 30) * 10, 10);
  const repoPts = Math.min((d.repos.length / 40) * 10, 10);

  const score = Math.min(
    99,
    Math.max(
      1,
      Math.round(commitPts + prPts + reviewPts + starPts + streakPts + repoPts)
    )
  );

  let grade = "D";
  if (score >= 93) grade = "S";
  else if (score >= 85) grade = "A+";
  else if (score >= 75) grade = "A";
  else if (score >= 65) grade = "A-";
  else if (score >= 55) grade = "B+";
  else if (score >= 45) grade = "B";
  else if (score >= 30) grade = "C";

  return { score, grade };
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
        pullRequests { totalCount }
        issues { totalCount }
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
            owner { login }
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
          totalCommitContributions
          totalPullRequestReviewContributions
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
  const repos = user.repositories.nodes.filter(
    (r) => !r.isFork && !EXCLUDED_REPOS.has(r.name)
  );
  const pinnedRepos = (user.pinnedItems?.nodes || []).filter(
    (r) => r && r.name && !r.isFork && !EXCLUDED_REPOS.has(r.name)
  );

  let totalStars = 0;
  const langBytes = new Map();
  const langColors = new Map();

  for (const r of repos) {
    totalStars += r.stargazerCount;
    for (const edge of r.languages.edges) {
      const name = edge.node.name;
      if (EXCLUDED_LANGS.has(name)) continue;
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

  const weeks = user.contributionsCollection.contributionCalendar.weeks;
  const allDays = weeks.flatMap((w) => w.contributionDays);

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

  const recentWeeks = weeks.slice(-26);
  const lastFourWeeks = weeks.slice(-4);
  const weeklyTrend = Math.round(
    lastFourWeeks.reduce(
      (sum, w) =>
        sum + w.contributionDays.reduce((s, d) => s + d.contributionCount, 0),
      0
    ) / Math.max(1, lastFourWeeks.length)
  );

  const totalContributions =
    user.contributionsCollection.contributionCalendar.totalContributions;
  const avgPerDay = (totalContributions / Math.max(1, allDays.length)).toFixed(
    1
  );

  return {
    user,
    repos,
    pinnedRepos,
    totalStars,
    pullRequests: user.pullRequests?.totalCount ?? 0,
    issues: user.issues?.totalCount ?? 0,
    commitsPastYear:
      user.contributionsCollection.totalCommitContributions ?? totalContributions,
    reviewsPastYear:
      user.contributionsCollection.totalPullRequestReviewContributions ?? 0,
    weeklyTrend,
    avgPerDay,
    topLangs,
    recentWeeks,
    totalContributions,
    currentStreak,
    longestStreak,
  };
}

function statIcon(kind, color) {
  switch (kind) {
    case "star":
      return `<path fill="${color}" d="M8 1.2l2.1 4.3 4.7.7-3.4 3.3.8 4.7L8 12.1l-4.2 2.2.8-4.7L1.2 6.2l4.7-.7L8 1.2z"/>`;
    case "commit":
      return `<circle cx="8" cy="8" r="3" fill="none" stroke="${color}" stroke-width="2"/><line x1="1" y1="8" x2="5" y2="8" stroke="${color}" stroke-width="2" stroke-linecap="round"/><line x1="11" y1="8" x2="15" y2="8" stroke="${color}" stroke-width="2" stroke-linecap="round"/>`;
    case "pr":
      return `<circle cx="4.5" cy="3.5" r="2" fill="none" stroke="${color}" stroke-width="1.8"/><circle cx="4.5" cy="12.5" r="2" fill="none" stroke="${color}" stroke-width="1.8"/><circle cx="11.5" cy="12.5" r="2" fill="none" stroke="${color}" stroke-width="1.8"/><line x1="4.5" y1="5.5" x2="4.5" y2="10.5" stroke="${color}" stroke-width="1.8"/><path d="M11.5 10.5V7a3 3 0 0 0-3-3H7" fill="none" stroke="${color}" stroke-width="1.8"/>`;
    case "flame":
      return `<path fill="${color}" d="M8.5 1.5c.3 2.1-.9 3.4-1.8 4.3-.6.6-.9 1.2-.9 1.8 0 .5.3.9.8.9.5 0 .9-.4.9-1.1 0-.5.2-1 .5-1.4 1.6 1.2 2.9 2.9 2.9 5 0 2.5-2 4.4-4.4 4.4S2 12.6 2 10.1c0-2.7 2.2-4.6 3.7-6.3.9-1 2.2-1.8 2.8-2.3z"/>`;
    case "bars":
      return `<rect x="2" y="9" width="2.4" height="5" rx="1" fill="${color}"/><rect x="6.8" y="5.5" width="2.4" height="8.5" rx="1" fill="${color}"/><rect x="11.6" y="2.5" width="2.4" height="11.5" rx="1" fill="${color}"/>`;
    case "clock":
      return `<circle cx="8" cy="8" r="6" fill="none" stroke="${color}" stroke-width="1.8"/><path d="M8 4.5V8l2.5 1.8" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round"/>`;
    case "trophy":
      return `<path fill="${color}" d="M4.5 2.5h7v4a3.5 3.5 0 0 1-7 0v-4zm-2 1H4v2.5A1.5 1.5 0 0 1 2.5 4.5zm9.5 0h1.5a1.5 1.5 0 0 1-1.5 1.5V3.5zM6.5 11h3v2H6.5zm-1.5 2h6v1.5H5z"/>`;
    default:
      return `<polyline points="2,12 6,7.5 9.5,10 14,4" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
}

function renderStats(d, t) {
  const w = PANEL_W;
  const h = 356;
  const { score, grade } = computeGrade(d);

  const items = [
    { icon: "star", label: "Total Stars Earned:", value: d.totalStars.toLocaleString("en-US") },
    { icon: "commit", label: "Commits (Past Year):", value: d.commitsPastYear.toLocaleString("en-US") },
    { icon: "pr", label: "Pull Requests:", value: d.pullRequests.toLocaleString("en-US") },
    { icon: "flame", label: "Current Streak:", value: `${d.currentStreak} days` },
    { icon: "bars", label: "Weekly Contribution Trend:", value: d.weeklyTrend.toLocaleString("en-US") },
    { icon: "clock", label: "Avg Contributions / Day:", value: String(d.avgPerDay) },
    { icon: "trophy", label: "Activity Grade:", value: grade },
    { icon: "trend", label: "Contributions (Past Year):", value: d.totalContributions.toLocaleString("en-US") },
  ];

  const rowsSvg = items
    .map((item, i) => {
      const y = 96 + i * 30;
      return `
      <g transform="translate(34, ${y - 12})">${statIcon(item.icon, t.statIcon)}</g>
      <text x="62" y="${y}" font-family="system-ui,-apple-system,sans-serif" font-size="14" font-weight="500" fill="${t.text}">${esc(item.label)}</text>
      <text x="530" y="${y}" text-anchor="end" font-family="ui-monospace,monospace" font-size="14.5" font-weight="800" fill="${t.text}">${esc(item.value)}</text>`;
    })
    .join("");

  const r = 68;
  const circ = 2 * Math.PI * r;
  const dash = (score / 100) * circ;
  const ringCx = 680;
  const ringCy = 205;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" rx="12" fill="${t.card}" stroke="${t.border}" stroke-width="1"/>
  <rect x="0" y="0" width="${w}" height="4" rx="2" fill="${t.ringColor}"/>
  <text x="34" y="52" font-family="system-ui,-apple-system,sans-serif" font-size="22" font-weight="800" fill="${t.ringColor}">Your GitHub Stats</text>
  <text x="${w - 34}" y="52" text-anchor="end" font-family="ui-monospace,monospace" font-size="11.5" fill="${t.muted}">${esc(BRAND)} · Live telemetry</text>
  ${rowsSvg}
  <circle cx="${ringCx}" cy="${ringCy}" r="${r}" fill="none" stroke="${t.track}" stroke-width="11"/>
  <circle cx="${ringCx}" cy="${ringCy}" r="${r}" fill="none" stroke="${t.ringColor}" stroke-width="11" stroke-linecap="round" stroke-dasharray="${dash.toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90 ${ringCx} ${ringCy})"/>
  <text x="${ringCx}" y="${ringCy + 4}" text-anchor="middle" font-family="system-ui,-apple-system,sans-serif" font-size="30" font-weight="800" fill="${t.text}">${esc(grade)}</text>
  <text x="${ringCx}" y="${ringCy + 28}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="13" font-weight="600" fill="${t.muted}">${score}%</text>
</svg>`;
}

function renderMetroMap(d, t, avatarDataUri = "") {
  const w = 1160;
  const h = 650;
  const cx = w / 2;
  const cy = 358;

  // Every repo the token can see (private and collab included), pinned ones first.
  const repos = new Map(
    [...d.pinnedRepos, ...d.repos]
      .filter(
        (r) =>
          r.primaryLanguage &&
          !EXCLUDED_LANGS.has(r.primaryLanguage.name) &&
          r.name.toLowerCase() !== USERNAME.toLowerCase()
      )
      .map((r) => [r.name, r])
  );
  const groups = new Map();
  for (const r of repos.values()) {
    const lang = r.primaryLanguage.name;
    if (!groups.has(lang)) groups.set(lang, []);
    groups.get(lang).push(r);
  }
  const lines = [...groups.entries()]
    .sort(
      (a, b) =>
        b[1].length - a[1].length ||
        (b[0] === TIE_BREAK_LANG) - (a[0] === TIE_BREAK_LANG)
    )
    .slice(0, MAX_MAP_LANGS);

  // Diagonals are always 45°. laneL/laneR shift each one so lines run side by
  // side into the hub; lanes follow track height, so they only cross under it.
  const slots = [
    { yLeft: 146, laneL: -14, yRight: 313, laneR: 14, dur: 12 },
    { yLeft: 438, laneL: -14, yRight: 559, laneR: 14, dur: 13.2 },
    { yLeft: 212, laneL: 0, yRight: 235, laneR: 0, dur: 14 },
    { yLeft: 504, laneL: 0, yRight: 481, laneR: 0, dur: 14.8 },
    { yLeft: 278, laneL: 14, yRight: 157, laneR: -14, dur: 15.6 },
    { yLeft: 570, laneL: 14, yRight: 403, laneR: -14, dur: 16.5 },
  ];
  const charW = 8.5;
  const pillX = 48;
  const pillW = 142;
  const xStart = pillX + pillW;
  const xEnd = 1112;

  let tracksSvg = "";
  let trainsSvg = "";
  let stopsSvg = "";
  lines.forEach(([langName, langRepos], idx) => {
    const { yLeft, laneL, yRight, laneR, dur } = slots[idx];
    const color =
      LANG_COLORS[langName] ||
      langRepos[0].primaryLanguage.color ||
      t.lineColors[idx % t.lineColors.length];
    const bendL = cx - Math.abs(yLeft - laneL - cy);
    const bendR = cx + Math.abs(yRight - laneR - cy);
    const dirL = Math.sign(cy - yLeft);
    const dirR = Math.sign(cy - yRight);
    const pillY = yLeft - 16;

    tracksSvg += `
      <path id="metro-track-${idx}" d="M ${xStart} ${yLeft} L ${bendL - 20} ${yLeft} Q ${bendL} ${yLeft} ${bendL + 14} ${yLeft + 14 * dirL} L ${cx} ${cy + laneL} L ${cx} ${cy + laneR} L ${bendR - 14} ${yRight + 14 * dirR} Q ${bendR} ${yRight} ${bendR + 20} ${yRight} L ${xEnd} ${yRight}" fill="none" stroke="${color}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`;
    // Negative begin: trains are already en route instead of parked at 0,0.
    trainsSvg += `
      <g>
        <rect x="-15" y="-6.5" width="30" height="13" rx="4.5" fill="#ffffff" stroke="${color}" stroke-width="2.5"/>
        <animateMotion dur="${dur}s" begin="-${idx * 3 + 1}s" repeatCount="indefinite" rotate="auto">
          <mpath href="#metro-track-${idx}"/>
        </animateMotion>
      </g>`;
    stopsSvg += `
      <rect x="${pillX}" y="${pillY}" width="${pillW}" height="32" rx="16" fill="${color}"/>
      <rect x="${pillX + 9}" y="${pillY + 6}" width="28" height="20" rx="4" fill="#0d1117" opacity="0.9"/>
      <text x="${pillX + 23}" y="${pillY + 20}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="9.5" font-weight="800" fill="${color}">${esc(makeBadge(langName))}</text>
      <text x="${pillX + 91}" y="${pillY + 20}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="13" font-weight="800" fill="#0d1117">${esc(truncate(langName.replace(" Notebook", "").toUpperCase(), 11))}</text>`;

    // [lo, hi] is the room for labels; the bend side is tighter away from the hub,
    // where the neighbouring diagonals pass.
    const drawStops = (names, from, to, y, isLeft) => {
      const gap = (to - from) / names.length;
      names.forEach((name, i) => {
        const x = Math.round(from + (i + 0.5) * gap);
        const hubSide = i % 2 === 1;
        const above = hubSide === y > cy;
        const inset = hubSide ? -6 : 16;
        const lo = isLeft ? xStart - 14 : bendR + inset;
        const hi = isLeft ? bendL - inset : w - 14;
        const room = Math.min(
          2 * (x - lo),
          2 * (hi - x),
          names.length > 2 ? 2 * gap - 14 : Infinity
        );
        const label = truncate(name, Math.min(26, Math.floor(room / charW)));
        stopsSvg += `
      <circle cx="${x}" cy="${y}" r="7" fill="${t.bg}" stroke="${color}" stroke-width="3.2"/>
      <text x="${x}" y="${above ? y - 16 : y + 28}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="14" font-weight="600" fill="${t.text}">${esc(label)}</text>`;
      });
    };

    // Split stops by track length so the short outer tracks stay uncrowded.
    const names = langRepos.slice(0, MAX_LINE_STOPS).map((r) => r.name);
    const lenL = bendL - xStart;
    const lenR = xEnd - bendR;
    const nLeft = Math.max(1, Math.round((names.length * lenL) / (lenL + lenR)));
    drawStops(names.slice(0, nLeft), xStart + 10, bendL - 26, yLeft, true);
    drawStops(names.slice(nLeft), bendR + 20, xEnd, yRight, false);
  });
  const linesSvg = tracksSvg + stopsSvg + trainsSvg;

  const avatarClip = avatarDataUri
    ? `<defs><clipPath id="hubAvatar"><circle cx="${cx}" cy="${cy}" r="40"/></clipPath></defs>
       <image href="${avatarDataUri}" x="${cx - 40}" y="${cy - 40}" width="80" height="80" clip-path="url(#hubAvatar)"/>`
    : `<text x="${cx}" y="${cy + 5}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="12" font-weight="700" fill="${t.text}">@${esc(d.user.login)}</text>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" rx="14" fill="${t.bg}" stroke="${t.border}" stroke-width="1"/>
  <text x="54" y="54" font-family="ui-monospace,monospace" font-size="15" font-weight="700" fill="#2ea043" letter-spacing="2.5">${esc(BRAND.toUpperCase())}</text>
  <text x="54" y="90" font-family="system-ui,-apple-system,sans-serif" font-size="31" font-weight="800" fill="${t.text}">Every line is a language, every stop a project</text>
  ${linesSvg}
  <circle cx="${cx}" cy="${cy}" r="52" fill="none" stroke="#2ea043" stroke-width="2.5" opacity="0.55">
    <animate attributeName="r" values="46;62;46" dur="3.2s" repeatCount="indefinite"/>
    <animate attributeName="opacity" values="0.65;0.08;0.65" dur="3.2s" repeatCount="indefinite"/>
  </circle>
  <circle cx="${cx}" cy="${cy}" r="43" fill="${t.card}" stroke="#ffffff" stroke-width="3.5"/>
  ${avatarClip}
  <rect x="${cx - 64}" y="${cy + 50}" width="128" height="26" rx="13" fill="#0d1117" stroke="${t.border}"/>
  <text x="${cx}" y="${cy + 69}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="15" font-weight="700" fill="#e6edf3">@${esc(d.user.login)}</text>
</svg>`;
}

function renderAbout(d, t) {
  const w = PANEL_W;
  const h = 152;
  const name = d.user.name || d.user.login;
  const bio =
    d.user.bio ||
    "Full-stack & backend developer building reliable APIs and clean UIs.";
  const meta = [
    d.user.location || "Dhaka, Bangladesh",
    d.user.company ? d.user.company.replace(/^@/, "") : "Startup",
    `${d.user.followers.totalCount} followers`,
    `${d.repos.length} active repos`,
    `★ ${d.totalStars} stars`,
  ].join(" · ");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" rx="12" fill="${t.card}" stroke="${t.border}" stroke-width="1"/>
  <circle cx="38" cy="34" r="11" fill="${t.accent}"/>
  <text x="38" y="38" text-anchor="middle" font-family="system-ui,sans-serif" font-size="12" font-weight="800" fill="#ffffff">M</text>
  <text x="58" y="38" font-family="system-ui,sans-serif" font-size="12" font-weight="600" fill="${t.muted}">Interchange</text>
  <text x="28" y="78" font-family="system-ui,-apple-system,sans-serif" font-size="26" font-weight="700" fill="${t.text}">${esc(name)}</text>
  <text x="28" y="106" font-family="system-ui,-apple-system,sans-serif" font-size="14" fill="${t.muted}">${esc(truncate(bio, 106))}</text>
  <text x="28" y="132" font-family="ui-monospace,monospace" font-size="12" fill="${t.muted}">${esc(meta)}</text>
</svg>`;
}

function renderCard(repo, index, t) {
  const w = 400;
  const h = 187;
  const lang = repo?.primaryLanguage?.name || "Code";
  const langColor = LANG_COLORS[lang] || repo?.primaryLanguage?.color || t.accent;
  const title = truncate(repo?.name || "Project", 34);
  const stationLabel = isCollaboratorRepo(repo)
    ? `Station 0${index + 1} · Collab`
    : `Station 0${index + 1}`;
  const descLines = wrapText(
    repo?.description || "Pinned repository.",
    54,
    3
  );

  const descSvg = descLines
    .map(
      (line, i) =>
        `<text x="24" y="${99 + i * 19}" font-family="system-ui,-apple-system,sans-serif" font-size="12.5" fill="${t.muted}">${esc(line)}</text>`
    )
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <clipPath id="cardClip-${index}">
      <rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="12"/>
    </clipPath>
  </defs>
  <g clip-path="url(#cardClip-${index})">
    <rect x="0" y="0" width="${w}" height="${h}" fill="${t.card}"/>
    <rect x="0" y="0" width="${w}" height="4" fill="${langColor}"/>
    <circle cx="30" cy="34" r="10" fill="${langColor}"/>
    <text x="30" y="38" text-anchor="middle" font-family="system-ui,sans-serif" font-size="11" font-weight="800" fill="#0d1117">M</text>
    <text x="48" y="38" font-family="system-ui,sans-serif" font-size="12" font-weight="600" fill="${t.muted}">${esc(stationLabel)}</text>
    <rect x="${w - 124}" y="22" width="100" height="23" rx="11.5" fill="${t.track}" stroke="${langColor}" stroke-width="1"/>
    <text x="${w - 74}" y="37" text-anchor="middle" font-family="ui-monospace,monospace" font-size="10.5" font-weight="700" fill="${langColor}">${esc(truncate(lang, 12))}</text>
    <text x="24" y="74" font-family="system-ui,-apple-system,sans-serif" font-size="17.5" font-weight="700" fill="${t.text}">${esc(title)}</text>
    ${descSvg}
    <line x1="24" y1="150" x2="${w - 24}" y2="150" stroke="${t.border}" stroke-width="0.75" opacity="0.55"/>
    <text x="24" y="170" font-family="ui-monospace,monospace" font-size="11.5" fill="${t.muted}">★ ${repo?.stargazerCount ?? 0}   ⑂ ${repo?.forkCount ?? 0}   ● ${esc(lang)}</text>
  </g>
  <rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="12" fill="none" stroke="${t.border}" stroke-width="1"/>
</svg>`;
}

function renderStack(d, t) {
  const w = PANEL_W;
  const rowH = 36;
  const barMax = w - 270;
  const h = 76 + d.topLangs.length * rowH;

  let rows = "";
  d.topLangs.forEach((l, i) => {
    const y = 68 + i * rowH;
    const barW = Math.max(12, Math.round((barMax * l.pct) / 100));
    rows += `
    <circle cx="34" cy="${y + 6}" r="6" fill="${l.color}"/>
    <text x="52" y="${y + 10}" font-family="system-ui,sans-serif" font-size="13.5" font-weight="600" fill="${t.text}">${esc(l.name)}</text>
    <rect x="190" y="${y - 1}" width="${barMax}" height="12" rx="6" fill="${t.track}"/>
    <rect x="190" y="${y - 1}" width="${barW}" height="12" rx="6" fill="${l.color}"/>
    <text x="${w - 28}" y="${y + 10}" text-anchor="end" font-family="ui-monospace,monospace" font-size="12.5" fill="${t.muted}">${l.pct}%</text>`;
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
  const w = PANEL_W;
  const rowH = 44;
  const h = 74 + TOOLKIT.length * rowH;

  let rows = "";
  TOOLKIT.forEach((entry, i) => {
    const y = 72 + i * rowH;
    const color = t.lineColors[i % t.lineColors.length];
    const divider =
      i < TOOLKIT.length - 1
        ? `<line x1="28" y1="${y + 23}" x2="${w - 28}" y2="${y + 23}" stroke="${t.border}" stroke-width="0.6" opacity="0.45"/>`
        : "";
    rows += `
    <rect x="28" y="${y - 14}" width="132" height="28" rx="14" fill="${t.bg}" stroke="${color}" stroke-width="1.5"/>
    <circle cx="44" cy="${y}" r="4" fill="${color}"/>
    <text x="99" y="${y + 4}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="10.5" font-weight="700" fill="${color}">${esc(entry.group.toUpperCase())}</text>
    <text x="180" y="${y + 4}" font-family="ui-monospace,monospace" font-size="12.5" fill="${t.text}">${esc(entry.items)}</text>
    ${divider}`;
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <clipPath id="toolkitClip">
      <rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="12"/>
    </clipPath>
  </defs>
  <g clip-path="url(#toolkitClip)">
    <rect x="0" y="0" width="${w}" height="${h}" fill="${t.card}"/>
    <rect x="0" y="0" width="${w}" height="4" fill="#2ea043"/>
    <circle cx="34" cy="32" r="10" fill="#2ea043"/>
    <text x="34" y="36" text-anchor="middle" font-family="system-ui,sans-serif" font-size="11" font-weight="800" fill="#ffffff">T</text>
    <text x="52" y="36" font-family="system-ui,sans-serif" font-size="12.5" font-weight="600" fill="${t.muted}">Platform Toolkit</text>
    <text x="${w - 28}" y="36" text-anchor="end" font-family="ui-monospace,monospace" font-size="11" fill="${t.muted}">${TOOLKIT.length} lines</text>
    ${rows}
  </g>
  <rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="12" fill="none" stroke="${t.border}" stroke-width="1"/>
</svg>`;
}

function renderPrinciples(t) {
  const w = PANEL_W;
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
  const w = PANEL_W;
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

  const sx = 524;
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
  <text x="${sx + 150}" y="76" font-family="ui-monospace,monospace" font-size="11" fill="${t.muted}">TRIPS THIS YEAR</text>
  <text x="${sx + 150}" y="98" font-family="system-ui,sans-serif" font-size="20" font-weight="700" fill="${t.text}">${d.totalContributions.toLocaleString("en-US")}</text>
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
      path.join(OUT_DIR, `metro-stats-${mode}.svg`),
      renderStats(data, theme)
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
