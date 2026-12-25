// Prints the three worksheets of the course to PDF and writes them into files.ts.
// Run by hand after changing this file: node src/server/demo/worksheets/build.mjs
// (needs Playwright's Chromium, or CHROMIUM_PATH). The app never runs this; it imports files.ts,
// because the production image only contains files the server bundle imports.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../../..");
const font = (file) => `url(data:font/woff2;base64,${readFileSync(path.join(root, file)).toString("base64")}) format("woff2")`;

const CSS = `
@font-face { font-family: Bangla; font-weight: 400 700; src: ${font("src/fonts/GoogleSansBengali.woff2")}; unicode-range: U+0964-0965, U+0980-09FE, U+200C-200D, U+25CC; }
@font-face { font-family: Latin; font-weight: 100 900; src: ${font("node_modules/@fontsource-variable/jost/files/jost-latin-wght-normal.woff2")}; }
@page { size: A4; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font: 400 10.5pt/1.5 Bangla, Latin, sans-serif; color: #010916; }
section { width: 210mm; height: 297mm; padding: 13mm 15mm 11mm; display: flex; flex-direction: column; break-after: page; overflow: hidden; }
section:last-child { break-after: auto; }
header { display: flex; justify-content: space-between; align-items: flex-start; border-top: 1.6mm solid #0d6adc; padding-top: 5mm; }
h1 { font-size: 25pt; font-weight: 500; line-height: 1.2; }
.lead { font-size: 11pt; color: #444e5f; margin-top: 1.5mm; max-width: 140mm; }
.tag { background: #010916; color: #fff; font-size: 9.5pt; font-weight: 500; padding: 1mm 3.5mm; white-space: nowrap; }
.tag.blank { background: #0d6adc; }
h2 { font-size: 13pt; font-weight: 600; line-height: 1.3; }
.n { display: inline-block; min-width: 6.5mm; color: #0d6adc; }
.help { font-size: 9.8pt; color: #444e5f; margin-top: .6mm; }
.block { margin-top: 6mm; }
.line { border-bottom: .25mm solid #7e8a9c; height: 9.5mm; display: flex; align-items: flex-end; padding-bottom: 1mm; }
.fill { color: #0a56b4; font-weight: 500; }
table { width: 100%; border-collapse: collapse; margin-top: 3mm; }
th { background: #eef1f5; font-size: 9.6pt; font-weight: 600; text-align: left; padding: 1.6mm 2.2mm; border: .25mm solid #b1bbc9; line-height: 1.35; vertical-align: bottom; }
td { border: .25mm solid #b1bbc9; padding: 1.5mm 2.2mm; vertical-align: middle; line-height: 1.38; }
td.c, th.c { text-align: center; padding-left: .8mm; padding-right: .8mm; } td .box { margin-right: 0; }
.box { display: inline-block; width: 3.6mm; height: 3.6mm; border: .35mm solid #010916; vertical-align: -.5mm; margin-right: 1.4mm; position: relative; }
.box.on::after { content: ""; position: absolute; left: .85mm; top: -.65mm; width: 1.3mm; height: 2.8mm; border: solid #0a56b4; border-width: 0 .7mm .7mm 0; transform: rotate(40deg); }
.checks { display: grid; grid-template-columns: 1fr 1fr; gap: 1.8mm 8mm; margin-top: 2.5mm; }
.checks p { display: flex; line-height: 1.4; } .checks .box { flex: none; margin: .9mm 2.2mm 0 0; }
.roads { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3.5mm; margin-top: 3mm; }
.road { border: .25mm solid #b1bbc9; border-top: 1mm solid #0d6adc; padding: 2.6mm 3mm 3mm; }
.road b { font-size: 11.5pt; font-weight: 600; } .road p { font-size: 9.8pt; line-height: 1.42; margin-top: .8mm; }
.pad { border: .25mm solid #7e8a9c; margin-top: 2mm; padding: 2.5mm 3.5mm; }
.pad.fill { font-size: 11.5pt; line-height: 1.95; }
.pad.ruled { padding: 0; } .rule { height: 9mm; border-bottom: .25mm solid #b1bbc9; } .rule:last-child { border: 0; }
footer { margin-top: auto; padding-top: 4mm; }
footer div { border-top: .25mm solid #b1bbc9; padding-top: 2mm; display: flex; justify-content: space-between; font-size: 9pt; color: #444e5f; }
`;

