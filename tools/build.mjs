// README 그림 생성기 — 신문 1면 구성. 글자를 글꼴 윤곽(path)으로 바꿔 어느 기기에서나 같은 모양으로 보이게 한다.
// 실행: cd tools && npm i && node build.mjs  →  ../assets/*.svg (밝은 화면용 · 어두운 화면용)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import opentype from "opentype.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, "..", "assets");
const NM = path.join(here, "node_modules");
// woff는 표마다 압축돼 있다 — opentype.js의 내장 해제기가 일부 파일에서 실패해 node zlib로 직접 풀어 넘긴다.
function unwoff(b) {
  if (b.toString("latin1", 0, 4) !== "wOFF") return b;
  const num = b.readUInt16BE(12);
  const tabs = [];
  for (let i = 0; i < num; i++) {
    const o = 44 + i * 20;
    const off = b.readUInt32BE(o + 4), comp = b.readUInt32BE(o + 8), orig = b.readUInt32BE(o + 12);
    const raw = b.subarray(off, off + comp);
    tabs.push({ tag: b.subarray(o, o + 4), sum: b.readUInt32BE(o + 16), data: comp < orig ? zlib.inflateSync(raw) : raw });
  }
  const head = Buffer.alloc(12 + num * 16);
  b.copy(head, 0, 4, 8);
  head.writeUInt16BE(num, 4);
  const es = Math.floor(Math.log2(num));
  head.writeUInt16BE(2 ** es * 16, 6); head.writeUInt16BE(es, 8); head.writeUInt16BE(num * 16 - 2 ** es * 16, 10);
  let off = head.length;
  const body = [];
  tabs.forEach((t, i) => {
    const o = 12 + i * 16;
    t.tag.copy(head, o); head.writeUInt32BE(t.sum, o + 4); head.writeUInt32BE(off, o + 8); head.writeUInt32BE(t.data.length, o + 12);
    const pad = (4 - (t.data.length % 4)) % 4;
    body.push(t.data, Buffer.alloc(pad));
    off += t.data.length + pad;
  });
  return Buffer.concat([head, ...body]);
}
const load = (p) => {
  const b = unwoff(fs.readFileSync(path.join(NM, p)));
  return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
};
const P = "pretendard/dist/public/static/Pretendard-";
const J = "@fontsource/jetbrains-mono/files/jetbrains-mono-latin-";
const R = load(P + "Regular.otf");
const FONT = {
  r: [R],
  m: [load(P + "Medium.otf"), R],
  sb: [load(P + "SemiBold.otf"), R],
  b: [load(P + "Bold.otf"), R],
  mono: [load(J + "400-normal.woff"), R],
  monoM: [load(J + "500-normal.woff"), R],
  l: [load(P + "Light.otf"), R],
};
const pickCache = new Map();
function pick(font, ch) {
  const key = font + ch;
  if (pickCache.has(key)) return pickCache.get(key);
  const f = FONT[font].find((x) => x.charToGlyphIndex(ch) !== 0) ?? R;
  pickCache.set(key, f);
  return f;
}

const THEME = {
  light: { ink: "#141414", sub: "#5B5F66", faint: "#9A9EA6", hair: "#E2E4E8", panel: "#F6F7F8", accent: "#E5482D", onAccent: "#FFFFFF" },
  dark: { ink: "#ECEEF1", sub: "#A3A9B3", faint: "#6C737F", hair: "#2B313A", panel: "#151A21", accent: "#FF6B4A", onAccent: "#12151A" },
};
const W = 760;
const HW = 372;
const n = (v) => Math.round(v * 10) / 10;

function layout(str, { size, font = "r", ls = 0 }) {
  let x = 0;
  const parts = [];
  let prev = null;
  let prevFont = null;
  for (const ch of str) {
    const f = ch === " " ? FONT[font][0] : pick(font, ch);
    const g = f.charToGlyph(ch);
    const scale = size / f.unitsPerEm;
    if (prev && prevFont === f) {
      const k = f.getKerningValue(prev, g);
      // 고정폭 글꼴은 자간 보정이 없어야 하고, 그 밖에도 터무니없는 값(글자 크기의 15% 초과)은 버린다
      if (!font.startsWith("mono") && Number.isFinite(k) && Math.abs(k * scale) < size * 0.15) x += k * scale;
    }
    parts.push({ g, x });
    x += g.advanceWidth * scale + ls;
    prev = g;
    prevFont = f;
  }
  return { parts, width: x - (str.length ? ls : 0) };
}
const measure = (str, o) => layout(str, o).width;
// opentype.js의 toPathData가 일부 좌표를 NaN으로 적는 일이 있어 명령을 직접 적는다.
function pathData(p) {
  let d = "";
  for (const c of p.commands) {
    if (c.type === "Z") d += "Z";
    else if (c.type === "M" || c.type === "L") d += c.type + n(c.x) + " " + n(c.y);
    else if (c.type === "Q") d += "Q" + n(c.x1) + " " + n(c.y1) + " " + n(c.x) + " " + n(c.y);
    else if (c.type === "C") d += "C" + n(c.x1) + " " + n(c.y1) + " " + n(c.x2) + " " + n(c.y2) + " " + n(c.x) + " " + n(c.y);
  }
  if (d.includes("NaN")) throw new Error("NaN in glyph path");
  return d;
}
function T(str, { x, y, size, font = "r", fill, anchor = "start", ls = 0, attrs = "", max }) {
  const { parts, width } = layout(str, { size, font, ls });
  if (max && width > max) console.warn(`  ! 넘침 ${Math.round(width)}>${max}: ${str}`);
  const x0 = anchor === "end" ? x - width : anchor === "middle" ? x - width / 2 : x;
  const d = parts.map((p) => pathData(p.g.getPath(x0 + p.x, y, size))).join("");
  return `<path d="${d}" fill="${fill}"${attrs ? " " + attrs : ""}/>`;
}
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
function svg(w, h, title, body, css = "") {
  const style = css ? `<style>${css.replace(/\s+/g, " ")}</style>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(title)}"><title>${esc(title)}</title>${style}${body}</svg>\n`;
}
const motion = (css) => `@media (prefers-reduced-motion: no-preference){${css}}`;
const rect = (x, y, w, h, fill, extra = "") => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}"${extra ? " " + extra : ""}/>`;
const panel = (c, w, h) => `<rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="10" fill="${c.panel}" stroke="${c.hair}"/>`;
const figcap = (c, t, w) => T(t, { x: 20, y: 28, size: 11, font: "mono", fill: c.faint, ls: 0.6, max: w - 40 });

// ───────── 첫 화면 + 흐르는 띠
function masthead(c) {
  const H = 250;
  let s = "";
  s += '<rect class="blink" x="0" y="11" width="9" height="9" fill="' + c.accent + '"/>';
  s += T("BUILD IN PROGRESS", { x: 20, y: 20, size: 13, font: "monoM", fill: c.sub, ls: 2.4 });
  s += T("PRODUCT ENGINEER", { x: W, y: 20, size: 13, font: "mono", fill: c.faint, ls: 2.4, anchor: "end" });
  s += T("김태민", { x: -3, y: 126, size: 84, font: "b", fill: c.ink, ls: -2 });
  s += T("Kyle Kim", { x: measure("김태민", { size: 84, font: "b", ls: -2 }) + 20, y: 126, size: 30, font: "l", fill: c.faint });
  s += T("프로덕트 엔지니어 · Java/Spring 백엔드", { x: 0, y: 174, size: 22, font: "m", fill: c.ink });
  s += T("2025.03 ~ 현재", { x: W, y: 104, size: 13, font: "mono", fill: c.faint, anchor: "end" });
  s += T("회사 3곳 · 제품 7개", { x: W, y: 128, size: 16, font: "sb", fill: c.ink, anchor: "end" });
  s += T("외주 1 · 개인 프로젝트 5", { x: W, y: 150, size: 13, fill: c.sub, anchor: "end" });
  const ty = 204;
  const th = 40;
  const items = ["10초 걸리던 조회를 1초 아래로", "메신저를 끊은 1바이트", "동시에 눌러도 승인은 한 번", "배포 228회, 실패 11회는 이전 버전이 받아냄", "사내 AI 검색을 엿새 만에 직원에게 공개", "5인 팀 신규 SaaS의 PL · PM"];
  const line = items.join("     /     ") + "     /     ";
  const L = measure(line, { size: 15, font: "m" });
  s += '<rect x="0.5" y="' + (ty + 0.5) + '" width="' + (W - 1) + '" height="' + (th - 1) + '" rx="8" fill="' + c.panel + '" stroke="' + c.hair + '"/>';
  s += '<clipPath id="tk"><rect x="84" y="' + ty + '" width="' + (W - 96) + '" height="' + th + '"/></clipPath>';
  s += '<g clip-path="url(#tk)"><g class="tick">' + [0, 1, 2].map((i) => T(line, { x: 96 + L * i, y: ty + 25, size: 15, font: "m", fill: c.ink })).join("") + "</g></g>";
  s += '<circle class="blink" cx="20" cy="' + (ty + 20) + '" r="4" fill="' + c.accent + '"/>';
  s += T("최근", { x: 32, y: ty + 25, size: 14, font: "sb", fill: c.accent });
  s += rect(72, ty + 10, 1, th - 20, c.hair);
  const css = motion(".blink{animation:b 1.4s steps(2,jump-none) infinite}@keyframes b{to{opacity:.15}}.tick{animation:t " + Math.round(L / 42) + "s linear infinite}@keyframes t{to{transform:translateX(-" + n(L) + "px)}}");
  return svg(W, H, "김태민 Kyle Kim. 프로덕트 엔지니어, Java/Spring 백엔드. 회사 3곳, 제품 7개, 외주 1, 개인 프로젝트 5. 최근: " + items.join(", "), s, css);
}

