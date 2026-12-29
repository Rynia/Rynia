#!/usr/bin/env node
// Builds the profile cards in assets/cards/. No dependencies, Node 20+.
//
//   node scripts/build-profile.mjs            cards 02-06, live data from the GitHub API
//   node scripts/build-profile.mjs --offline  cards 02-06, last known data only
//   node scripts/build-profile.mjs --hero     card 01 only, needs a local wirepulse build
//
// Card 01 is the only animated card. CI never builds it, so it cannot change there.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CARDS = join(ROOT, "assets", "cards");
const DATA_FILE = join(ROOT, "scripts", "profile-data.json");

// ---------------------------------------------------------------- brand

const LIME = "#BEF264";
const INK = "#090C0A";

const THEMES = {
  dark: {
    bg: INK, border: "#1F2621", panel: "#101510", line: "#2C362E",
    text: "#EDF2EB", muted: "#9AA79C", accent: LIME, accentSoft: "rgba(190,242,100,0.10)",
  },
  light: {
    bg: "#F7F9F5", border: "#DDE4DA", panel: "#FFFFFF", line: "#C9D3C5",
    text: INK, muted: "#4E5B50", accent: "#4D7C0F", accentSoft: "rgba(77,124,15,0.10)",
  },
};

const SANS = "Inter, 'Segoe UI', -apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif";
const MONO = "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace";

// Every canvas has a transparent gutter, so 50% cards can sit side by side in the
// README without whitespace and still line up with the 100% cards.
const FULL = 860;
const HALF = 430;
const GUTTER_X = 8;
const GUTTER_Y = 4;
const PAD = 20;

// ---------------------------------------------------------------- content

const PREVIEW = "0.8.0"; // shown next to the live release until that release catches up

const PULLS = [
  { key: "typescript-eslint/typescript-eslint#13464", summary: "Ignore non-type-aware parses in single-run mode" },
  { key: "draarivpatel-ui/stillfield#24", summary: "Keep the raw URL filename when a bare % breaks it" },
  { key: "DhanushKenkiri/ctrlwhy#5", summary: "Detect removed deps in pom.xml and build.gradle" },
];

// ---------------------------------------------------------------- svg helpers

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function text(x, y, content, { size = 14, weight = 400, fill, mono = false, anchor, spacing } = {}) {
  const attrs = [
    `x="${x}"`, `y="${y}"`, `font-size="${size}"`, `fill="${fill}"`,
    weight !== 400 && `font-weight="${weight}"`,
    mono && `font-family="${MONO}"`,
    anchor && `text-anchor="${anchor}"`,
    spacing && `letter-spacing="${spacing}"`,
  ].filter(Boolean);
  return `<text ${attrs.join(" ")}>${esc(content)}</text>`;
}

const rect = (x, y, w, h, r, fill, stroke) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"${stroke ? ` stroke="${stroke}"` : ""}/>`;

const monoWidth = (s, size) => [...String(s)].length * size * 0.6;

/** Label in a rounded box. `solid` is black on lime, which is readable in both themes. */
function pill(x, y, label, t, { solid = false, align = "left" } = {}) {
  const w = Math.ceil(monoWidth(label, 11.5)) + 18;
  const left = align === "right" ? x - w : x;
  const box = solid ? rect(left, y, w, 22, 6, LIME) : rect(left + 0.5, y + 0.5, w - 1, 21, 6, "none", t.line);
  return {
    w,
    svg: box + text(left + w / 2, y + 15, label, { size: 11.5, weight: 600, fill: solid ? INK : t.muted, mono: true, anchor: "middle" }),
  };
}

// The arrow is a path: as a character, U+2197 turns into an emoji on some phones.
const arrowOut = (x, y, s, color) =>
  `<path d="M${x} ${y + s}L${x + s} ${y}M${x + s * 0.25} ${y}H${x + s}V${y + s * 0.75}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;

const star = (x, y, color) =>
  `<path transform="translate(${x} ${y})" d="M7 .8l1.9 3.9 4.3.6-3.1 3 .7 4.3L7 10.6l-3.8 2 .7-4.3-3.1-3 4.3-.6z" fill="none" stroke="${color}" stroke-width="1.3" stroke-linejoin="round"/>`;

const fork = (x, y, color) =>
  `<g transform="translate(${x} ${y})" fill="none" stroke="${color}" stroke-width="1.3"><circle cx="3" cy="2.5" r="1.7"/><circle cx="10" cy="2.5" r="1.7"/><circle cx="6.5" cy="11.5" r="1.7"/><path d="M3 4.2v1.3a1.5 1.5 0 0 0 1.5 1.5h4A1.5 1.5 0 0 0 10 5.5V4.2M6.5 7v2.8"/></g>`;

function card({ w, h, t, label, body, fill, border, style = "" }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(label)}" font-family="${SANS}">
<title>${esc(label)}</title>
${style}${rect(GUTTER_X + 0.5, GUTTER_Y + 0.5, w - 2 * GUTTER_X - 1, h - 2 * GUTTER_Y - 1, 15, fill ?? t.bg, border ?? t.border)}
${body}
</svg>
`;
}