const page = (title, lead, tag, body, foot) => `<section>
<header><div><h1>${title}</h1><p class="lead">${lead}</p></div><p class="tag${tag === "আপনার পাতা" ? " blank" : ""}">${tag}</p></header>
${body}
<footer><div><span>${foot}</span><span>Shikhi.AI</span></div></footer>
</section>`;
const block = (n, title, help, body) => `<div class="block"><h2><span class="n">${n}</span>${title}</h2>${help ? `<p class="help">${help}</p>` : ""}${body}</div>`;
const lines = (texts) => texts.map((t) => `<div class="line fill">${t}</div>`).join("");
const box = (on) => `<span class="box${on ? " on" : ""}"></span>`;
const checks = (items, on) => `<div class="checks">${items.map((t) => `<p>${box(on)}<span>${t}</span></p>`).join("")}</div>`;
const bn = (n) => String(n).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[d]);
const TWO = ["নমুনা", "আপনার পাতা"];

// ---- কাজ ভাঙার পাতা
const BASKETS = ["ঠিক করা", "জোগাড়", "লেখা", "মেলানো"];
const cell = (on) => `<td class="c"><span class="box${on ? " on" : ""}"></span></td>`;
function breakdown(tag, job, results, steps) {
  const row = ([text, basket, who, after], i) => `<tr style="height:13.4mm"><td class="c">${bn(i + 1)}</td><td class="fill">${text}</td>
${BASKETS.map((_, k) => cell(basket === k)).join("")}${cell(who === 0)}${cell(who === 1)}<td class="c fill">${after}</td></tr>`;
  return page("কাজ ভাঙার পাতা", "বড় একটা কাজ নিন। শেষ থেকে শুরু করে ছোট ধাপে নামান, তারপর ক্রম ঠিক করুন।", tag,
    block("১", "কাজটা কী?", "", lines([job])) +
    block("২", "শেষে আমার হাতে ঠিক কী কী থাকবে?", "ধরা যায় এমন জিনিস লিখুন: একটা তালিকা, একটা চিঠি, একটা হিসাব।", lines(results)) +
    block("৩", "ধাপগুলো", "শেষ ঘরে সেই ধাপের নম্বর দিন, যেটা না হলে এটা করা যায় না।",
      `<table><colgroup><col style="width:9mm"><col>${'<col style="width:15.5mm">'.repeat(4)}${'<col style="width:11.5mm">'.repeat(2)}<col style="width:17mm"></colgroup>
<tr><th></th><th>ধাপ</th>${[...BASKETS, "আমি", "এআই", "কোনটার পরে"].map((t) => `<th class="c">${t}</th>`).join("")}</tr>
${steps.map(row).join("")}</table>`) +
    block("৪", "শুরুর আগে চারটা টিক", "", checks([
      "কে পড়বে, সেটা জানা আছে",
      "প্রতিটা ধাপের ফল দুই মিনিটে যাচাই করা যায়",
      "লেখার আগে তথ্য জোগাড়ের ধাপ আছে",
      "শেষ ধাপটা আমার, আর সেটা মেলানো",
    ], tag === TWO[0])),
    "ঠিক করা, জোগাড় করা, লেখা, মেলানো: যেকোনো কাজের চারটা ঝুড়ি");
}