// ───────── 칸 머리
function section(c, no, ko, en) {
  let s = T(no, { x: 0, y: 36, size: 13, font: "monoM", fill: c.accent, ls: 1.5 });
  s += T(ko, { x: 36, y: 37, size: 21, font: "sb", fill: c.ink });
  const a = 36 + measure(ko, { size: 21, font: "sb" }) + 18;
  const ew = measure(en, { size: 12, font: "mono", ls: 0.6 });
  s += rect(a, 30, W - a - ew - 16, 1, c.hair);
  s += T(en, { x: W, y: 35, size: 12, font: "mono", fill: c.faint, anchor: "end", ls: 0.6 });
  return svg(W, 54, ko, s);
}

// ───────── 1면 톱 — 응답 시간
function lead(c) {
  const H = 372;
  let s = panel(c, W, H);
  s += T("대표 사례 · 성능", { x: 32, y: 52, size: 14, font: "sb", fill: c.accent, ls: 0.5 });
  s += T("10초 걸리던 조회,", { x: 30, y: 112, size: 42, font: "b", fill: c.ink, ls: -1.2, max: 410 });
  s += T("1초 아래로", { x: 30, y: 166, size: 42, font: "b", fill: c.ink, ls: -1.2 });
  s += rect(32, 204, 40, 2, c.accent);
  s += T("추론으로 고친 첫 수정은 운영에서 그대로였다.", { x: 32, y: 244, size: 16, font: "r", fill: c.sub, max: 410 });
  s += T("구간을 재 보니 원인은 SQL 한 번이었다.", { x: 32, y: 270, size: 16, font: "r", fill: c.sub });
  s += T("멀티테넌트 B2B SaaS · 운영 서버 Server-Timing 실측", { x: 32, y: 334, size: 12, font: "m", fill: c.faint });
  // 그림
  const fx = 472;
  const fw = 256;
  s += rect(fx - 26, 36, 1, H - 72, c.hair);
  s += T("응답 시간", { x: fx, y: 52, size: 12, font: "mono", fill: c.faint, ls: 1 });
  s += `<defs><pattern id="hx" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="${c.ink}"/><rect width="1.6" height="6" fill="${c.panel}"/></pattern></defs>`;
  s += T("고치기 전", { x: fx, y: 92, size: 14, font: "m", fill: c.sub });
  s += T("10.1초", { x: fx + fw, y: 92, size: 20, font: "monoM", fill: c.ink, anchor: "end" });
  s += rect(fx, 104, fw, 34, c.hair);
  const dbw = n((fw * 9.18) / 10.1);
  s += `<g class="g1">${rect(fx, 104, fw, 34, c.faint)}${rect(fx, 104, dbw, 34, "url(#hx)")}</g>`;
  s += rect(fx, 146, dbw, 1, c.sub) + rect(fx, 142, 1, 9, c.sub) + rect(fx + dbw - 1, 142, 1, 9, c.sub);
  s += T("DB 구간 9.18초 · SQL 한 번", { x: fx, y: 168, size: 12, font: "mono", fill: c.sub });
  s += T("고친 뒤", { x: fx, y: 226, size: 14, font: "m", fill: c.sub });
  s += T("1초 아래", { x: fx + fw, y: 226, size: 20, font: "b", fill: c.accent, anchor: "end" });
  s += rect(fx, 238, fw, 34, c.hair);
  s += rect(fx, 238, n((fw * 0.95) / 10.1), 34, c.accent, 'class="g2"');
  [0, 5, 10].forEach((t) => {
    const x = fx + (fw * t) / 10.1;
    s += rect(x, 280, 1, 6, c.faint) + T(String(t), { x: x + (t === 0 ? 0 : -3), y: 302, size: 11, font: "mono", fill: c.faint });
  });
  s += T("초", { x: fx + fw, y: 302, size: 11, fill: c.faint, anchor: "end" });
  const css =
    `.g1,.g2{transform-box:fill-box;transform-origin:0 50%}` +
    motion(`.g1{animation:g1 8s linear infinite}.g2{animation:g2 8s linear infinite}
      @keyframes g1{0%{transform:scaleX(0)}62%,96%{transform:scaleX(1)}100%{transform:scaleX(0)}}
      @keyframes g2{0%{transform:scaleX(0)}6%,96%{transform:scaleX(1)}100%{transform:scaleX(0)}}`);
  return svg(W, H, "대표 사례, 성능. 10초 걸리던 조회, 1초 아래로. 고치기 전 10.1초 가운데 DB 구간 9.18초, 고친 뒤 1초 아래.", s, css);
}

// ───────── 반 단 그림들
const HH = 216;
function bytes(c) {
  let s = panel(c, HW, HH) + figcap(c, "그림 · STOMP 프레임의 끝", HW);
  const cells = ["…", "0A", "0A", "00"];
  const cw = 52;
  const gap = 8;
  const x0 = HW - 20 - (cw * 4 + gap * 3);
  const rows = [
    ["보낸 프레임", "66바이트", 52, false],
    ["받은 프레임", "65바이트", 126, true],
  ];
  rows.forEach(([a, b, y, cut], r) => {
    s += T(a, { x: 20, y: y + 22, size: 13, font: "m", fill: c.sub });
    s += T(b, { x: 20, y: y + 42, size: 14, font: "monoM", fill: cut ? c.accent : c.ink });
    cells.forEach((t, i) => {
      const x = x0 + i * (cw + gap);
      const last = cut && i === 3;
      const d = (r * 4 + i) * 0.28;
      if (last) {
        s += `<rect x="${x + 0.5}" y="${y + 0.5}" width="${cw}" height="${cw}" fill="none" stroke="${c.accent}" stroke-width="1.5" stroke-dasharray="4 4"/>`;
        s += T(t, { x: x + cw / 2, y: y + 33, size: 17, font: "monoM", fill: c.accent, anchor: "middle", attrs: `class="cut" opacity=".25" style="animation-delay:${d}s"` });
      } else {
        s += `<g class="cell" style="animation-delay:${d}s"><rect x="${x + 0.5}" y="${y + 0.5}" width="${cw}" height="${cw}" fill="none" stroke="${c.ink}"/>${T(t, { x: x + cw / 2, y: y + 33, size: 17, font: "monoM", fill: i === 0 ? c.faint : c.ink, anchor: "middle" })}</g>`;
      }
    });
  });
  const css = motion(`.cell{animation:cl 5.6s linear infinite both}.cut{animation:ct 5.6s linear infinite both}
    @keyframes cl{0%{opacity:.18}4%,82%{opacity:1}90%,100%{opacity:.18}}
    @keyframes ct{0%{opacity:0}4%,14%{opacity:1}22%,100%{opacity:0}}`);
  return svg(HW, HH, "STOMP 프레임의 끝. 보낸 프레임은 66바이트, 받은 프레임은 65바이트. 마지막 NULL 바이트 00이 잘렸다.", s, css);
}