// ---------------------------------------------------------------- 02 discord

// Black on lime works on both GitHub themes, so one file serves both.
function discordCard(mobile) {
  const label = "Discord: Building something? Show it on Discord. Early previews, project feedback, English and Turkish.";
  const title = "Building something? Show it on Discord.";
  const sub = "Early previews · Project feedback · EN / TR";
  const base = { label, fill: LIME, border: LIME };
  const tag = (x, y) =>
    text(x, y, "DISCORD", { size: 13, weight: 700, fill: INK, mono: true, spacing: "0.06em" }) + arrowOut(x + 65, y - 9, 8.5, INK);

  if (mobile) {
    const x = GUTTER_X + PAD;
    return card({
      ...base, w: HALF, h: 116,
      body: [tag(x, 35), text(x, 64, title, { size: 18, weight: 700, fill: INK }), text(x, 90, sub, { size: 13, weight: 500, fill: INK, mono: true })].join("\n"),
    });
  }
  const mid = 44;
  return card({
    ...base, w: FULL, h: 80,
    body: [
      tag(32, mid + 1),
      `<path d="M128.5 28v24" stroke="${INK}" stroke-opacity="0.3"/>`,
      text(148, mid + 2, title, { size: 17, weight: 700, fill: INK }),
      text(FULL - 32, mid + 1, sub, { size: 12, weight: 500, fill: INK, mono: true, anchor: "end" }),
    ].join("\n"),
  });
}

// ---------------------------------------------------------------- 03-06 half cards

const X = GUTTER_X + PAD;
const RIGHT = HALF - GUTTER_X - PAD;
const INNER = RIGHT - X;

const heading = (t, title) => text(X, 43, title, { size: 21, weight: 700, fill: t.text, spacing: "-0.01em" });
const footer = (t, y, content) => text(X, y, content, { size: 12, fill: t.muted, mono: true });

function wirepulseCard(t, { release, stars, forks }) {
  const body = [heading(t, "wirepulse")];

  let x = RIGHT;
  for (const [icon, value] of [[fork, forks], [star, stars]]) {
    body.push(text(x, 41, value, { size: 13, weight: 600, fill: t.text, mono: true, anchor: "end" }));
    x -= Math.ceil(monoWidth(value, 13)) + 19;
    body.push(icon(x, 30, t.muted));
    x -= 14;
  }

  const version = pill(X, 58, release, t, { solid: true });
  body.push(version.svg);
  const preview = isOlder(release, PREVIEW);
  if (preview) body.push(pill(X + version.w + 8, 58, `v${PREVIEW} preview`, t).svg);

  body.push(
    text(X, 107, "Plain text, Mermaid or Docker Compose in.", { size: 14.5, fill: t.text }),
    text(X, 128, "Animated architecture SVG out.", { size: 14.5, fill: t.text }),
    rect(X + 0.5, 146.5, INNER - 1, 39, 9, t.panel, t.border),
    text(X + 14, 171, "$", { size: 12.5, weight: 600, fill: t.accent, mono: true }),
    text(X + 28, 171, "npx wirepulse build app.wp --light-dark", { size: 12.5, fill: t.text, mono: true }),
    footer(t, 212, "0 runtime deps · Zero-JS SVG · MCP"),
  );
  return card({
    w: HALF, h: 236, t, body: body.join("\n"),
    label: `wirepulse ${release}${preview ? `, v${PREVIEW} in preview` : ""}. Compiles plain text, Mermaid or Docker Compose into animated architecture SVGs. 0 runtime dependencies, zero-JS SVG, MCP server. ${stars} stars, ${forks} forks.`,
  });
}