// ---- কাজ ভাগের পাতা
const ROADS = [
  ["ফাঁকা মাঠ", "ক্ষতি কম, ভুল পড়লেই চোখে পড়ে। এআই করুক, আমি একবার পড়ে নেব।"],
  ["পাড়ার রাস্তা", "ক্ষতি আছে, মেলানোর মতো আসল কাগজও আছে। এআই খসড়া দিক, আমি মেলাব।"],
  ["মহাসড়ক", "ক্ষতি বড়, বা ভুল ধরা পড়ে দেরিতে। সিদ্ধান্ত আর শেষ হাতটা আমার।"],
];
const sortRow = ([no, job, harm, road]) => `<tr style="height:9.9mm"><td class="c">${no}</td><td class="fill">${job}</td><td class="fill">${harm}</td>${ROADS.map((_, k) => cell(road === k)).join("")}</tr>`;
const sorting = page("কাজ ভাগের পাতা", "গত সপ্তাহের কাজগুলো লিখুন। দুটো প্রশ্ন করে প্রতিটাকে একটা রাস্তায় রাখুন।", TWO[1],
  block("১", "দুটো প্রশ্ন, তিনটা রাস্তা", "ভুল হলে ক্ষতি কতটা? আর ভুলটা কি আমি সহজে ধরতে পারব?",
    `<div class="roads">${ROADS.map(([t, d]) => `<div class="road"><b>${t}</b><p>${d}</p></div>`).join("")}</div>`) +
  block("২", "আমার গত সপ্তাহ", "ছোট কাজও লিখুন। প্রথম দুটো নমুনা।",
    `<table><colgroup><col style="width:9mm"><col><col style="width:56mm"><col style="width:15mm"><col style="width:16mm"><col style="width:18mm"></colgroup>
<tr><th></th><th>কাজ</th><th>ভুল হলে কী হবে?</th><th class="c">ফাঁকা মাঠ</th><th class="c">পাড়ার রাস্তা</th><th class="c">মহাসড়ক</th></tr>
${[["ক", "পিকনিকের ব্যানারের লেখা", "লোকে একটু হাসবে", 0], ["খ", "ক্রেতাকে বাকির হিসাব পাঠানো", "ভুল অঙ্কে সম্পর্ক নষ্ট", 1], ...Array.from({ length: 10 }, (_, i) => [bn(i + 1), "", "", -1])].map(sortRow).join("")}</table>`) +
  block("৩", "এক মাস পরে আবার দেখুন", "", `<div class="line">কোন কাজটা অকারণে নিজে টানছি?</div><div class="line">কোন কাজটা না ভেবেই ছেড়ে দিয়েছি?</div>`),
  "ফাঁকা মাঠে সময় বাঁচান। সেই সময়টা মহাসড়কে দিন।");

// ---- প্রম্পট খাতা
function promptbook(tag, d) {
  const area = (rows, text) => `<div class="pad ${text ? "fill" : "ruled"}" style="height:${rows * 9 + 0.5}mm">${text || '<div class="rule"></div>'.repeat(rows)}</div>`;
  return page("প্রম্পট খাতা", "এক কাজ, এক পাতা। যে কথা প্রতিবার বদলায়, সেটা [বন্ধনীতে] রাখুন।", tag,
    block("১", "কাজের নাম", "", lines([d.name])) +
    block("২", "প্রম্পট", "ভূমিকা, প্রসঙ্গ, কাজ, ফরম্যাট: চারটা আছে কি না দেখে নিন।", area(9, d.prompt)) +
    block("৩", "যা মেলাতে হবে", "এই কাজে এআই কোথায় ভুল করে?", area(3, d.check)) +
    block("৪", "কবে কী বদলালাম", "", `<table><colgroup><col style="width:32mm"><col></colgroup><tr><th>তারিখ</th><th>বদল, আর কেন</th></tr>${d.log.map(([a, b]) => `<tr style="height:10mm"><td class="fill">${a}</td><td class="fill">${b}</td></tr>`).join("")}</table>`) +
    `<div class="block">${checks(["কারও আসল নাম, নম্বর বা গোপন তথ্য নেই", "একবার চালিয়ে দেখেছি, কাজ হয়েছে"], tag === TWO[0])}</div>`,
    "একবার ভালো কাজ দিলে লিখে রাখুন। পরেরবার শুধু ফাঁকা ঘর ভরবেন।");
}