function race(c) {
  let s = panel(c, HW, HH) + figcap(c, "그림 · 두 승인 요청의 경합", HW);
  const gx = 176;
  const ya = 78;
  const yb = 146;
  const gy = (ya + yb) / 2;
  s += T("승인 A", { x: 20, y: ya + 5, size: 14, font: "m", fill: c.ink });
  s += T("승인 B", { x: 20, y: yb + 5, size: 14, font: "m", fill: c.ink });
  s += `<path d="M74 ${ya}H${gx - 40}L${gx - 8} ${gy - 6}M74 ${yb}H${gx - 40}L${gx - 8} ${gy + 6}" fill="none" stroke="${c.faint}"/>`;
  s += rect(gx - 6, gy - 26, 12, 52, c.ink);
  s += `<path d="M${gx + 8} ${gy - 6}L${gx + 40} ${ya}H${gx + 72}" fill="none" stroke="${c.accent}" stroke-width="1.6"/>`;
  s += `<path d="M${gx + 8} ${gy + 6}L${gx + 40} ${yb}H${gx + 72}" fill="none" stroke="${c.faint}" stroke-dasharray="3 4"/>`;
  s += T("1행 갱신", { x: HW - 20, y: ya - 4, size: 13, font: "m", fill: c.accent, anchor: "end" });
  s += T("200", { x: HW - 20, y: ya + 18, size: 18, font: "monoM", fill: c.accent, anchor: "end" });
  s += T("0행 갱신", { x: HW - 20, y: yb - 4, size: 13, font: "m", fill: c.faint, anchor: "end" });
  s += T("409", { x: HW - 20, y: yb + 18, size: 18, font: "monoM", fill: c.faint, anchor: "end" });
  s += T("UPDATE … WHERE 상태 = 대기", { x: gx, y: 198, size: 11, font: "mono", fill: c.sub, anchor: "middle" });
  s += `<circle class="ra" cx="74" cy="${ya}" r="4.5" fill="${c.accent}"/><circle class="rb" cx="74" cy="${yb}" r="4.5" fill="${c.sub}"/>`;
  const dx1 = gx - 40 - 74;
  const dx2 = gx - 8 - 74;
  const dy = gy - 6 - ya;
  const css = motion(`.ra{animation:ra 3.6s linear infinite}.rb{animation:rb 3.6s linear infinite}
    @keyframes ra{0%{transform:translate(0,0)}22%{transform:translate(${dx1}px,0)}36%{transform:translate(${dx2}px,${dy}px)}44%{transform:translate(${dx2 + 16}px,${dy}px)}58%{transform:translate(${dx2 + 48}px,0)}72%,88%{opacity:1;transform:translate(${dx2 + 80}px,0)}100%{opacity:0;transform:translate(${dx2 + 80}px,0)}}
    @keyframes rb{0%{transform:translate(0,0)}22%{transform:translate(${dx1}px,0)}38%{opacity:1;transform:translate(${dx2}px,${-dy}px)}46%{opacity:.5;transform:translate(${dx2 - 10}px,${-dy}px)}52%{opacity:1;transform:translate(${dx2}px,${-dy}px)}62%,100%{opacity:0;transform:translate(${dx2}px,${-dy}px)}}`);
  return svg(HW, HH, "두 승인 요청의 경합. 같은 조건부 UPDATE를 지나 하나는 1행 갱신으로 200, 다른 하나는 0행 갱신으로 409.", s, css);
}

function timeline(c) {
  let s = panel(c, HW, HH) + figcap(c, "그림 · 장애에서 복구까지", HW);
  const x0 = 24;
  const x1 = HW - 24;
  const y = 122;
  const at = (m) => n(x0 + ((x1 - x0) * m) / 530);
  s += T("약 9시간", { x: 20, y: 76, size: 30, font: "b", fill: c.ink });
  s += rect(x0, y, x1 - x0, 1, c.faint);
  s += rect(x0, y - 1, x1 - x0, 3, c.ink, 'class="tl"');
  [[0, false], [57, false], [73, false], [530, true]].forEach(([m, hit]) => {
    s += `<circle ${hit ? 'class="hit" ' : ""}cx="${at(m)}" cy="${y + 0.5}" r="${hit ? 6 : 4}" fill="${hit ? c.accent : c.ink}"/>`;
  });
  s += `<circle class="ring" cx="${at(530)}" cy="${y + 0.5}" r="6" fill="none" stroke="${c.accent}" stroke-width="1.5"/>`;
  s += T("18:20", { x: x0, y: y + 30, size: 13, font: "monoM", fill: c.ink });
  s += T("로그인 401", { x: x0, y: y + 50, size: 12, fill: c.sub });
  s += T("19:17 · 19:33", { x: at(57) + 26, y: y + 30, size: 13, font: "mono", fill: c.sub });
  s += T("수정 두 번, 다시 멈춤", { x: at(57) + 26, y: y + 50, size: 12, fill: c.sub });
  s += T("03:10", { x: x1, y: y + 30, size: 13, font: "monoM", fill: c.accent, anchor: "end" });
  s += T("복구", { x: x1, y: y + 50, size: 12, font: "m", fill: c.accent, anchor: "end" });
  const css =
    `.tl{transform-box:fill-box;transform-origin:0 50%}.ring{transform-box:fill-box;transform-origin:center;opacity:0}` +
    motion(`.tl{animation:tl 7s cubic-bezier(.3,.5,.3,1) infinite}.ring{animation:rg 7s ease-out infinite}
      @keyframes tl{0%{transform:scaleX(0)}55%,94%{transform:scaleX(1)}100%{transform:scaleX(0)}}
      @keyframes rg{0%,54%{opacity:0;transform:scale(1)}56%{opacity:.9;transform:scale(1)}80%,100%{opacity:0;transform:scale(3.2)}}`);
  return svg(HW, HH, "장애에서 복구까지 약 9시간. 18:20 로그인 401, 19:17과 19:33 수정 두 번 뒤 다시 멈춤, 03:10 복구.", s, css);
}

function span(c) {
  let s = panel(c, HW, HH) + figcap(c, "그림 · 마이그레이션이 돌지 않은 날", HW);
  s += T("127", { x: 18, y: 98, size: 60, font: "monoM", fill: c.ink, ls: -3 });
  s += T("일", { x: 132, y: 98, size: 22, font: "b", fill: c.ink });
  s += T("중복 대화방 17쌍", { x: HW - 20, y: 78, size: 14, font: "m", fill: c.accent, anchor: "end" });
  s += T("손실 없이 병합", { x: HW - 20, y: 98, size: 13, fill: c.sub, anchor: "end" });
  const x0 = 20;
  const pitch = (HW - 40) / 127;
  for (let i = 0; i < 127; i++) {
    const x = n(x0 + i * pitch);
    s += rect(x, 124, 1.5, 28, c.hair);
    s += `<rect class="tk" x="${x}" y="124" width="1.5" height="28" fill="${c.ink}" style="animation-delay:${n(i * 0.035)}s"/>`;
  }
  s += T("2026.03.19", { x: x0, y: 178, size: 12, font: "mono", fill: c.sub });
  s += T("07.24", { x: HW - 20, y: 178, size: 12, font: "mono", fill: c.sub, anchor: "end" });
  s += T("오류도 나지 않았다", { x: HW / 2, y: 178, size: 12, fill: c.faint, anchor: "middle" });
  const css = motion(`.tk{animation:tk 8s linear infinite both}@keyframes tk{0%{opacity:0}1%,84%{opacity:1}90%,100%{opacity:0}}`);
  return svg(HW, HH, "운영 마이그레이션이 돌지 않은 127일, 2026년 3월 19일부터 7월 24일까지. 중복 대화방 17쌍을 손실 없이 병합.", s, css);
}