function vibebrakeCard(t) {
  const body = [
    heading(t, "vibebrake"),
    text(X, 69, "Catches an agent rewriting the same file back and", { size: 14.5, fill: t.text }),
    text(X, 90, "forth, then asks you before it goes on.", { size: 14.5, fill: t.text }),
    rect(X + 0.5, 108.5, INNER - 1, 77, 9, t.panel, t.border),
  ];
  // The four file states that `npx vibebrake demo` prints.
  const steps = [["A", "cfc196"], ["B", "586865"], ["A", "cfc196"], ["B", "586865"]];
  const pitch = 74;
  steps.forEach(([name, hash], i) => {
    const cx = X + 34 + i * pitch;
    const last = i === steps.length - 1;
    body.push(
      rect(cx - 17.5, 119.5, 35, 30, 8, last ? LIME : "none", last ? LIME : t.line),
      text(cx, 139.5, name, { size: 14, weight: 700, fill: last ? INK : t.text, mono: true, anchor: "middle" }),
      text(cx, 171, hash, { size: 11, fill: t.muted, mono: true, anchor: "middle" }),
    );
    if (!last) {
      body.push(`<path d="M${cx + 25} 134.5H${cx + pitch - 26}m-5 -4l5 4l-5 4" fill="none" stroke="${t.muted}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>`);
    }
  });
  body.push(
    text(RIGHT - 46, 139, "ask", { size: 13, weight: 700, fill: t.text, mono: true, anchor: "middle" }),
    text(RIGHT - 46, 171, "you decide", { size: 11, fill: t.muted, mono: true, anchor: "middle" }),
    footer(t, 212, "Deterministic Claude Code hook · 0 AI · 0 deps"),
  );
  return card({
    w: HALF, h: 236, t, body: body.join("\n"),
    label: "vibebrake. Catches an agent rewriting the same file back and forth (A, B, A, B), then asks you before it goes on. Deterministic Claude Code hook, 0 AI, 0 dependencies.",
  });
}

const STATUS = { open: "Open", draft: "Draft", merged: "Merged", closed: "Closed" };

function openSourceCard(t, pulls) {
  const body = [heading(t, "Open Source"), text(RIGHT, 42, "selected pull requests", { size: 12, fill: t.muted, mono: true, anchor: "end" })];
  PULLS.forEach(({ key, summary }, i) => {
    const y = 60 + i * 54;
    const status = pulls[key];
    body.push(
      `<path d="M${X} ${y + 0.5}H${RIGHT}" stroke="${t.border}"/>`,
      text(X, y + 24, key.split("/")[1], { size: 14, weight: 650, fill: t.text }),
      text(X, y + 43, summary, { size: 13, fill: t.muted }),
      pill(RIGHT, y + 9, STATUS[status], t, { solid: status === "merged", align: "right" }).svg,
    );
  });
  return card({
    w: HALF, h: 236, t, body: body.join("\n"),
    label: `Open source, selected pull requests. ${PULLS.map((p) => `${p.key.split("/")[1]}: ${STATUS[pulls[p.key]]}`).join(". ")}.`,
  });
}

function selectedWorkCard(t) {
  const body = [heading(t, "Selected Work"), text(RIGHT, 42, "websites", { size: 12, fill: t.muted, mono: true, anchor: "end" })];
  const work = [
    ["Rynia Studios", "1.77 KB JS · 0 Framework", "ryniastudios.com.tr"],
    ["Özmenler Cunda Enginarcısı", "Static HTML/CSS/JS · Yerel Üretici Vitrini", "cunda-enginarcisi.pages.dev"],
  ];
  work.forEach(([name, facts, domain], i) => {
    const y = 60 + i * 81;
    body.push(
      `<path d="M${X} ${y + 0.5}H${RIGHT}" stroke="${t.border}"/>`,
      text(X, y + 27, name, { size: 16, weight: 650, fill: t.text }),
      text(X, y + 47, facts, { size: 12.5, fill: t.muted, mono: true }),
      text(X, y + 66, domain, { size: 12.5, fill: t.text, mono: true }),
    );
  });
  return card({
    w: HALF, h: 236, t, body: body.join("\n"),
    label: `Selected work. ${work.map(([name, facts, domain]) => `${name}, ${domain}: ${facts}`).join(". ")}.`,
  });
}

// ---------------------------------------------------------------- 01 hero (local only)