const TITLES = { breakdown: "কাজ ভাঙার পাতা", sorting: "কাজ ভাগের পাতা", promptbook: "প্রম্পট খাতা" };
const SHEETS = {
  breakdown:
    breakdown(TWO[0], "স্কুল কমিটির জন্য বার্ষিক ফলাফলের রিপোর্ট", ["দুই পাতার রিপোর্ট, শুরুতে তিন লাইনের সারকথা", "ক্লাস ধরে পাস-ফেলের একটা ছক"], [
      ["কমিটি রিপোর্ট পড়ে কী ঠিক করবে, জেনে নেওয়া", 0, 0, ""],
      ["প্রতি ক্লাসের পাস-ফেলের সংখ্যা আনা", 1, 0, "১"],
      ["গত বছরের রিপোর্ট খুঁজে বের করা", 1, 0, "১"],
      ["তথ্য দিয়ে প্রথম খসড়া লেখানো", 2, 1, "২, ৩"],
      ["কঠিন বাক্য সহজ করানো", 2, 1, "৪"],
      ["প্রতিটা সংখ্যা খাতার সঙ্গে মেলানো", 3, 0, "৫"],
      ["", -1, -1, ""],
      ["", -1, -1, ""],
    ]) + breakdown(TWO[1], "", ["", ""], Array.from({ length: 8 }, () => ["", -1, -1, ""])),
  sorting,
  promptbook:
    promptbook(TWO[0], {
      name: "বাকির তাগাদা",
      prompt:
        "আমি একটা মুদি দোকান চালাই, আমার হয়ে লিখুন।<br>একজন ক্রেতার [কত টাকা] বাকি আছে [কত দিন] ধরে। তিনি [কেমন ক্রেতা, যেমন: পুরোনো, নিয়মিত]।<br>তাঁকে একটা মেসেজ লিখুন। বাকির কথা মনে করিয়ে দিন, আর জিজ্ঞেস করুন [তারিখ]-এর মধ্যে দিতে পারবেন কি না।<br>চার লাইনের মধ্যে, আন্তরিক সুরে। লজ্জা দেওয়া বা ভয় দেখানোর মতো কোনো কথা থাকবে না।<br>আমি যা বলিনি, এমন কোনো তথ্য বা ছাড়ের কথা যোগ করবেন না।",
      check: "টাকার অঙ্ক আর তারিখ, বাকির খাতার সঙ্গে।<br>নিজে থেকে “কিস্তিতে দিন” বা “ছাড়” লিখে দিয়েছে কি না।",
      log: [["৩ মার্চ", "প্রথমবার লিখলাম"], ["১০ মার্চ", "“লজ্জা দেওয়া” লাইনটা যোগ করলাম, আগেরটা কড়া শোনাচ্ছিল"], ["", ""]],
    }) + promptbook(TWO[1], { name: "", prompt: "", check: "", log: [["", ""], ["", ""], ["", ""]] }),
};

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const out = {};
for (const [key, body] of Object.entries(SHEETS)) {
  const tab = await browser.newPage();
  await tab.setContent(`<!doctype html><html lang="bn"><head><meta charset="utf-8"><title>${TITLES[key]}</title><style>${CSS}</style></head><body>${body}</body></html>`);
  await tab.evaluate(() => document.fonts.ready);
  const over = await tab.$$eval("section", (all) => all.filter((s) => s.scrollHeight > s.clientHeight + 1).length);
  if (over) throw new Error(`${key}: ${over} page(s) overflow`);
  const pdf = await tab.pdf({ preferCSSPageSize: true, printBackground: true });
  if (pdf.length > 300 * 1024) throw new Error(`${key} is ${pdf.length} bytes`);
  // A copy next to the module only when asked for, to look at the result.
  if (process.argv[2]) writeFileSync(path.join(process.argv[2], `${key}.pdf`), pdf);
  out[key] = pdf.toString("base64");
  console.log(key, pdf.length);
}
await browser.close();

writeFileSync(
  path.join(here, "files.ts"),
  `// Generated by build.mjs: the printable worksheets as base64 PDF. Do not edit by hand.
// They live in a module, not in .pdf files, so the server bundle carries them into the image.
export type WorksheetKey = ${Object.keys(out).map((k) => `"${k}"`).join(" | ")};

export const WORKSHEETS: Record<WorksheetKey, string> = {
${Object.entries(out).map(([k, v]) => `  ${k}:\n    "${v}",`).join("\n")}
};
`,
);