function gate(c) {
  let s = panel(c, HW, HH) + figcap(c, "그림 · AI가 쓴 코드가 지나는 길", HW);
  const y = 96;
  const gx = 196;
  s += T("에이전트", { x: 20, y: 62, size: 13, font: "m", fill: c.sub });
  s += T("CI 관문", { x: gx, y: 62, size: 13, font: "sb", fill: c.ink, anchor: "middle" });
  s += T("운영", { x: HW - 20, y: 62, size: 13, font: "m", fill: c.sub, anchor: "end" });
  s += rect(20, y, HW - 40, 1, c.faint);
  s += rect(gx - 5, y - 22, 10, 44, c.ink);
  s += `<path d="M${gx} ${y + 24}V${y + 62}" fill="none" stroke="${c.accent}" stroke-dasharray="3 4"/>`;
  for (let i = 0; i < 6; i++) {
    const blocked = i % 3 === 1;
    s += `<circle class="${blocked ? "bk" : "ok"}" cx="20" cy="${y + 0.5}" r="4.5" fill="${blocked ? c.accent : c.ink}" opacity="0" style="animation-delay:${n(i * 1)}s"/>`;
  }
  s += T("배포 전에 멈춘 실행", { x: gx, y: 182, size: 13, font: "m", fill: c.accent, anchor: "middle" });
  s += T("103건", { x: gx, y: 204, size: 18, font: "b", fill: c.accent, anchor: "middle" });
  s += T("사람 코드와", { x: HW - 20, y: 134, size: 12, fill: c.sub, anchor: "end" });
  s += T("같은 검사", { x: HW - 20, y: 152, size: 12, fill: c.sub, anchor: "end" });
  const run = HW - 40;
  const mid = gx - 20;
  const css = motion(`.ok{animation:ok 6s linear infinite}.bk{animation:bk 6s linear infinite}
    @keyframes ok{0%{opacity:0;transform:translateX(0)}3%{opacity:1}50%{opacity:1;transform:translateX(${run}px)}54%,100%{opacity:0;transform:translateX(${run}px)}}
    @keyframes bk{0%{opacity:0;transform:translate(0,0)}3%{opacity:1}26%{transform:translate(${mid - 10}px,0)}30%{transform:translate(${mid - 18}px,0)}34%{transform:translate(${mid - 10}px,0)}38%{opacity:1;transform:translate(${mid}px,26px)}50%{opacity:1;transform:translate(${mid}px,58px)}54%,100%{opacity:0;transform:translate(${mid}px,58px)}}`);
  return svg(HW, HH, "AI가 쓴 코드가 지나는 길. 에이전트가 쓴 코드도 사람 코드와 같은 CI 관문을 지나야 운영에 나간다. 배포 전에 멈춘 실행 103건.", s, css);
}

function career(c) {
  let s = panel(c, HW, HH) + figcap(c, "그림 · 걸어온 길", HW);
  const rows = [
    ["2024.08", "자바 백엔드 과정", "파이널 프로젝트 팀장"],
    ["2025.03", "굳센", "백엔드, 유일한 개발자"],
    ["2025.07", "베오", "풀스택, 교육사업 PM"],
    ["2025.12", "바로인터랙티브", "풀스택, 신규 SaaS PL · PM"],
  ];
  const lx = 96;
  const y0 = 58;
  const step = 43;
  s += rect(lx, y0, 1, step * 3, c.hair);
  s += rect(lx - 0.5, y0, 2, step * 3, c.ink, 'class="cl"');
  rows.forEach(([d, a, b], i) => {
    const y = y0 + i * step;
    const now = i === rows.length - 1;
    s += T(d, { x: 20, y: y + 5, size: 12, font: "mono", fill: now ? c.accent : c.sub });
    s += `<circle cx="${lx + 0.5}" cy="${y}" r="${now ? 5.5 : 4}" fill="${now ? c.accent : c.ink}"/>`;
    if (now) s += `<circle class="ring" cx="${lx + 0.5}" cy="${y}" r="5.5" fill="none" stroke="${c.accent}" stroke-width="1.5"/>`;
    s += T(a, { x: lx + 20, y: y + 1, size: 15, font: "sb", fill: c.ink });
    s += T(b, { x: lx + 20, y: y + 19, size: 12, fill: c.sub });
  });
  const css =
    `.cl{transform-box:fill-box;transform-origin:50% 0}.ring{transform-box:fill-box;transform-origin:center;opacity:0}` +
    motion(`.cl{animation:cl 7s cubic-bezier(.4,.2,.3,1) infinite}.ring{animation:cr 7s ease-out infinite}
      @keyframes cl{0%{transform:scaleY(0)}45%,94%{transform:scaleY(1)}100%{transform:scaleY(0)}}
      @keyframes cr{0%,45%{opacity:0;transform:scale(1)}47%{opacity:.9}72%,100%{opacity:0;transform:scale(3.2)}}`);
  return svg(HW, HH, "걸어온 길. " + rows.map((r) => r.join(" ")).join(". "), s, css);
}

// ───────── 배포 228회
function deploy(c) {
  const H = 232;
  let s = panel(c, W, H) + figcap(c, "그림 · 무중단 배포 이후 배포 잡 228회", W);
  const cols = 38;
  const pitch = 18.6;
  const x0 = (W - (cols * pitch - 5.6)) / 2;
  const y0 = 46;
  for (let i = 0; i < 228; i++) {
    const fail = i >= 217;
    const x = n(x0 + (i % cols) * pitch);
    const y = n(y0 + Math.floor(i / cols) * pitch);
    s += fail
      ? `<rect class="dc" x="${x + 0.75}" y="${y + 0.75}" width="11.5" height="11.5" fill="none" stroke="${c.accent}" stroke-width="1.5" style="animation-delay:${n(i * 0.02)}s"/>`
      : `<rect class="dc" x="${x}" y="${y}" width="13" height="13" fill="${c.ink}" style="animation-delay:${n(i * 0.02)}s"/>`;
  }
  const ly = 184;
  s += rect(x0, ly - 11, 13, 13, c.ink);
  s += T("새 버전으로 전환 217", { x: x0 + 22, y: ly, size: 14, font: "m", fill: c.ink });
  s += `<rect x="${n(x0 + 196.75)}" y="${ly - 10.25}" width="11.5" height="11.5" fill="none" stroke="${c.accent}" stroke-width="1.5"/>`;
  s += T("서버 단계 실패 11 · 이전 버전이 계속 서비스", { x: x0 + 218, y: ly, size: 14, font: "m", fill: c.accent });
  s += T("칸의 자리는 실제 순서가 아니라 횟수만 나타낸다", { x: x0, y: ly + 26, size: 11, fill: c.faint });
  // blue/green
  const bx = W - x0 - 150;
  s += `<rect x="${n(bx) + 0.5}" y="${ly - 16.5}" width="70" height="28" fill="none" stroke="${c.ink}"/><rect x="${n(bx) + 80.5}" y="${ly - 16.5}" width="70" height="28" fill="none" stroke="${c.ink}"/>`;
  s += rect(bx + 1, ly - 16, 69, 27, c.ink, 'class="sa"') + rect(bx + 81, ly - 16, 69, 27, c.ink, 'class="sb" opacity="0"');
  s += T("blue", { x: bx + 35, y: ly + 2, size: 13, font: "monoM", fill: c.panel, anchor: "middle", attrs: 'class="ta"' });
  s += T("green", { x: bx + 115, y: ly + 2, size: 13, font: "monoM", fill: c.ink, anchor: "middle", attrs: 'class="tb"' });
  s += T("nginx가 한 칸으로만 보낸다", { x: bx + 150, y: ly + 26, size: 11, fill: c.faint, anchor: "end" });
  const css = motion(`.dc{animation:dc 10s linear infinite both}@keyframes dc{0%{opacity:.12}1.5%,88%{opacity:1}94%,100%{opacity:.12}}
    .sa{animation:sa 6s steps(1) infinite}.sb{animation:sb 6s steps(1) infinite}.ta{animation:ta 6s steps(1) infinite}.tb{animation:tb 6s steps(1) infinite}
    @keyframes sa{0%{opacity:1}50%{opacity:0}}@keyframes sb{0%{opacity:0}50%{opacity:1}}
    @keyframes ta{0%{fill:${c.panel}}50%{fill:${c.ink}}}@keyframes tb{0%{fill:${c.ink}}50%{fill:${c.panel}}}`);
  return svg(W, H, "무중단 배포 이후 배포 잡 228회. 새 버전으로 전환 217회, 서버 단계 실패 11회는 이전 버전이 계속 서비스했다.", s, css);
}