async function buildHero() {
  const dir = resolve(process.env.WIREPULSE_DIR ?? join(ROOT, "..", "wirepulse"));
  const wp = await import(pathToFileURL(join(dir, "dist", "index.js")).href);

  for (const mobile of [false, true]) {
    const source = readFileSync(join(ROOT, "assets", "hero", mobile ? "hero-mobile.wp" : "hero.wp"), "utf8");
    const { spec, errors } = wp.parseDiagram(source);
    if (errors.length) throw new Error(`hero source: ${JSON.stringify(errors)}`);
    const motion = wp.describeMotion(spec);
    if (motion.mode !== "cascade" || motion.flow !== "comet" || motion.warnings.length) {
      throw new Error(`hero must be an unrestricted comet cascade: ${JSON.stringify(motion)}`);
    }
    const facts = `${spec.nodes.length} nodes · ${motion.stages} stages · ${motion.loopMs / 1000} s loop`;
    const { title } = spec;
    spec.title = undefined; // the card has its own header

    const layout = wp.layoutDiagram(spec);
    const boxes = [...layout.nodes, ...layout.groups.map((g) => ({ ...g, y: g.y - 10, height: g.height + 10 }))];
    const crop = {
      x: Math.min(...boxes.map((b) => b.x)) - 2,
      y: Math.min(...boxes.map((b) => b.y)) - 2,
      right: Math.max(...boxes.map((b) => b.x + b.width)) + 2,
      bottom: Math.max(...boxes.map((b) => b.y + b.height)) + 10,
    };

    for (const [name, t] of Object.entries(THEMES)) {
      const svg = wp.renderSvg(spec, { theme: name === "dark" ? "midnight" : "paper", showGrid: false, includeWatermark: false });
      const file = `01-hero${mobile ? "-mobile" : ""}-${name}.svg`;
      const out = heroCard({ t, name, mobile, svg, crop, facts, title });
      const check = wp.validateSvg(out);
      if (!check.valid || !check.githubSafe) throw new Error(`${file}: ${JSON.stringify(check.issues)}`);
      write(file, out);
    }
  }
}

function heroCard({ t, name, mobile, svg, crop, facts, title }) {
  const w = mobile ? HALF : FULL;
  const left = GUTTER_X + (mobile ? PAD : 28);
  const inner = w - 2 * left;
  const cw = crop.right - crop.x;
  const ch = crop.bottom - crop.y;
  const scale = inner / cw;
  const top = mobile ? 190 : 156;
  const dh = Math.round(ch * scale);
  const h = top + dh + (mobile ? 46 : 44);

  // Nest the compiled diagram: drop its root tag, title and backdrop, keep the rest as is.
  const inside = svg
    .replace(/^<svg[^>]*>/, "")
    .replace(/<\/svg>\s*$/, "")
    .replace(/\s*<title>.*?<\/title>/, "")
    .replace(/\s*<!-- Background -->\s*<rect[^>]*\/>/, "")
    .replace(/[ \t]+$/gm, "")
    .trim();

  // Brand palette for the two accents hero.wp uses. `.wp-root` outranks the theme's `svg` rule.
  const brand = `<style>
.wp-root{--wp-bg:${t.bg};--wp-card:${t.panel};--wp-border:${t.line};--wp-text:${t.text};--wp-sub:${t.muted};--wp-edge:${t.line};--wp-label-bg:${t.bg};--wp-label-border:${t.line};--wp-group-bg:transparent;--wp-shadow:transparent;--wp-font:${SANS};--wp-mono:${MONO};
--wp-emerald:${t.accent};--wp-emerald-soft:${t.accentSoft};--wp-emerald-text:${t.text};--wp-slate:${t.muted};--wp-slate-soft:transparent;--wp-slate-text:${t.muted}}
.wp-root .wp-node-title{font-size:${mobile ? 22 : 16}px}
.wp-root .wp-node-sub{font-size:13px}
.wp-root .wp-edge-label-text{font-size:12px;fill:${t.text}}
.wp-root .wp-group-label{font-size:12px;letter-spacing:.04em}
</style>
`;

  const name1 = "Muharrem Özmen";
  const purpose = ["Plain text → Zero-JS animated SVG diagrams", "for GitHub READMEs"];
  const header = mobile
    ? [
        text(left, 49, name1, { size: 27, weight: 720, fill: t.text, spacing: "-0.02em" }),
        text(left, 74, "Rynia Studios", { size: 15, weight: 600, fill: t.muted }),
        pill(left, 90, "Craft over bloat.", t, { solid: true }).svg,
        text(left, 139, purpose[0], { size: 15.5, fill: t.text }),
        text(left, 160, purpose[1], { size: 15.5, fill: t.text }),
      ]
    : [
        text(left, 60, `${name1} · Rynia Studios`, { size: 30, weight: 720, fill: t.text, spacing: "-0.02em" }),
        pill(w - left, 38, "Craft over bloat.", t, { solid: true, align: "right" }).svg,
        text(left, 90, purpose.join(" "), { size: 16.5, fill: t.muted }),
        `<path d="M${left} 116.5H${w - left}" stroke="${t.border}"/>`,
      ];

  const caption = mobile
    ? [text(left, h - 24, facts, { size: 12.5, fill: t.muted, mono: true })]
    : [
        text(left, h - 25, title, { size: 12, fill: t.muted, mono: true }),
        text(w - left, h - 25, facts, { size: 12, fill: t.muted, mono: true, anchor: "end" }),
      ];

  return card({
    w, h, t, style: "",
    label: `Muharrem Özmen, Rynia Studios. Craft over bloat. ${purpose.join(" ")}. Animated example diagram: ${title}, ${facts}.`,
    body: [
      ...header,
      `<svg class="wp-root" x="${left}" y="${top}" width="${inner}" height="${dh}" viewBox="${crop.x} ${crop.y} ${cw} ${ch}">`,
      inside,
      brand.trim(),
      `</svg>`,
      ...caption,
    ].join("\n"),
  });
}