// ───────── 다음 자리
function classified(c) {
  const H = 168;
  let s = panel(c, W, H);
  s += '<circle class="blink" cx="36" cy="43" r="4" fill="' + c.accent + '"/>';
  s += T("다음 자리", { x: 48, y: 48, size: 14, font: "sb", fill: c.accent });
  s += T("Java · Spring 백엔드를 중심으로", { x: 32, y: 92, size: 28, font: "b", fill: c.ink, ls: -0.6 });
  s += T("제품 전체를 맡는 자리를 찾고 있습니다", { x: 32, y: 128, size: 28, font: "b", fill: c.ink, ls: -0.6, max: 690 });
  s += T("자사 서비스를 만드는 팀 · 제안, 기획, 설계, 개발, 배포, 운영", { x: W - 32, y: 48, size: 13, fill: c.sub, anchor: "end" });
  const css = motion(".blink{animation:b 1.4s steps(2,jump-none) infinite}@keyframes b{to{opacity:.15}}");
  return svg(W, H, "다음 자리. Java · Spring 백엔드를 중심으로 제품 전체를 맡는 자리를 찾고 있습니다. 자사 서비스를 만드는 팀.", s, css);
}

// ───────── 연표 — 어느 회사에서 무엇을 만들었나
function chronicle(c) {
  const M0 = [2024, 8];
  const m = (y, mo) => (y - M0[0]) * 12 + (mo - M0[1]);
  const NOW = m(2026, 12) + 0.3;
  const END = 29;
  const groups = [
    ["교육", "2024.08 ~ 2025.02", [["자바 백엔드 과정 · OneStack 팀장", m(2024, 8), m(2025, 3), "line"]]],
    ["굳센", "백엔드 · 유일한 개발자", [["강의·전자책 커머스", m(2025, 3), m(2025, 7) + 0.5, "ink"], ["인사 업무 자동화 3종", m(2025, 6), m(2025, 7) + 0.5, "ink"]]],
    ["베오", "풀스택 · 교육사업 PM", [["셀러 KPI 플랫폼", m(2025, 7) + 0.5, m(2025, 12), "ink"], ["데이터 수집 크롬 확장 2종", m(2025, 9), m(2025, 10), "ink"]]],
    ["바로인터랙티브", "풀스택 · 신규 SaaS PL · PM", [["멀티테넌트 B2B SaaS · 1인 개발 · 운영", m(2025, 12), m(2026, 9), "ink"], ["사내 ERP · 메신저 · 통합 로그인 · AI 검색", m(2026, 3), NOW, "ink", true], ["신규 SaaS · 랜딩 에디터 + CRM", m(2026, 7), NOW, "ink", true]]],
    ["외주", "1인 기획 · 개발 · 운영", [["세무회계 현 · 홈페이지 + CRM", m(2026, 6), m(2026, 11), "hatch"]]],
    ["개인", "", [["PlanFlow · 협업 서비스", m(2026, 2), m(2026, 8), "line"], ["kyle-story", m(2026, 6), NOW, "line", true], ["devrun", m(2026, 9), m(2026, 10), "line"], ["AI Session", m(2026, 10), m(2026, 12), "line"], ["한양 · 경복궁 3D 웹", m(2026, 11), NOW, "line", true]]],
  ];
  const px0 = 150;
  const px1 = W - 22;
  const X = (v) => n(px0 + ((px1 - px0) * v) / END);
  const rh = 25;
  const top = 78;
  const rows = groups.reduce((a, g) => a + g[2].length, 0);
  const H = top + rows * rh + (groups.length - 1) * 12 + 34;
  let s = panel(c, W, H) + figcap(c, "그림 · 어느 회사에서 무엇을 만들었나", W);
  s += '<defs><pattern id="hc" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="' + c.ink + '"/><rect width="1.5" height="5" fill="' + c.panel + '"/></pattern></defs>';
  // 축
  [[2024, 8, "2024.08"], [2025, 1, "2025"], [2026, 1, "2026"]].forEach(([y, mo, t]) => {
    const x = X(m(y, mo));
    s += rect(x, 50, 1, H - 50 - 20, c.hair) + T(t, { x: x + 5, y: 60, size: 12, font: "monoM", fill: c.sub });
  });
  for (let i = 0; i <= END; i++) s += rect(X(i), 66, 1, 4, c.faint);
  s += rect(px0, 70, px1 - px0, 1, c.faint);
  let y = top;
  let css = "";
  let k = 0;
  groups.forEach(([g, role, bars], gi) => {
    if (gi) {
      s += rect(20, y - 2, W - 40, 1, c.hair);
      y += 12;
    }
    s += T(g, { x: 20, y: y + 16, size: g.length > 5 ? 13.5 : 15, font: "sb", fill: c.ink });
    if (role && bars.length > 1) s += T(role, { x: 20, y: y + 16 + rh - 4, size: 10.5, fill: c.sub, max: 128 });
    bars.forEach(([name, a, b, kind, live]) => {
      const x = X(a);
      const w = X(b) - x;
      const by = y + 6;
      const fill = kind === "ink" ? c.ink : kind === "hatch" ? "url(#hc)" : "none";
      const stroke = kind === "line" ? ' stroke="' + c.ink + '" stroke-width="1.2"' : "";
      s += '<g class="k' + k + '"><rect x="' + n(x + (kind === "line" ? 0.6 : 0)) + '" y="' + (by + (kind === "line" ? 0.6 : 0)) + '" width="' + n(w - (kind === "line" ? 1.2 : 0)) + '" height="' + (kind === "line" ? 12.8 : 14) + '" fill="' + fill + '"' + stroke + "/>" + (live ? rect(x + w - 4, by, 4, 14, c.accent) : "") + "</g>";
      const tw = measure(name, { size: 12, font: "m" });
      const right = x + w + 8 + tw < px1 + 6;
      s += T(name, { x: right ? x + w + 8 : x - 8, y: by + 11.5, size: 12, font: "m", fill: live ? c.ink : c.sub, anchor: right ? "start" : "end" });
      const p0 = n((a / END) * 58 + 2);
      const p1 = n((Math.min(b, NOW) / END) * 58 + 2);
      css += ".k" + k + "{transform-box:fill-box;transform-origin:0 50%}";
      css += motion(".k" + k + "{animation:k" + k + " 11s linear infinite}@keyframes k" + k + "{0%," + p0 + "%{transform:scaleX(0)}" + p1 + "%,95%{transform:scaleX(1)}100%{transform:scaleX(0)}}");
      k++;
      y += rh;
    });
  });
  // 지금
  const nx = X(NOW);
  s += '<g class="ph">' + rect(nx, 50, 1.5, H - 50 - 20, c.accent) + T("지금", { x: nx - 6, y: 60, size: 12, font: "sb", fill: c.accent, anchor: "end" }) + "</g>";
  const run = n(nx - px0);
  css += motion(".ph{animation:ph 11s linear infinite}@keyframes ph{0%,2%{transform:translateX(-" + run + "px)}" + n((NOW / END) * 58 + 2) + "%,95%{transform:translateX(0)}100%{transform:translateX(-" + run + "px)}}");
  // 범례
  const ly = H - 16;
  s += rect(px0, ly - 9, 18, 9, c.ink) + T("회사", { x: px0 + 24, y: ly, size: 11, fill: c.sub });
  s += rect(px0 + 62, ly - 9, 18, 9, "url(#hc)") + T("외주", { x: px0 + 86, y: ly, size: 11, fill: c.sub });
  s += '<rect x="' + (px0 + 124.5) + '" y="' + (ly - 8.5) + '" width="17" height="8" fill="none" stroke="' + c.ink + '"/>' + T("교육 · 개인", { x: px0 + 148, y: ly, size: 11, fill: c.sub });
  s += rect(px0 + 222, ly - 9, 4, 9, c.accent) + T("지금도 진행 중", { x: px0 + 232, y: ly, size: 11, fill: c.sub });
  return svg(W, H, "연표. " + groups.map(([g, , bars]) => g + ": " + bars.map((b) => b[0]).join(", ")).join(". "), s, css);
}

function pay(c) {
  let s = panel(c, HW, HH) + figcap(c, "그림 · 들어온 결제를 서버가 다시 잰다", HW);
  s += '<rect x="20.5" y="58.5" width="96" height="96" fill="none" stroke="' + c.ink + '"/>';
  s += T("PG", { x: 68, y: 100, size: 22, font: "monoM", fill: c.ink, anchor: "middle" });
  s += T("재조회", { x: 68, y: 124, size: 14, font: "m", fill: c.sub, anchor: "middle" });
  s += '<path d="M118 106H150M144 101l6 5l-6 5" fill="none" stroke="' + c.faint + '"/>';
  ["결제 상태", "주문번호", "금액", "DB 가격"].forEach((t, i) => {
    const y = 58 + i * 26;
    s += '<rect x="162.5" y="' + (y + 0.5) + '" width="16" height="16" fill="none" stroke="' + c.ink + '"/>';
    s += '<path class="ck" style="animation-delay:' + n(0.5 + i * 0.6) + 's" d="M166 ' + (y + 8.5) + 'l3.5 4l6.5 -8" fill="none" stroke="' + c.accent + '" stroke-width="2.2"/>';
    s += T(t, { x: 190, y: y + 13.5, size: 14, font: "m", fill: c.ink });
    s += T("대조", { x: HW - 20, y: y + 13.5, size: 12, fill: c.faint, anchor: "end" });
  });
  s += rect(20, 174, HW - 40, 1, c.hair);
  s += T("결제 · 구매 이력 · 판매 수", { x: 20, y: 198, size: 13, font: "m", fill: c.sub });
  s += T("한 트랜잭션", { x: HW - 20, y: 198, size: 13, font: "sb", fill: c.accent, anchor: "end", attrs: 'class="tx"' });
  const css = motion(".ck{animation:ck 5s linear infinite both}.tx{animation:tx 5s linear infinite}@keyframes ck{0%{opacity:0}3%,86%{opacity:1}92%,100%{opacity:0}}@keyframes tx{0%,58%{opacity:.2}64%,86%{opacity:1}92%,100%{opacity:.2}}");
  return svg(HW, HH, "들어온 결제를 서버가 다시 잰다. PG 재조회로 결제 상태, 주문번호, 금액, DB 가격을 대조한 뒤 한 트랜잭션으로 저장.", s, css);
}

function kpi(c) {
  let s = panel(c, HW, HH) + figcap(c, "그림 · 원본이 저장되면 계기판이 다시 돈다", HW);
  s += '<rect x="20.5" y="66.5" width="74" height="92" fill="none" stroke="' + c.ink + '"/>';
  [0, 1, 2, 3, 4].forEach((i) => (s += rect(30, 80 + i * 14, i % 2 ? 40 : 54, 2, c.faint)));
  s += T("엑셀 원본", { x: 57, y: 180, size: 12, font: "m", fill: c.sub, anchor: "middle" });
  s += '<path d="M100 112H122M116 107l6 5l-6 5" fill="none" stroke="' + c.faint + '"/>';
  s += '<circle class="pk" cx="100" cy="112" r="3.5" fill="' + c.accent + '" opacity="0"/>';
  const hs = [0.55, 0.8, 0.4, 0.95, 0.7, 0.5, 0.85, 0.6];
  hs.forEach((h, i) => {
    const x = 134 + (i % 4) * 56;
    const y = 54 + Math.floor(i / 4) * 62;
    s += '<rect x="' + (x + 0.5) + '" y="' + (y + 0.5) + '" width="48" height="52" fill="none" stroke="' + c.hair + '"/>';
    [0, 1, 2].forEach((j) => {
      const bh = n(36 * (j === 2 ? h : h * (0.5 + j * 0.2)));
      s += '<rect class="kb" style="animation-delay:' + n(i * 0.18 + j * 0.06) + 's" x="' + (x + 9 + j * 11) + '" y="' + n(y + 46 - bh) + '" width="8" height="' + bh + '" fill="' + (j === 2 ? c.ink : c.faint) + '"/>';
    });
  });
  s += T("KPI 8종 대시보드", { x: 134, y: 198, size: 13, font: "sb", fill: c.ink });
  s += T("반올림 · 0 나눗셈까지", { x: HW - 20, y: 198, size: 12, fill: c.sub, anchor: "end" });
  const css = ".kb{transform-box:fill-box;transform-origin:50% 100%}" + motion(".kb{animation:kb 5s cubic-bezier(.3,.8,.3,1) infinite both}.pk{animation:kp 5s linear infinite}@keyframes kb{0%,8%{transform:scaleY(.08)}22%,88%{transform:scaleY(1)}96%,100%{transform:scaleY(.08)}}@keyframes kp{0%{opacity:1;transform:translateX(0)}8%{opacity:1;transform:translateX(22px)}10%,100%{opacity:0;transform:translateX(22px)}}");
  return svg(HW, HH, "원본이 저장되면 계기판이 다시 돈다. 엑셀 원본에서 KPI 8종 대시보드로. 계산 규칙을 반올림과 0 나눗셈까지 맞췄다.", s, css);
}

function hanyang(c) {
  let s = panel(c, HW, HH) + figcap(c, "그림 · 장터에서 경회루까지 11개 지점(약도)", HW);
  const pts = [[34, 172], [70, 172], [102, 150], [102, 118], [140, 118], [176, 100], [214, 100], [214, 72], [258, 72], [296, 86], [330, 64]];
  // 궁궐 지붕 실루엣 — 장식
  s += '<path d="M252 150q44 -30 88 0M262 150v18h68v-18M246 152l-10 6M346 152l10 6" fill="none" stroke="' + c.faint + '" stroke-width="1.2"/>';
  s += '<path d="M' + pts.map((p) => p.join(" ")).join("L") + '" fill="none" stroke="' + c.ink + '" stroke-width="1.4" stroke-dasharray="2 5" stroke-linecap="round"/>';
  pts.forEach(([x, y], i) => (s += '<circle cx="' + x + '" cy="' + y + '" r="' + (i === 0 || i === 10 ? 5 : 3) + '" fill="' + (i === 10 ? c.accent : c.ink) + '"/>'));
  s += T("광화문 앞 장터", { x: 24, y: 196, size: 12, font: "m", fill: c.sub });
  s += T("경회루", { x: 330, y: 50, size: 13, font: "sb", fill: c.accent, anchor: "middle" });
  s += T("1907년 무렵", { x: 24, y: 72, size: 22, font: "b", fill: c.ink });
  s += T("여럿이 함께 걷는다", { x: 24, y: 94, size: 12, fill: c.sub });
  s += '<circle class="wk" cx="0" cy="0" r="5.5" fill="none" stroke="' + c.accent + '" stroke-width="2.4"/>';
  const kf = pts.map(([x, y], i) => n((i / 10) * 80) + "%{transform:translate(" + x + "px," + y + "px)}").join("") + "100%{transform:translate(330px,64px)}";
  const css = ".wk{transform:translate(330px,64px)}" + motion(".wk{animation:wk 9s linear infinite}@keyframes wk{" + kf + "}");
  return svg(HW, HH, "한양. 1907년 무렵의 경복궁을 여럿이 함께 걷는다. 광화문 앞 장터에서 경회루까지 11개 지점.", s, css);
}

function hyuntax(c) {
  let s = panel(c, HW, HH) + figcap(c, "그림 · 한 DB 위의 두 층", HW);
  const bx = 96;
  const bw = 180;
  s += '<rect x="' + (bx + 0.5) + '" y="48.5" width="' + bw + '" height="40" fill="none" stroke="' + c.ink + '"/>' + T("공개 홈페이지", { x: bx + bw / 2, y: 73, size: 14, font: "sb", fill: c.ink, anchor: "middle" });
  s += rect(bx, 104, bw, 41, c.ink) + T("직원용 CRM", { x: bx + bw / 2, y: 129, size: 14, font: "sb", fill: c.panel, anchor: "middle" });
  s += '<path d="M' + bx + " 168v22a" + bw / 2 + " 9 0 0 0 " + bw + " 0v-22" + '" fill="none" stroke="' + c.ink + '"/><ellipse cx="' + (bx + bw / 2) + '" cy="168" rx="' + bw / 2 + '" ry="9" fill="none" stroke="' + c.ink + '"/>';
  s += T("MySQL", { x: bx + bw / 2, y: 192, size: 11, font: "mono", fill: c.sub, anchor: "middle" });
  s += T("손님", { x: 20, y: 73, size: 13, font: "m", fill: c.sub });
  s += T("직원", { x: 20, y: 129, size: 13, font: "m", fill: c.sub });
  s += T("상담 신청", { x: HW - 20, y: 73, size: 12, fill: c.accent, anchor: "end" });
  s += T("고객 · 일정", { x: HW - 20, y: 129, size: 12, fill: c.sub, anchor: "end" });
  s += '<path d="M' + (bx + bw + 14) + " 84V178H" + (bx + bw + 4) + '" fill="none" stroke="' + c.faint + '" stroke-dasharray="3 4"/>';
  s += '<circle class="hd" cx="' + (bx + bw + 14) + '" cy="84" r="4" fill="' + c.accent + '"/>';
  const css = motion(".hd{animation:hd 4.5s linear infinite}@keyframes hd{0%{opacity:0;transform:translate(0,0)}6%{opacity:1}55%{opacity:1;transform:translate(0,94px)}68%{opacity:1;transform:translate(-10px,94px)}78%,100%{opacity:0;transform:translate(-10px,94px)}}");
  return svg(HW, HH, "한 DB 위의 두 층. 위는 손님이 보는 공개 홈페이지, 아래는 직원용 CRM, 둘이 한 DB를 쓴다.", s, css);
}