// ---------------------------------------------------------------- live data

const isOlder = (release, target) => {
  const [a, b] = [release, target].map((v) => v.replace(/^v/, "").split(/[.-]/).slice(0, 3).map(Number));
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] < b[i];
  return false;
};

async function github(path) {
  const headers = { Accept: "application/vnd.github+json", "User-Agent": "profile-card-builder" };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const base = process.env.GITHUB_API_URL ?? "https://api.github.com";
  const res = await fetch(`${base}/${path}`, { headers, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** Refreshes `data` in place. A request that fails, or answers nonsense, leaves its old value alone. */
async function refresh(data) {
  const count = (n) => {
    if (!Number.isInteger(n) || n < 0) throw new Error(`unexpected count ${n}`);
    return n;
  };
  const jobs = [
    ["repos/Rynia/wirepulse", (r) => {
      const next = { stars: count(r.stargazers_count), forks: count(r.forks_count) };
      Object.assign(data.wirepulse, next);
    }],
    ["repos/Rynia/wirepulse/releases/latest", (r) => {
      if (!/^v\d+\.\d+\.\d+$/.test(r.tag_name)) throw new Error(`unexpected tag ${r.tag_name}`);
      data.wirepulse.release = r.tag_name;
    }],
    ...PULLS.map(({ key }) => [`repos/${key.replace("#", "/pulls/")}`, (pr) => {
      const status = pr.merged ? "merged" : pr.state === "open" && pr.draft ? "draft" : pr.state;
      if (!Object.hasOwn(STATUS, status)) throw new Error(`unexpected state ${status}`);
      data.pulls[key] = status;
    }]),
  ];
  await Promise.all(jobs.map(async ([path, apply]) => {
    try {
      apply(await github(path));
    } catch (error) {
      console.warn(`${process.env.GITHUB_ACTIONS ? "::warning::" : ""}${path}: ${error.message}, keeping the last known value`);
    }
  }));
}

// ---------------------------------------------------------------- main

function write(file, content) {
  const path = join(CARDS, file);
  let old;
  try { old = readFileSync(path, "utf8").replaceAll("\r\n", "\n"); } catch { /* new file */ }
  if (old !== content) writeFileSync(path, content);
  console.log(`${old === content ? "unchanged" : "written  "} ${file}`);
}

mkdirSync(CARDS, { recursive: true });

if (process.argv.includes("--hero")) {
  await buildHero();
} else {
  const data = JSON.parse(readFileSync(DATA_FILE, "utf8"));
  const before = JSON.stringify(data);
  if (!process.argv.includes("--offline")) await refresh(data);
  if (JSON.stringify(data) !== before) writeFileSync(DATA_FILE, JSON.stringify(data, null, 2) + "\n");

  write("02-discord.svg", discordCard(false));
  write("02-discord-mobile.svg", discordCard(true));
  for (const [name, t] of Object.entries(THEMES)) {
    write(`03-wirepulse-${name}.svg`, wirepulseCard(t, data.wirepulse));
    write(`04-vibebrake-${name}.svg`, vibebrakeCard(t));
    write(`05-open-source-${name}.svg`, openSourceCard(t, data.pulls));
    write(`06-selected-work-${name}.svg`, selectedWorkCard(t));
  }
}