// ───────── 전체 글 — 글마다 카드 한 장
export const POSTS = [
  ["landing-crm", "신규 SaaS · 랜딩 에디터 + CRM", "모듈러 모놀리스에서 서비스 분리까지", "jOOQ · SQS · ArchUnit", "회사", "modules"],
  ["internal-erp", "사내 ERP", "흩어진 업무 16개를 한 시스템으로", "Spring Boot 4 · JPA", "회사", "grid"],
  ["internal-messenger", "실시간 메신저", "세 갈래로 보내고, 사람마다 하나로 받는다", "STOMP · Electron", "회사", "flow"],
  ["internal-sso", "통합 로그인", "인증 서버 하나, 그 둘레의 앱 여섯", "Keycloak · OIDC · OTP", "회사", "ring"],
  ["internal-mobile-app", "모바일 앱과 OTA", "꾸러미 하나, 버전마다 문 하나", "React Native · Expo", "회사", "bars"],
  ["internal-ai-assistant", "RAG 사내 AI", "질문 하나, 권한 문 두 개", "RAG · Lucene 9", "회사", "gate"],
  ["zero-downtime-deploy", "무중단 배포", "두 칸 중 한 칸으로만", "nginx · GitHub Actions", "회사", "switch"],
  ["car-lease-saas", "멀티테넌트 B2B SaaS", "건물 하나, 층마다 고객사 칸", "Redis · Flyway · Trivy", "회사", "layers"],
  ["seller-kpi", "셀러 KPI 플랫폼", "원본이 저장되면 계기판이 다시 돈다", "Spring Boot · Vue 3", "이전 회사", "bars"],
  ["seller-extensions", "데이터 수집 크롬 확장", "데이터가 지나가는 층에서 줍는다", "Chrome Extension", "이전 회사", "flow"],
  ["course-commerce", "강의·전자책 커머스", "들어온 결제를 서버가 다시 잰다", "MyBatis · Jenkins · Docker", "이전 회사", "gate"],
  ["hr-automation", "인사 업무 자동화", "정보 한 번 넣으면 계약까지", "Python · Selenium", "이전 회사", "modules"],
  ["hyuntax", "세무회계 현", "한 DB 위의 두 층, 위는 손님 아래는 직원", "Spring Boot · React · AWS", "외주", "layers"],
  ["hanyang", "한양", "경복궁을 걷는 3D 웹", "Three.js · WebSocket", "개인", "path"],
  ["planflow", "PlanFlow", "프로젝트 협업 서비스, 출품 뒤 다섯 달 운영", "STOMP 채팅 · AI 실행 계획", "개인", "grid"],
  ["devrun", "devrun", "포트 칸에 꽂히는 서비스들", "Electron", "개인", "switch"],
  ["ai-session-widget", "AI Session", "AI 세션이 모이는 작은 창", "Tauri · Rust", "개인", "ring"],
  ["kyle-story", "kyle-story", "이 글들이 실린 사이트", "Next.js 16", "개인", "path"],
  ["onestack", "OneStack", "개발자 매칭·협업 플랫폼, 6인 팀 팀장", "Spring Boot · WebSocket", "교육", "flow"],
];
const MOTIF = {
  grid(c, x, y) {
    let o = "";
    for (let i = 0; i < 12; i++) o += '<rect class="mo" style="animation-delay:' + n(i * 0.18) + 's" x="' + (x + (i % 4) * 22) + '" y="' + (y + Math.floor(i / 4) * 19) + '" width="16" height="13" fill="' + (i === 6 ? c.accent : c.ink) + '"/>';
    return [o, "@keyframes mo{0%,100%{opacity:.14}18%,60%{opacity:1}}.mo{animation:mo 4.4s linear infinite both}"];
  },
  bars(c, x, y) {
    let o = rect(x, y + 55, 86, 1, c.faint);
    [0.5, 0.85, 0.35, 1, 0.65].forEach((h, i) => (o += '<rect class="mo" style="animation-delay:' + n(i * 0.25) + 's" x="' + (x + 4 + i * 17) + '" y="' + n(y + 55 - 50 * h) + '" width="11" height="' + n(50 * h) + '" fill="' + (i === 3 ? c.accent : c.ink) + '"/>'));
    return [o, ".mo{transform-box:fill-box;transform-origin:50% 100%}@keyframes mo{0%,100%{transform:scaleY(.15)}30%,75%{transform:scaleY(1)}}.mo{animation:mo 4s cubic-bezier(.3,.7,.3,1) infinite both}"];
  },
  flow(c, x, y) {
    let o = "";
    [10, 28, 46].forEach((dy, i) => {
      o += rect(x, y + dy, 86, 1, c.faint) + '<circle class="mo" style="animation-delay:' + n(i * 0.7) + 's" cx="' + x + '" cy="' + (y + dy + 0.5) + '" r="4" fill="' + (i === 1 ? c.accent : c.ink) + '"/>';
    });
    return [o, "@keyframes mo{0%{transform:translateX(0);opacity:0}10%{opacity:1}80%{opacity:1}100%{transform:translateX(86px);opacity:0}}.mo{animation:mo 3.2s linear infinite both}"];
  },
  ring(c, x, y) {
    const cx = x + 43, cy = y + 28;
    let o = '<circle cx="' + cx + '" cy="' + cy + '" r="24" fill="none" stroke="' + c.faint + '"/><circle cx="' + cx + '" cy="' + cy + '" r="7" fill="' + c.ink + '"/>';
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      o += '<circle class="mo" style="animation-delay:' + n(i * 0.5) + 's" cx="' + n(cx + 24 * Math.cos(a)) + '" cy="' + n(cy + 24 * Math.sin(a)) + '" r="4.5" fill="' + c.accent + '"/>';
    }
    return [o, "@keyframes mo{0%,22%{opacity:1}30%,100%{opacity:.18}}.mo{animation:mo 3s linear infinite both}"];
  },
  gate(c, x, y) {
    let o = rect(x, y + 28, 86, 1, c.faint) + rect(x + 40, y + 8, 6, 41, c.ink);
    o += '<circle class="mo" cx="' + x + '" cy="' + (y + 28.5) + '" r="4.5" fill="' + c.ink + '"/><circle class="mb" cx="' + x + '" cy="' + (y + 28.5) + '" r="4.5" fill="' + c.accent + '"/>';
    return [o, "@keyframes mo{0%{transform:translateX(0);opacity:0}8%{opacity:1}55%{opacity:1}65%,100%{transform:translateX(86px);opacity:0}}@keyframes mb{0%,50%{transform:translate(0,0);opacity:0}56%{opacity:1}76%{transform:translate(32px,0);opacity:1}90%,100%{transform:translate(32px,22px);opacity:0}}.mo{animation:mo 4.4s linear infinite}.mb{animation:mb 4.4s linear infinite}"];
  },
  switch(c, x, y) {
    let o = '<rect x="' + (x + 0.5) + '" y="' + (y + 12.5) + '" width="38" height="32" fill="none" stroke="' + c.ink + '"/><rect x="' + (x + 47.5) + '" y="' + (y + 12.5) + '" width="38" height="32" fill="none" stroke="' + c.ink + '"/>';
    o += rect(x + 1, y + 13, 37, 31, c.ink, 'class="mo"') + rect(x + 48, y + 13, 37, 31, c.accent, 'class="mb" opacity="0"');
    return [o, "@keyframes mo{0%{opacity:1}50%{opacity:0}}@keyframes mb{0%{opacity:0}50%{opacity:1}}.mo{animation:mo 4s steps(1) infinite}.mb{animation:mb 4s steps(1) infinite}"];
  },
  layers(c, x, y) {
    let o = "";
    [0, 1, 2].forEach((i) => (o += '<rect class="mo" style="animation-delay:' + n((2 - i) * 0.4) + 's" x="' + (x + i * 5) + '" y="' + (y + 6 + i * 17) + '" width="' + (86 - i * 10) + '" height="11" fill="' + (i === 1 ? c.accent : c.ink) + '"/>'));
    return [o, "@keyframes mo{0%{opacity:0;transform:translateY(-8px)}18%,80%{opacity:1;transform:translateY(0)}100%{opacity:0;transform:translateY(0)}}.mo{animation:mo 4s ease-out infinite both}"];
  },
  path(c, x, y) {
    const pts = [[0, 48], [20, 48], [34, 30], [54, 30], [66, 12], [86, 12]];
    let o = '<path d="M' + pts.map(([a, b]) => x + a + " " + (y + b)).join("L") + '" fill="none" stroke="' + c.ink + '" stroke-width="1.3" stroke-dasharray="2 4" stroke-linecap="round"/>';
    pts.forEach(([a, b], i) => (o += '<circle cx="' + (x + a) + '" cy="' + (y + b) + '" r="' + (i % 5 ? 2.5 : 4) + '" fill="' + c.ink + '"/>'));
    o += '<circle class="mo" r="5" fill="' + c.accent + '"/>';
    const kf = pts.map(([a, b], i) => i * 18 + "%{transform:translate(" + (x + a) + "px," + (y + b) + "px)}").join("") + "100%{transform:translate(" + (x + 86) + "px," + (y + 12) + "px)}";
    return [o, ".mo{transform:translate(" + (x + 86) + "px," + (y + 12) + "px)}@keyframes mo{" + kf + "}.mo{animation:mo 5s linear infinite}"];
  },
  modules(c, x, y) {
    let o = "";
    for (let i = 0; i < 4; i++) o += '<rect x="' + (x + (i % 2) * 46 + 0.5) + '" y="' + (y + Math.floor(i / 2) * 30 + 0.5) + '" width="39" height="24" fill="none" stroke="' + c.ink + '"/><rect class="mo" style="animation-delay:' + n(i * 0.6) + 's" x="' + (x + (i % 2) * 46 + 5) + '" y="' + (y + Math.floor(i / 2) * 30 + 5) + '" width="30" height="15" fill="' + (i === 2 ? c.accent : c.ink) + '"/>';
    return [o, "@keyframes mo{0%,100%{opacity:.12}15%,45%{opacity:1}}.mo{animation:mo 3.6s linear infinite both}"];
  },
};
function tile(c, no, post) {
  const TH = 96;
  let s = panel(c, HW, TH);
  if (!post) {
    s += T("19편", { x: 22, y: 58, size: 34, font: "monoM", fill: c.ink, ls: -1 });
    s += T("전체 목록", { x: 124, y: 46, size: 16, font: "sb", fill: c.ink });
    s += T("kyle-story.vercel.app/work", { x: 124, y: 68, size: 12, font: "mono", fill: c.sub });
    s += '<path class="ar" d="M' + (HW - 62) + " 48H" + (HW - 30) + "M" + (HW - 40) + " 39l10 9l-10 9" + '" fill="none" stroke="' + c.accent + '" stroke-width="2"/>';
    return svg(HW, TH, "작업 글 19편 전체 목록", s, motion("@keyframes ar{0%,100%{transform:translateX(0)}50%{transform:translateX(8px)}}.ar{animation:ar 1.8s ease-in-out infinite}"));
  }
  const [, title, , kw, group, motif] = post;
  s += T(no, { x: 22, y: 58, size: 34, font: "monoM", fill: c.ink, ls: -1 });
  s += T(group, { x: 84, y: 40, size: 12, font: "sb", fill: c.accent });
  s += T(kw, { x: 84, y: 64, size: 13.5, font: "m", fill: c.sub, max: 170 });
  s += rect(HW - 122, 20, 1, TH - 40, c.hair);
  const [m, css] = MOTIF[motif](c, HW - 106, 20);
  return svg(HW, TH, no + ". " + title + ". " + kw, s + m, motion(css));
}

// ───────── 쓰는 기술
const STACK = [
  ["서버", ["Java", "Spring Boot 4", "Spring Security", "JPA", "jOOQ", "MyBatis", "MySQL", "Redis", "Flyway", "WebSocket · STOMP"]],
  ["인증", ["Keycloak 26", "OAuth2", "OIDC", "PKCE", "RBAC"]],
  ["인프라", ["AWS EC2 · ECS · ALB", "nginx", "Docker", "GitHub Actions", "Jenkins"]],
  ["품질", ["JUnit 5", "Testcontainers", "ArchUnit", "Playwright", "Vitest", "Trivy"]],
  ["클라이언트", ["React", "TypeScript", "Next.js", "Vue 3", "Expo", "Electron"]],
];
function stack(c) {
  let body = "";
  let y = 26;
  let k = 0;
  STACK.forEach(([g, items], gi) => {
    if (gi) {
      body += rect(22, y - 4, W - 44, 1, c.hair);
      y += 12;
    }
    body += T(g, { x: 22, y: y + 20, size: 14, font: "sb", fill: gi === 0 ? c.accent : c.sub });
    let x = 122;
    items.forEach((t) => {
      const w = measure(t, { size: 14, font: "m" }) + 24;
      if (x + w > W - 22) {
        x = 122;
        y += 38;
      }
      const strong = gi === 0 && k < 2;
      body += '<g class="ch" style="animation-delay:' + n(k * 0.22) + 's"><rect x="' + n(x) + '.5" y="' + (y + 0.5) + '" width="' + n(w) + '" height="30" rx="15" fill="' + (strong ? c.ink : "none") + '" stroke="' + (strong ? c.ink : c.faint) + '"/>' + T(t, { x: x + 12, y: y + 20.5, size: 14, font: "m", fill: strong ? c.panel : c.ink }) + "</g>";
      x += w + 8;
      k++;
    });
    y += 44;
  });
  const H = y + 8;
  const css = motion("@keyframes ch{0%,100%{opacity:.35}6%,70%{opacity:1}}.ch{animation:ch " + n(k * 0.22 + 4) + "s linear infinite both}");
  return svg(W, H, "쓰는 기술. " + STACK.map(([g, t]) => g + ": " + t.join(", ")).join(". "), panel(c, W, H) + body, css);
}

// ───────── 쓰기
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) if (f.endsWith(".svg")) fs.unlinkSync(path.join(OUT, f));
const SECTIONS = [["chron", "01", "회사와 프로젝트", "2024.08 ~ 현재"], ["baro", "02", "바로인터랙티브", "2025.12 ~ 현재"], ["ops", "03", "배포 · 신규 제품", "OPERATIONS"], ["prev", "04", "베오 · 굳센", "2025.03 ~ 2025.11"], ["side", "05", "외주 · 개인", "SIDE PROJECTS"], ["opinion", "06", "일하는 방식", "HOW I WORK"], ["index", "07", "전체 글", "19 POSTS"], ["stack", "08", "쓰는 기술", "STACK"], ["ads", "09", "연락", "CONTACT"]];
for (const [name, c] of Object.entries(THEME)) {
  const files = { chronicle: chronicle(c), pay: pay(c), kpi: kpi(c), hanyang: hanyang(c), hyuntax: hyuntax(c), masthead: masthead(c), lead: lead(c), bytes: bytes(c), race: race(c), timeline: timeline(c), span: span(c), gate: gate(c), career: career(c), deploy: deploy(c), classified: classified(c) };
  files.stack = stack(c);
  POSTS.forEach((p, i) => (files["tile-" + String(i + 1).padStart(2, "0")] = tile(c, String(i + 1).padStart(2, "0"), p)));
  files["tile-20"] = tile(c, "20", null);
  SECTIONS.forEach(([k, no, ko, en]) => (files["sec-" + k] = section(c, no, ko, en)));
  for (const [k, body] of Object.entries(files)) {
    fs.writeFileSync(path.join(OUT, `${k}-${name}.svg`), body);
    if (name === "light") console.log(String(Math.round(body.length / 1024)).padStart(4) + " KB  " + k);
  }
}
