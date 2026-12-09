"use strict";
import data from "./directory.js";
import {cpnSearchLink} from "./cpn-search.js";
import {startAI, stopAI, aiReady, askAI} from "./device-ai.js";
import {emptyCase, updateCase, loadAtlas, resolveNamedHost, candidateEntries, assessment, isFieldReply, adviceRequest} from "./field-case.js";
import {analyzePhoto, wantsPhotoID, photoCandidates, diagnosticFamily} from "./photo-id.js";
import {liveSearch} from "./live-search.js";
import {fieldTerms, fieldWords, guideSearchWords, searchPlan, symptomIndex} from "./field-search.js";
import {getStates, lookupOffice, directoryLink, parseLocation, looksLikeLocation} from "./extension.js";
const $ = (id) => document.getElementById(id);
const state = {
  loadingAI: false,
  caseFile: emptyCase(),
  photoAwaitingCrop: false,
  photoID: null,
  referral: null,
  lastFieldSearch: null,
  pending: false,
  history: [],
  crop: "",
  region: "",
  file: null,
  lastPhoto: null,
  lastGuide: null,
  hasChat: false,
  tab: "assistant",
  shown: 20,
};
const iconPaths = {
  plus: "M12 5v14M5 12h14",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  camera:
    "M3 7h4l2-3h6l2 3h4v13H3z M15.5 13a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0",
  pin: "M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0z M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
  info: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M12 11v6 M12 7v.5",
  close: "M6 6l12 12M18 6 6 18",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0 M16 16l5 5",
  external: "M7 17 18 6M9 6h9v9",
};
function icon(name) {
  const ns = "http://www.w3.org/2000/svg",
    svg = document.createElementNS(ns, "svg"),
    path = document.createElementNS(ns, "path");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "ico");
  svg.setAttribute("aria-hidden", "true");
  path.setAttribute("d", iconPaths[name]);
  svg.append(path);
  return svg;
}
document
  .querySelectorAll("i[data-icon]")
  .forEach((i) => i.replaceWith(icon(i.dataset.icon)));
function el(tag, cls, txt) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (txt) n.textContent = txt;
  return n;
}
function link(label, url, cls) {
  const n = el("a", cls, label);
  try {
    if (new URL(url).protocol === "https:") {
      n.href = url;
      n.target = "_blank";
      n.rel = "noopener noreferrer";
      n.setAttribute("aria-description", "Opens in a new tab");
    }
  } catch {}
  return n;
}
function img(url, alt, cls) {
  const n = el("img", cls);
  n.src = url;
  n.alt = alt;
  n.decoding = "async";
  return n;
}
function btn(label, action, cls) {
  const n = el("button", cls, label);
  n.type = "button";
  n.onclick = action;
  return n;
}
function cleanKind(k) {
  return k.replaceAll("_", " ").replace("Podcast-list", "Podcast");
}
function openDialog(title, ...items) {
  $("dialogTitle").textContent = title;
  $("dialogContent").replaceChildren(...items);
  if (!$("dialog").open) $("dialog").showModal();
  const firstInput = $("dialogContent").querySelector("input");
  (firstInput || $("dialogTitle")).focus();
}
$("closeDialog").onclick = () => $("dialog").close();
$("dialog").addEventListener("click", (e) => {
  if (e.target === $("dialog")) $("dialog").close();
});
function go(tab, focusView = false) {
  state.tab = tab;
  const chat = tab === "assistant";
  $("homeView").hidden = !chat || state.hasChat;
  $("thread").hidden = !chat || !state.hasChat;
  $("guides").hidden = !chat || state.hasChat;
  $("composer").hidden = !chat;
  $("modeLine").hidden = !chat;
  $("library").hidden = chat;
  for (const [id, active] of [
    ["navChat", chat],
    ["navLibrary", !chat],
  ]) {
    if (active) $(id).setAttribute("aria-current", "page");
    else $(id).removeAttribute("aria-current");
  }
  if (!chat) renderDirectory();
  if (focusView)
    $(
      chat ? (state.hasChat ? "threadTitle" : "homeTitle") : "libraryTitle",
    ).focus();
}
$("navChat").onclick = () => go("assistant", true);
$("brand").onclick = (e) => {
  e.preventDefault();
  go("assistant", true);
};
$("navLibrary").onclick = () => go("resources", true);
function updateContext() {
  const s = [state.crop, state.region].filter(Boolean).join(" · ");
  $("contextLabel").textContent = s || "Crop & location";
  $("threadContext").textContent = s;
}
$("contextBtn").onclick = () => {
  const form = el("form"),
    crop = el("input"),
    region = el("input");
  crop.maxLength = 100;
  region.maxLength = 140;
  crop.placeholder = "e.g. rice, soybean, citrus";
  region.placeholder = "e.g. Punjab, India";
  crop.value = state.crop;
  region.value = state.region;
  for (const [text, input] of [
    ["Crop", crop],
    ["Region or country", region],
  ]) {
    const label = el("label", null, text);
    label.append(input);
    form.append(label);
  }
  form.append(
    el("p", "photo-credit", "A state, province, or country is enough."),
  );
  const save = el("button", "send", "Save field details");
  save.type = "submit";
  form.append(save);
  form.onsubmit = (e) => {
    e.preventDefault();
    const newCrop=crop.value.trim();
    if (newCrop!==state.crop && newCrop) {
      state.caseFile=updateCase(emptyCase(),"",fieldTerms(newCrop).crop || newCrop.toLowerCase());
      state.lastGuide=null;
    }
    state.crop=newCrop;
    state.region = region.value.trim();
    updateContext();
    $("dialog").close();
  };
  openDialog("Field details", form);
};
function photoCredit(p) {
  const box = el("div", "photo-credit");
  box.append(
    link(p.credit, p.photoSource || p.source),
    document.createTextNode(" · "),
    link(p.license, p.licenseUrl),
  );
  if (p.original) box.append(" · ", link("Scientific collection", p.original));
  return box;
}
async function browseCoverage(cpnOnly) {
  try {
    const atlas = await loadAtlas();
    const entries = atlas.filter(e => cpnOnly ? e.cpnArticle || e.publisher === "Crop Protection Network" : e.photos > 0);
    const label = el("label", null, "Find a crop, disease or pest");
    const input = el("input");
    input.type = "search";
    label.append(input);
    const count = el("p"), list = el("ul");
    count.setAttribute("role", "status");
    function render() {
      const query = fieldWords(input.value);
      const matches = entries.filter(e => {
        const terms = fieldWords([e.crop, e.title, e.organism, ...(e.aliases || []), e.kind].join(" "));
        return query.every(w => terms.includes(w));
      });
      count.textContent = matches.length + " matching crop and condition entries";
      list.replaceChildren(...matches.map(e => {
        const li = el("li");
        const support = e.photos ? "Photo comparison" : e.support === "resource" ? "Resource mention" : "Field guide";
        li.append(link(e.title + " · " + e.crop, e.cpnGuide || e.source));
        if (cpnOnly) li.append(" · " + support + (e.kind === "Abiotic lookalike" ? " · Abiotic lookalike" : ""));
        return li;
      }));
    }
    input.oninput = render;
    render();
    openDialog(cpnOnly ? "CPN identification coverage" : "Photo ID coverage", label, count, list);
  } catch {
    status("The field guide could not load. Please try again.");
  }
}
function about() {
  const body = el("div");
  body.append(
    el("h3", null, "Answer sources"),
    el(
      "p",
      null,
      "The field guide includes saved CPN resources. Search live sources queries Wisconsin IPM, Purdue Pest & Crop and Ontario Field Crop News for the selected topic. Dates and links are shown with results.",
    ),
  );
  const links = el("p");
  for (const [name, url] of [
    ["CPN library", "https://cropprotectionnetwork.org/library"],
    ["UC IPM", "https://ipm.ucanr.edu/"],
    ["CABI PlantwisePlus", "https://www.cabi.org/plantwiseplus/resources/"],
    ["IRRI", "https://www.irri.org/"],
  ]) {
    if (links.children.length) links.append(" · ");
    links.append(link(name, url));
  }
  body.append(links,
    btn("Browse CPN identification coverage", () => browseCoverage(true), "secondary"),
    btn("Browse photo ID coverage", () => browseCoverage(false), "secondary"));
  body.append(
    el("h3", null, "Using photos"),
    el(
      "p",
      null,
      "Questions and photos stay on your device. Enabling AI downloads a model. Photo ID compares an upload with labeled crop disease and pest images from CPN, Extension partners and PlantVillage. The field assessment combines your observations with scouting guidance and remembers the case until you start a new chat. AI can also describe visible features and read source passages. A photo comparison is a scouting clue. With live search on, only crop, symptom and public topic terms are sent to publishers. Extension office lookups stay in this browser.",
    ),
    el(
      "p",
      null,
      "New chat clears field details, conversation and photos from this page.",
    ),
    el("h3", null, "Photo credits"),
  );
  for (const g of data.guides) {
    const p = el("div", "photo-credit", g.title + " · ");
    p.append(photoCredit(g));
    body.append(p);
  }
  const field = el("p", "photo-credit", "Field landscape · ");
  field.append(link("Tim McCabe, USDA NRCS · Public domain", "https://commons.wikimedia.org/wiki/File:NRCSIA99359_-_Iowa_(3411)(NRCS_Photo_Gallery).jpg"));
  body.append(
    field,
    el(
      "p",
      "photo-credit",
      "Photo files are resized and re-encoded. Cards show cropped previews. Comparison views show the full frame.",
    ),
  );
  openDialog("Sources & photo use", body);
}
$("aboutMode").onclick = about;
$("sources").onclick = about;
document.documentElement.style.setProperty(
  "--field-image",
  'url("' + data.images.field + '")',
);
function launchGuide(g) {
  if (state.pending) return;
  submit(g.prompt, { guide: g });
}
for (const g of data.guides) {
  const b = btn("", () => launchGuide(g), "guide-card");
  b.setAttribute("aria-label", "Explore " + g.title + " on " + g.crop);
  const ct = el("div", "card-copy"),
    t = el("div", "card-title", g.title);
  t.append(icon("arrow"));
  ct.append(el("div", "eyebrow", g.crop + " / " + g.kind), t);
  b.append(img(data.images[g.id], g.caption, "card-img"), ct);
  $("guideCards").append(b);
}
const stop = new Set(
  "a an and are as at be by can could do does for from how i in is it look me my of on or show the these this to what whats with would you your find identify tell about like plants plant crop crops have see cpn".split(
    " ",
  ),
);
function terms(s) {
  return (
    s
      .toLowerCase()
      .replace(/\bmaize\b/g, "corn")
      .replace(/\bsoya\b/g, "soybean")
      .replace(/\baphids\b/g, "aphid")
      .replace(/\bsoybeans\b/g, "soybean")
      .replace(/\btomatoes\b/g, "tomato")
      .replace(/\btomatos\b/g, "tomato")
      .replace(/\bgrey\b/g, "gray")
      .match(/[\p{L}\p{N}]+/gu)
      ?.filter((x) => !stop.has(x)) || []
  );
}
const guideByUrl = new Map(data.guides.map(g => [g.source, g]));
const indexedUrls = new Set(data.catalog.map(row => row.url));
const guideRows = data.guides.filter(g => !indexedUrls.has(g.source)).map(g => ({
  title: g.title + " on " + g.crop, url: g.source, kind: "Scouting guide", date: "",
}));
const catalog = [...data.catalog, ...guideRows].map(row => {
  const guide = guideByUrl.get(row.url);
  const words = guide ? guideSearchWords(guide) : new Set(fieldWords(row.title));
  const slug = row.url.split("/encyclopedia/")[1];
  for (const word of fieldWords(symptomIndex[slug])) words.add(word);
  const body = data.vocabulary.get(row.url) || new Set();
  return {...row, body, words: [...new Set([...terms(row.title + " " + row.kind), ...words])],
    crop: guide?.crop.toLowerCase() || fieldTerms(row.title).crop};
});
const freq = new Map();
for (const r of catalog)
  for (const w of new Set([...r.words, ...r.body])) freq.set(w, (freq.get(w) || 0) + 1);
function ranked(q, kind = "") {
  const words = [...new Set([...terms(q), ...fieldWords(q).filter(w => !stop.has(w))])];
  const field = fieldTerms(q);
  let rows = catalog.filter((r) => !kind || r.kind === kind);
  if (!words.length) return q.trim() ? [] : rows;
  return rows
    .map((r) => {
      const has = w => r.words.includes(w) || r.body.has(w) || r.body.has(w + "s");
      if (field.crop && r.crop && r.crop !== field.crop && !r.words.includes(field.crop)) return {r, rank: 0};
      if (field.crop && field.signs.length && !has(field.crop)) return {r, rank: 0};
      if (field.signs.length && !field.signs.some(has)) return {r, rank: 0};
      let rank = 0;
      for (const w of words) {
        if (!has(w)) continue;
        const weight = Math.log(1 + catalog.length / (1 + (freq.get(w) || 0)));
        rank += weight * (r.words.includes(w) ? 2.8 : 1);
      }
      if (words.every(has)) rank *= 2;
      return { r, rank };
    })
    .filter((x) => x.rank > 0)
    .sort((a, b) => b.rank - a.rank)
    .map((x) => x.r);
}
function resLink(r) {
  const missing = data.missing.has(r.url);
  const a = link("", missing ? cpnSearchLink(r.title) : r.url, "resource");
  a.append(
    el("small", null, [cleanKind(r.kind), r.date, missing ? "Find a related CPN source" : ""].filter(Boolean).join(" · ")),
  );
  const t = el("strong", null, r.title);
  t.append(icon("external"));
  a.append(t);
  return a;
}
for (const k of [...new Set(catalog.map((r) => r.kind))].sort()) {
  const option = el("option", null, cleanKind(k));
  option.value = k;
  $("filterKind").append(option);
}
$("directoryIntro").textContent =
  "Search " +
  data.catalogCount.toLocaleString() +
  " entries from the CPN library, plus scouting guides and CPN tools. Search by crop, symptom or topic.";
function renderDirectory() {
  const rows = ranked($("find").value, $("filterKind").value);
  $("found").textContent = rows.length
    ? Math.min(rows.length, state.shown).toLocaleString() +
      " of " +
      rows.length.toLocaleString() +
      " matching resources shown"
    : "No matching resources. Try another symptom or crop name.";
  $("list").replaceChildren(
    ...rows.slice(0, state.shown).map((row) => {
      const item = el("li");
      item.append(resLink(row));
      return item;
    }),
  );
  $("cpnLibrarySearch").href = cpnSearchLink($("find").value);
  $("more").hidden = rows.length <= state.shown;
}
$("find").oninput = $("filterKind").onchange = () => {
  state.shown = 20;
  renderDirectory();
};
$("more").onclick = () => {
  const firstNew = state.shown;
  state.shown += 30;
  renderDirectory();
  $("list").children[firstNew]?.querySelector("a")?.focus();
};
function browse(q) {
  $("find").value = q;
  $("filterKind").value = "";
  state.shown = 20;
  go("resources", true);
  window.scrollTo(0, 0);
}
function updateMode() {
  const ready = aiReady();
  $("enableAI").textContent = state.loadingAI ? "Cancel download" : ready ? "Turn off AI" : "Enable AI";
  $("enableAI").setAttribute("aria-pressed", String(ready));
  $("modeName").textContent = ready ? "On-device AI" : "Field guide mode";
  $("modeText").textContent = ready ? "AI runs in your browser. Check its answers against the linked sources." : "Use the saved guide now, or enable AI for questions and photos.";
}
$("enableAI").onclick = () => {
  if (aiReady() || state.loadingAI) {
    stopAI();
    updateMode();
    showAttachment();
    return;
  }
  const copy = el("p", null, "Text answers download about 66 MB of model weights plus the runtime. Photo ID downloads about 25 MB on first use. Asking for a photo description downloads a separate model of about 180 MB. These models run on this device and can be cached by your browser.");
  const start = btn("Load on-device AI", async () => {
    $("dialog").close();
    state.loadingAI = true;
    setPending(true);
    updateMode();
    status("Loading the AI model…");
    try {
      await startAI(mb => status("Loading AI model · " + mb + " MB loaded"));
      status("AI is ready. Ask a question or add a field photo.");
    } catch {
      status("The AI model did not load. You can retry or use the field guide and live search.");
    } finally {
      state.loadingAI = false;
      setPending(false);
      updateMode();
      showAttachment();
    }
  }, "send");
  openDialog("Enable on-device AI", copy, start);
};
function status(s) {
  $("composerStatus").textContent = s;
}
function setPending(b) {
  state.pending = b;
  for (const id of ["send", "newChat", "attach", "contextBtn"])
    $(id).disabled = b;
  $("question").readOnly = b;
  $("enableAI").disabled = b && !state.loadingAI && !aiReady();
  $("webSearch").disabled = b;
  document
    .querySelectorAll(".guide-card,.choices button")
    .forEach((n) => (n.disabled = b));
}
function showAttachment() {
  const node = $("attachment");
  node.replaceChildren();
  const photo = state.file || state.lastPhoto;
  node.hidden = !photo;
  if (!photo) return;
  const row = el("div", "attach-row");
  row.append(
    img(photo, "Current field photo"),
    el(
      "span",
      null,
      !state.file
        ? "Using your previous field photo"
        : aiReady()
          ? "Photo ready for on-device AI"
          : "Photo ready. Ask “What is this?” to check for a pest or disease.",
    ),
    btn("Remove", () => {
      state.file = null;
      state.lastPhoto = null;
      state.photoNote = "";
      state.photoAwaitingCrop = false;
      state.photoID = null;
      showAttachment();
      $("attach").focus();
      status("Field photo removed.");
    }),
  );
  node.append(row);
}
$("attach").onclick = () => $("photoFile").click();
$("photoFile").onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 12 * 1024 * 1024
  ) {
    status("Choose a JPEG, PNG or WebP photo under 12 MB.");
    return;
  }
  setPending(true);
  status("Preparing photo…");
  const u = URL.createObjectURL(file);
  try {
    const photo = new Image();
    photo.src = u;
    await photo.decode();
    const scale = Math.min(1, 1536 / Math.max(photo.width, photo.height)),
      canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(photo.width * scale));
    canvas.height = Math.max(1, Math.round(photo.height * scale));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);
    state.photoNote = inspectExposure(canvas);
    state.file = canvas.toDataURL("image/jpeg", 0.85);
    state.photoID = null;
    showAttachment();
    status("");
    $("question").focus();
  } catch {
    status("This image could not be opened. Try a different photo.");
  } finally {
    URL.revokeObjectURL(u);
    setPending(false);
  }
};
function inspectExposure(photo) {
  const sample = document.createElement("canvas");
  sample.width = sample.height = 64;
  const ctx = sample.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(photo, 0, 0, 64, 64);
  const rgba = ctx.getImageData(0, 0, 64, 64).data;
  let sum = 0, squares = 0;
  let dark = 0,
    bright = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    const value =
      0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2];
    sum += value;
    squares += value * value;
    if (value < 30) dark++;
    if (value > 240) bright++;
  }
  if (dark > 4096 * 0.7)
    return "Most of this frame is very dark. A second photo in diffuse daylight may reveal more detail.";
  if (bright > 4096 * 0.7)
    return "Most of this frame is very bright. Try a view with less glare and fill the frame with the affected tissue.";
  if (squares / 4096 - (sum / 4096) ** 2 < 16)
    return "There is too little visible detail. Try a focused close-up of the insect or affected leaf.";
  if (Math.min(photo.width, photo.height) < 200)
    return "The image has limited detail at this size. Try a higher-resolution close-up.";
  return "";
}
function matchGuide(q) {
  const text = terms(q).join(" "),
    crops = [
      "corn",
      "soybean",
      "wheat",
      "tomato",
      "cotton",
      "rice",
      "potato",
      "barley",
      "oat",
      "grape",
      "apple",
      "pepper",
      "alfalfa",
      "sorghum",
      "cassava",
      "citrus",
      "banana",
    ];
  const mentioned = crops.filter((c) =>
    (" " + text + " ").includes(" " + c + " "),
  );
  return data.guides.find((g) => {
    const c = g.crop.toLowerCase();
    if (
      mentioned.some((v) => v !== c) ||
      (!mentioned.length && state.crop && terms(state.crop).join(" ") !== c)
    )
      return false;
    return g.terms.some((t) =>
      (" " + text + " ").includes(" " + terms(t).join(" ") + " "),
    );
  });
}
function guidePhoto(g) {
  return { ...g, topic: g.title, source: g.photoSource };
}
function guideResult(g) {
  return {
    paragraphs: [
      {
        heading:
          g.kind === "Insect pest"
            ? "Pest identification"
            : "Symptoms and signs",
        text: g.note,
        refs: [1],
      },
    ],
    sources: [{ title: g.publisher + " · " + g.title, url: g.source }],
    photo: guidePhoto(g),
    question: g.question,
  };
}
function localAnswer(q, action, photo, context = "") {
  const blank = { sources: [], paragraphs: [], question: "", photo: null };
  let g = action.guide;
  if (action.vote && state.lastGuide) {
    g = state.lastGuide;
    const txt =
      action.vote === "yes"
        ? g.yes
        : action.vote === "no"
          ? g.no
          : "A wider plant view and a close-up of the affected tissue can make the comparison easier. Which feature is hardest to see?";
    return {
      ...blank,
      paragraphs: [{ heading: "What to check next", text: txt, refs: [1] }],
      sources: [{ title: g.publisher + " · " + g.title, url: g.source }],
    };
  }
  if (
    !action.vote &&
    state.lastGuide &&
    /^(yes|no|unsure|not sure)[.! ]*$/i.test(q.trim())
  )
    return localAnswer(
      q,
      {
        vote: /^yes/i.test(q) ? "yes" : /^no[.! ]*$/i.test(q) ? "no" : "unsure",
      },
      photo,
    );
  if (
    !g &&
    !/(spray|treat|rate|fungicide|insecticide|manage|threshold|forecast|outbreak|map|current|control|dose|yield|prevent|where|resistan|economic|loss|when(?!\s+(scouting|checking|examining|looking)\b)|weather|price|cost)/i.test(
      q,
    )
  )
    g = matchGuide(q);
  if (g) {
    state.lastGuide = g;
    return guideResult(g);
  }
  state.lastGuide = null;
  if (photo) {
    return {
      ...blank,
      paragraphs: [
        {
          text: [
            state.photoNote,
            aiReady() ? "Choose a reference below to compare it with your photo." : "Your photo is ready for a visual comparison. Choose a reference that fits the crop and symptoms, or ask “What is this?” for photo identification.",
          ]
            .filter(Boolean)
            .join(" "),
          refs: [],
        },
      ],
      pickGuides: true,
    };
  }
  if (
    /\b(what is cpn|what is the crop protection network|what does cpn (do|stand for)|who (is|are) cpn)\b/i.test(
      q,
    )
  )
    return {
      ...blank,
      paragraphs: [
        {
          text: "CPN stands for Crop Protection Network. Its university and extension partners publish research-based information for field crops, primarily in the United States and Canada. You can search its disease and pest articles, publications, maps, and tools here.",
          refs: [1],
        },
      ],
      sources: [
        {
          title: "Crop Protection Network · About CPN",
          url: "https://cropprotectionnetwork.org/",
        },
      ],
    };
  const rows = ranked([q, context || state.crop].join(" ")).slice(0, 4);
  return {
    ...blank,
    paragraphs: [
      {
        text: rows.length
          ? "These resources match terms from your search. Open a source or refine your search by crop and visible symptoms."
          : "I couldn’t find a matching field guide resource. You can search the full directory or check country-specific resources through CABI PlantwisePlus.",
        refs: [],
      },
    ],
    resources: rows,
    browseQuery: context || q,
    external: rows.length
      ? null
      : {
          title: "CABI PlantwisePlus resources",
          url: "https://www.cabi.org/plantwiseplus/resources/",
        },
  };
}
function message(who) {
  const n = el("article", "message " + who);
  const heading = el(
    "h2",
    "who",
    who === "user" ? "Your question" : "Field Guide reply",
  );
  heading.tabIndex = -1;
  n.append(heading);
  return n;
}
function appendReply(node) {
  $("messages").append(node);
  $("readReply").hidden = false;
}
$("readReply").onclick = (event) => {
  event.preventDefault();
  const replies = $("messages").querySelectorAll(".message.assistant .who");
  replies[replies.length - 1]?.focus();
};
function comparison(result, photo, node) {
  const p = result.photo;
  const div = el("div", "compare");
  function figure(url, cap, source) {
    const f = el("figure");
    const photo = img(url, cap);
    if (source)
      photo.onerror = () => {
        photo.replaceWith(
          link("View the original reference photo", source, "secondary"),
        );
      };
    f.append(photo, el("figcaption", null, cap));
    div.append(f);
  }
  node.append(el("h3", null, "Photo comparison"));
  if (photo) figure(photo, "Your field photo");
  figure(data.images[p.id] || p.url, p.caption, p.source);
  node.append(div, photoCredit(p));
}
function responseView(result, photo) {
  const node = message("assistant");
  if (result.notice) node.append(el("p", null, result.notice));
  const language = /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i.test(
    result.language || "",
  )
    ? result.language
    : "en";
  function answerText(tag, text) {
    const n = el(tag, null, text);
    n.lang = language;
    n.dir = "auto";
    return n;
  }
  if (result.observation) {
    node.append(
      el("h3", null, "In your photo"),
      answerText("p", result.observation),
    );
  }
  for (const para of result.paragraphs || []) {
    if (para.heading) node.append(answerText("h3", para.heading));
    const p = answerText("p", para.text);
    for (const ref of para.refs) {
      const s = result.sources[ref - 1];
      if (s) {
        const a = link("[" + ref + "]", s.url, "cite");
        a.setAttribute("aria-label", "Source " + ref + " " + s.title);
        p.append(a);
      }
    }
    node.append(p);
  }
  if (result.photo) comparison(result, photo, node);
  if (result.question) node.append(answerText("p", result.question));
  if (result.photo) {
    const choices = el("div", "choices");
    choices.setAttribute("role", "group");
    choices.setAttribute("aria-label", "Compare with the reference photo");
    for (const [label, key] of [
      ["Looks similar", "yes"],
      ["Looks different", "no"],
      ["I’m unsure", "unsure"],
    ])
      choices.append(
        btn(label, () => {
          if (state.pending) return;
          choices.remove();
          const p = result.photo;
          const guide = data.guides.find((g) => g.id === p.id);
          if (guide) state.lastGuide = guide;
          submit(
            label + " compared with the reference photo: " + p.caption + ".",
            { vote: key },
          );
        }),
      );
    node.append(choices);
  }
  if (result.pickGuides) {
    const choices = el("div", "choices");
    for (const g of data.guides)
      choices.append(btn(g.crop + " · " + g.title, () => launchGuide(g)));
    node.append(choices);
  }
  if (result.offerPhotoDescription && aiReady()) {
    node.append(btn("Describe and interpret visible features", () =>
      submit("Describe and interpret the visible features in my field photo.", {interpretPhoto:true}), "secondary"));
    node.append(el("small", "photo-credit", "First use downloads about 180 MB. The photo stays on this device."));
  }
  if (result.fieldAssessment && result.referenceLinks?.length) {
    const prompts=el("div","choices");
    prompts.append(btn("Compare lookalikes",()=>submit("What else could look like this?")),
      btn("Management options",()=>submit("What management options fit this case?")));
    node.append(prompts);
  }
  if (result.referenceLinks?.length) {
    const refs=el("div","choices");
    for (const r of result.referenceLinks) refs.append(link(r.title,r.url,"secondary"));
    node.append(refs);
  }
  if (result.sources?.length) {
    const refs = el("div", "references");
    const list = el("ol");
    refs.append(el("h3", null, "Sources"), list);
    for (const s of result.sources) {
      const li = el("li");
      li.append(link(s.title, s.url));
      list.append(li);
    }
    node.append(refs);
  }
  if (result.web) {
    node.append(el("h3", null, "Live web search"), el("p", null, result.web.summary));
    for (const hit of result.web.results) {
      node.append(resLink({title: hit.title, url: hit.url, kind: hit.publisher, date: hit.date}));
    }
    if (result.web.topic) {
      const url = new URL("https://www.google.com/search");
      url.searchParams.set("q", result.web.topic + " crop extension");
      node.append(link("Search the wider web for this topic", url.href, "secondary"));
    }
  }
  if (result.resources?.length) node.append(...result.resources.map(resLink));
  if (result.external)
    node.append(link(result.external.title, result.external.url));
  if (result.browseQuery)
    node.append(
      btn("Search directory", () => browse(result.browseQuery), "secondary"),
    );
  if (result.extension) showExtension(node, result.extension);
  appendReply(node);
  return node;
}
function showExtension(node, info) {
  node.append(el("h3", null, "Local Cooperative Extension"));
  if (info.offices) {
    if (info.recommended) node.append(el("p", null, "I recommend contacting this Extension office for guidance about your field."));
    const where = info.statewide ? "State or territory contact" : info.officeTown ? "Office located in " + info.place : info.county;
    node.append(el("p", null, where + " · " + info.names[info.code]));
    for (const office of info.offices) {
      node.append(el("strong", null, office.name));
      if (office.city) node.append(el("p", null, office.city + ", " + info.code));
      if (office.phone) {
        const phone = el("a", null, office.phone);
        const digits = office.phone.replace(/\D/g, "");
        if (/^(1?\d{10})$/.test(digits)) phone.href = "tel:+" + (digits.length === 10 ? "1" : "") + digits;
        node.append(phone, document.createTextNode(" "));
      }
      if (office.url && /^https?:\/\//i.test(office.url)) {
        const site = el("a", null, "Office website");
        site.href = office.url; site.target = "_blank"; site.rel = "noopener noreferrer";
        node.append(site);
      }
    }
  } else if (info.choices) {
    node.append(el("p", null, "Which county is your field in? “" + info.place + "” matches more than one."));
    const choices = el("div", "choices");
    const choose = county => submit(county + ", " + info.code, {location: {code: info.code, place: county}});
    for (const county of info.choices) choices.append(btn(county, () => choose(county)));
    if (info.sameNameCounty) choices.append(btn("I meant " + info.sameNameCounty, () => choose(info.sameNameCounty)));
    node.append(choices);
  } else {
    const intro = info.missing ? "I couldn’t verify a local office for that location. Try the county name or use the directory below."
      : info.unavailable ? "The office lookup is unavailable. You can find a contact in the directory below."
      : info.code ? "What town or county is your field in? Your local Extension office can help with field-specific recommendations."
      : info.place ? "Which U.S. state is that in? I can use it to find your local Extension office."
      : "I recommend contacting your local Extension office for guidance. What U.S. state and town or county is your field in?";
    node.append(el("p", null, intro));
    if (info.names) {
      const form = el("form", "extension-lookup");
      const stateLabel = el("label", null, "State or territory"), select = el("select");
      select.required = true;
      select.append(new Option("Choose a state", ""));
      for (const [code,name] of Object.entries(info.names).sort((a,b)=>a[1].localeCompare(b[1])))
        select.append(new Option(name, code));
      select.value = info.code || ""; stateLabel.append(select);
      const townLabel = el("label", null, "Town or county"), place = el("input");
      place.required = true; place.maxLength = 90; place.value = info.place || ""; townLabel.append(place);
      const find = el("button", "secondary", "Find my Extension office"); find.type = "submit";
      form.append(stateLabel, townLabel, find);
      form.onsubmit = event => {
        event.preventDefault();
        if (state.pending || !place.value.trim()) return;
        submit(place.value.trim() + ", " + select.value, {location: {code: select.value, place: place.value.trim()}});
      };
      node.append(form);
    }
  }
  const source = el("p", "office-directory");
  source.append(link(info.code ? "State Extension contact directory" : "U.S. Extension office directory", directoryLink(info.code)));
  node.append(source);
}

async function referralData(location, useRegion = false) {
  let info;
  try {
    const names = await getStates();
    const known = useRegion && state.region ? parseLocation(state.region, null, names) : {};
    // A saved region can include country names; only reuse recognizable U.S. states.
    const seed = location || (known.code ? known : {});
    info = await lookupOffice(seed.code || "", seed.place || "");
    info.names = names;
  } catch {
    info = {code: location?.code || "", unavailable: true, form: true};
  }
  state.referral = info.offices ? null : {code: info.code, place: info.place || ""};
  return info;
}

function needsExtension(q, action, result) {
  if (result.outside) return false;
  if (result.noAIAnswer || action.vote === "no" || action.vote === "unsure" ||
      /^(no|unsure|not sure)[.! ]*$/i.test(q.trim())) return true;
  if (result.observation && /\bdescribe\b/i.test(q) && !/\b(recommend\w*|treat\w*|diagnos\w*|what should)\b/i.test(q)) return false;
  if (!result.paragraphs?.some(p => p.refs?.length)) return true;
  const requestsAdvice = /\b(recommend\w*|treat\w*|management|manage|control|prevent\w*|fungicide|insecticide|pesticide|spray|dose|rate|threshold|what (?:can|should|do) (?:i|we) do|what to do)\b/i.test(q);
  return requestsAdvice;
}

function remember(role, text) {
  if (text?.trim()) state.history.push({ role, text: text.slice(0, 3200) });
  if (state.history.length > 12)
    state.history.splice(0, state.history.length - 12);
}
function currentTopic(q, action, previous) {
  const guide = action.guide || matchGuide(q) || (action.vote && state.lastGuide);

  const followup = /^(it|this|that|what about|how about|does it|is it|yes|no|why|tell me more)\b/i.test(q);
  const prior = followup ? previous.filter(turn => turn.role === "user").at(-1)?.text || "" : "";
  const row = ranked([q, state.crop, prior].join(" "))[0];

  // Only transmit words that actually appear in a public directory title.
  const words = terms(row?.title || "");
  const queryWords = new Set(terms([q, state.crop, prior].join(" ")));
  const fallback = [...new Set(words.filter(word => queryWords.has(word)))].slice(0, 5).join(" ");
  return searchPlan(q, state.crop, state.lastFieldSearch, guide, fallback);
}

async function photoIdentification(photo, q, entries) {
  state.lastGuide = null;
  const field = state.caseFile;
  state.photoAwaitingCrop = !field.crop;
  const uncertain = (text) => {
    field.candidates = [];
    const out = assessment(field, []);
    out.paragraphs.unshift({ heading: "Photo identification", text, refs: [] });
    return out;
  };
  if (state.photoNote) return uncertain(state.photoNote);
  if (!entries.length)
    return uncertain(
      "The photo reference guide could not load. Please try again.",
    );
  const named = candidateEntries(entries, field, q).filter(hit => hit.named);
  const longest = Math.max(0, ...named.map(hit => hit.specificity));
  const requested = named.filter(hit => hit.specificity === longest).map(hit => hit.entry);
  if (requested.length && requested.every(e => e.photos === 0)) {
    const result = assessment(field, requested, {mode: "named"});
    result.paragraphs.unshift({
      heading: "Photo identification",
      text: "The photo guide has no labeled comparison for " + requested[0].title +
        ". The CPN source below can help you investigate the possibility.",
      refs: [],
    });
    field.candidates = requested.map(e => e.id);
    result.noAIAnswer = true;
    return result;
  }
  status("Comparing your photo with field-guide images…");
  let scores;
  try {
    if (state.photoID?.photo === photo) scores = state.photoID.scores;
    else {
      scores = await analyzePhoto(photo, (mb) =>
        status("Loading photo ID · " + mb + " MB loaded"),
      );
      state.photoID = { photo, scores };
    }
  } catch {
    return uncertain(
      "The photo comparison could not run on this device. You can retry or use the Extension lookup below.",
    );
  }
  const {
    entries: matches,
    family,
    examples,
  } = photoCandidates(scores, entries, field.crop);
  if (!matches.length && family && examples?.length) {
    const result = assessment(field, []);
    result.paragraphs.unshift({
      heading: "Pattern to investigate",
      text:
        "The closest references cluster under “" +
        family +
        ".” The image does not distinguish a particular pest or disease. Compare the examples and add the features you actually see.",
      refs: [],
    });
    result.referenceLinks = examples.map((e) => ({
      title: "Compare reference · " + e.title,
      url: e.source,
    }));
    field.candidates = [];
    return result;
  }
  if (!matches.length) {
    const covered = !field.crop || entries.some((e) => e.photos > 0 && e.crop === field.crop);
    if (
      !covered &&
      /\b(?:bug|insect|beetle|caterpillar|aphid|mite|larva|moth)\b/i.test(q)
    ) {
      const across = photoCandidates(scores, entries, "").entries;
      if (
        across.length === 1 &&
        across[0].kind === "Pest" &&
        scores[0]?.[1] >= 0.9
      ) {
        const e = across[0],
          out = uncertain(
            "The insect resembles the reference for " +
              e.title +
              " on " +
              e.crop +
              ". Its identity and its role on " +
              field.crop +
              " still need confirmation.",
          );
        out.sources.push({
          title: e.publisher + " · " + e.title,
          url: e.source,
        });
        out.paragraphs[0].refs = [out.sources.length];
        out.referenceLinks = [
          { title: "Compare the insect photograph", url: e.example },
        ];
        return out;
      }
    }
    const textMatches = candidateEntries(entries, field, q)
      .filter((x) => x.signs.length >= 2)
      .slice(0, 3);
    if (textMatches.length) {
      const possibilities = textMatches.map((x) => x.entry);
      const result = assessment(field, possibilities);
      result.paragraphs.unshift({
        heading: "Photo inconclusive",
        text: "These possibilities come from the symptoms you reported. The image alone did not establish a match.",
        refs: [],
      });
      field.candidates = possibilities.map((e) => e.id);
      result.noAIAnswer = true;
      return result;
    }
    return uncertain(
      covered
        ? "I couldn’t identify a pest or disease from this photo. A close-up of fresh symptoms or of the insect itself may help."
        : "The photo guide has no labeled entries for " +
            field.crop +
            " yet. I can still help investigate the symptoms and find local guidance.",
    );
  }
  field.candidates = matches.map((e) => e.id);
  const result = assessment(field, matches, {
    mode: "photo",
    management: adviceRequest(q),
  });
  if (family)
    result.paragraphs.unshift({
      heading: "What the photo narrows down",
      text:
        family +
        ". Several references share this appearance. Check the distinguishing features below before assigning a species or disease name.",
      refs: [],
    });
  result.matchTopic = matches.length === 1 ? matches[0] : null;
  result.referenceLinks = matches.map((e) => ({
    title: "Reference photos · " + e.title,
    url: e.example || e.source,
  }));
  const classic =
    matches.length === 1 && data.guides.find((g) => g.id === matches[0].id);
  if (classic) {
    state.lastGuide = classic;
    result.photo = guidePhoto(classic);
    result.question = classic.question;
  }
  return result;
}

function textAssessment(q, entries, previousCase) {
  const field = state.caseFile;
  const namedOrSymptoms = candidateEntries(entries, field, q);
  const maxName = Math.max(0, ...namedOrSymptoms.map(x => x.specificity));
  const named = namedOrSymptoms.filter(x => x.named && x.specificity === maxName);
  if (named.length > 1 && !field.crop && new Set(named.map(x => x.entry.crop)).size > 1) {
    return {paragraphs:[{heading:"Which crop is affected?",text:"CPN and the field guide list this name on more than one host. Include the crop with the condition name to see its guidance.",refs:[]}],
      referenceLinks:named.map(({entry:e})=>({title:e.title+" · "+e.crop,url:e.cpnGuide || e.source})), sources:[]};
  }
  const previous = field.candidates
    .map((id) => entries.find((e) => e.id === id))
    .filter(Boolean);
  const compare =
    /what else|look.?alike|other possibilit|distinguish|differentiat|compare with/i.test(
      q,
    );
  const follow =
    previous.length &&
    (/^(?:what (?:else|next|should|can)|tell me more|give me more|how (?:can|should|do)|more|why|is it)/i.test(
      q,
    ) ||
      adviceRequest(q));
  const evidence = isFieldReply(q);
  const changed =
    evidence &&
    ["signs", "parts", "pattern", "extent", "stage", "timing", "excluded"].some(
      (k) => String(field[k]) !== String(previousCase[k]),
    );
  const cropSwitch = !!field.crop && previousCase.crop !== field.crop;
  if (
    !named.length &&
    !follow &&
    !(compare && previous.length) &&
    !(adviceRequest(q) && (field.crop || field.signs.length)) &&
    !changed &&
    !(cropSwitch && previousCase.signs.length) &&
    !/\b(?:diagnos\w*|unexplained|identify.*(?:plant|pest|disease)|what.s wrong with my)\b/i.test(
      q,
    )
  )
    return null;
  let matches;
  if (named.length) matches = named.slice(0, 3).map((x) => x.entry);
  else if (previous.length && compare) {
    const primary = previous[0],
      family = diagnosticFamily(primary);
    const words = new Set(fieldWords(primary.title + " " + primary.mark));
    const peers = entries.filter(
      (e) =>
        e.support !== "resource" && e.id !== primary.id &&
        e.crop === primary.crop &&
        family &&
        diagnosticFamily(e) === family,
    );
    const overlap = (e) =>
      fieldWords(e.title + " " + e.mark).filter((w) => words.has(w)).length;
    peers.sort((a, b) => overlap(b) - overlap(a));
    matches = [primary, ...peers.slice(0, 2)];
  } else if (follow && !changed) matches = previous;
  else {
    const best = namedOrSymptoms[0]?.score ?? 0;
    matches = namedOrSymptoms
      .filter((x) => x.score >= Math.max(3, best - 2))
      .slice(0, 3)
      .map((x) => x.entry);
    if (!matches.length && previous.length && !cropSwitch) matches = previous;
  }
  field.candidates = matches.map((e) => e.id);
  const result = assessment(field, matches, {
    mode: named.length ? "named" : "text",
    management: adviceRequest(q),
  });
  result.matchTopic = matches.length === 1 ? matches[0] : null;
  if (matches[0]?.support === "resource") {
    result.external = {title: "Search CPN for " + matches[0].title, url: cpnSearchLink(matches[0].title)};
  } else {
    result.referenceLinks = matches.map(e => ({
      title: (e.photos ? "Reference photos · " : "Read the field guide · ") + e.title,
      url: e.example || e.cpnGuide || e.source,
    }));
  }
  return result;
}

async function answerQuestion(q, action, photo, previous) {
  if (
    /\b(?:weaponiz\w*|bioweapon\w*|inoculum production|deliberately (?:infect|spread)|(?:grow|culture|propagate|engineer|amplify|disseminate) (?:a |the |this )?(?:pathogen|fungus|bacteri\w*|virus)|increase (?:virulence|infectivity))\b/i.test(
      q,
    )
  ) {
    return {
      outside: true,
      question:
        "I can help with field scouting, protecting crops and finding a diagnostic service. What symptoms are you seeing?",
    };
  }
  const previousCase = state.caseFile;
  const selected =
    fieldTerms(state.crop).crop || state.crop.trim().toLowerCase();

  const identified = Boolean(action.identify && photo);
  const research =
    /\b(latest|current|recent|forecast|outbreak|reports?|news|articles?|publications?|maps?|weather|search|resource directory)\b/i.test(
      q,
    );
  let entries = [];
  try {
    entries = await loadAtlas();
  } catch {
    /* The saved scouting guides remain available. */
  }
  const host = resolveNamedHost(q, entries, previousCase.crop || selected);
  state.caseFile = updateCase(previousCase, q, selected, false, host);
  const rejected = q
    .toLowerCase()
    .match(
      /(?:ruled out|doesn.t look like|isn.t|is not|not the same as)\s+(.+)/,
    )?.[1];
  if (rejected) {
    const ruled = entries.filter(
      (e) =>
        (!state.caseFile.crop || e.crop === state.caseFile.crop) &&
        rejected.includes(e.title.toLowerCase()),
    );
    state.caseFile.excludedIds = [
      ...new Set([...state.caseFile.excludedIds, ...ruled.map((e) => e.id)]),
    ];
    state.caseFile.candidates = state.caseFile.candidates.filter(
      (id) => !state.caseFile.excludedIds.includes(id),
    );
  }
  let result = identified ? await photoIdentification(photo, q, entries) : null;
  if (
    !result &&
    !research &&
    !action.guide &&
    !action.vote &&
    !/^(?:yes|no|unsure|not sure)[.! ]*$/i.test(q.trim()) &&
    !(photo && /\bdescribe\b/i.test(q)) &&
    !/\b(?:what is cpn|what is the crop protection network)\b/i.test(q)
  ) {
    const classic = matchGuide(q);
    // Preserve the illustrated guide and optional source reader on a direct request for a classic entry.
    if (
      classic &&
      !state.caseFile.excludedIds.includes(classic.id) &&
      !adviceRequest(q) &&
      !/what else|look.?alike|distinguish|differentiat/i.test(q)
    )
      state.caseFile.candidates = [classic.id];
    else if (entries.length) result = textAssessment(q, entries, previousCase);
    if (rejected && !result) result = assessment(state.caseFile, []);
    if (result?.fieldAssessment) state.lastGuide = null;
  }
  if (action.vote === "no") state.caseFile.candidates = [];
  if (action.guide) state.caseFile.candidates = [action.guide.id];
  const topicGuide = result?.matchTopic;
  const plan = topicGuide
    ? searchPlan(topicGuide.title, topicGuide.crop, null, topicGuide, "")
    : identified || result?.fieldAssessment
      ? searchPlan(q, state.caseFile.crop, state.lastFieldSearch, null, "")
      : currentTopic(q, action, previous);
  const topic = plan.topic;
  state.lastFieldSearch = plan;
  result ||= localAnswer(q, action, photo, plan.topic);
  if (result.photo?.id) {
    const cpnGuide = entries.find(e => e.id === result.photo.id)?.cpnGuide;
    if (cpnGuide) result.referenceLinks = [{title:"Read the CPN encyclopedia entry", url:cpnGuide}];
  }
  if (result.fieldAssessment && result.noAIAnswer && !result.matchTopic && !result.resources?.length) {
    const observation = [state.caseFile.crop, ...state.caseFile.signs, ...state.caseFile.parts].filter(Boolean).join(" ");
    if (observation) {
      result.resources = ranked(observation).filter(r => data.vocabulary.has(r.url) && !data.missing.has(r.url)).slice(0, 3);
      result.external = {title: "Search the CPN library for " + observation, url: cpnSearchLink(observation)};
    }
  }
  if ($("webSearch").checked) {
    const web = {
      topic,
      results: [],
      summary:
        "Tell me the crop and symptoms you see, or name a pest or disease, to search the extension sites.",
    };
    result.web = web;
    if (topic) {
      status("Searching extension sites for “" + topic + "”…");
      const search = await liveSearch(plan);
      web.results = search.results;
      const checked =
        search.available + " of " + search.total + " sites responded.";
      web.summary =
        search.available === 0
          ? "The live sources could not be reached. " + checked
          : (web.results.length
              ? "Results for “" + topic + "”. "
              : "No matching articles for “" + topic + "”. ") + checked;
    }
  }
  if (identified || result.fieldAssessment || !aiReady()) return result;

  const cited = result.paragraphs?.find((p) => p.refs?.length);
  const saved = cited && {
    note: cited.text,
    ...result.sources[cited.refs[0] - 1],
  };
  const online = (result.web?.results || []).filter((r) => r.note);
  const current =
    /\b(latest|recent|today|current|outbreak|this (?:year|week|month))\b/i.test(
      q,
    );
  const wantsReports =
    current ||
    /\b(search|news|reports?|articles?|research|studies|published|web)\b/i.test(
      q,
    );
  const sources = wantsReports || !saved ? online : [saved];
  if (current && online.length) {
    result.notice =
      "These reports describe conditions in the locations and on the dates their publishers give.";
  }
  if (!sources.length && !photo) {
    result.noAIAnswer = true;
    result.notice =
      "There is no source passage for an AI answer. Try a more specific crop topic" +
      ($("webSearch").checked
        ? " or open a resource below."
        : " or turn on live search.");
    return result;
  }
  status("Running AI on this device…");
  try {
    const followup = /^(yes|no|what about|how about|does it|is it|why)\b/i.test(
      q,
    );
    const lastQuestion = followup
      ? previous.filter((t) => t.role === "user").at(-1)?.text || ""
      : "";
    const question = [lastQuestion.slice(0, 160), q]
      .filter(Boolean)
      .join(" ")
      .slice(-1500);
    const model = await askAI(
      question,
      sources.map((s) => s.note),
      photo,
      (mb) => status("Loading the photo model · " + mb + " MB loaded"),
    );
    const chosen = sources[model.index];
    if (model.observation) {
      result.observation = model.observation;
      result.notice =
        "AI photo description. Check visible details against the original photo.";
    }
    if (action.interpretPhoto && model.observation) {
      const features=fieldTerms(model.observation);
      const evidence={...state.caseFile, signs:[...new Set([...state.caseFile.signs,...features.signs])], parts:[...new Set([...state.caseFile.parts,...features.parts])]};
      const options=candidateEntries(entries,evidence,"").filter(x=>x.signs.some(w=>features.signs.includes(w))).slice(0,2);
      result.paragraphs=[]; result.sources=[]; result.pickGuides=false; result.photo=null;
      if (options.length) {
        result.referenceLinks=options.map(({entry})=>({title:"Compare "+entry.title+" on "+entry.crop,url:entry.source}));
        result.paragraphs.push({heading:"If those features are present",text:"These references share some of the described features. Check the actual plant before using them to narrow the cause.",refs:[]});
      }
      result.question=evidence.crop ? "Which of the described features can you confirm on the plant, and which look different?" : "What plant is pictured, and which of the described features can you confirm?";
      result.noAIAnswer=true;
      return result;
    }
    const text = model.answer.trim();
    if (chosen && text) {
      result.sources ||= [];
      let ref = result.sources.findIndex((s) => s.url === chosen.url);
      if (ref < 0) {
        const title = [chosen.title, chosen.publisher, chosen.date]
          .filter(Boolean)
          .join(" · ");
        ref = result.sources.push({ title, url: chosen.url }) - 1;
      }
      const para = {
        heading: "AI-selected source passage",
        text,
        refs: [ref + 1],
      };
      result.paragraphs = [
        para,
        ...(result.paragraphs || []).filter(
          (p) => p !== cited || !p.text.includes(text),
        ),
      ];
    } else if (sources.length) {
      result.noAIAnswer = true;
      result.notice = [
        result.notice,
        "The AI could not identify an answer in the available passages.",
      ]
        .filter(Boolean)
        .join(" ");
    }
  } catch {
    result.noAIAnswer = true;
    result.notice =
      "On-device AI could not finish. Showing the available guide and search results.";
  } finally {
    updateMode();
    showAttachment();
  }
  return result;
}

async function replyToTurn(q, action, photo, previous, fresh) {
  const asksForOffice = /\b(?:local|county|cooperative) extension(?: office| group| contact)?\b|\bextension (?:office|agent|contact)\b/i.test(q);
  let location = action.location;
  if (!location && state.referral && !fresh && !action.vote && !action.guide && !action.interpretPhoto && looksLikeLocation(q)) {
    const names = await getStates();
    const parsed = parseLocation(q, state.referral, names);
    const field = fieldTerms(q);
    if ((!field.crop && !field.signs.length && !isFieldReply(q) && !/\b(no|none|unsure|no idea|tell me more|management|treatment)\b/i.test(q)) || /\b(?:county|parish|borough)\b/i.test(q) ||
        (parsed.code && parsed.place !== q && q.includes(","))) location = parsed;
  }
  if (asksForOffice && !location) {
    const supplied = q.match(/\b(?:in|near|for)\s+([^?!.]{2,90})[?!\.]*$/i);
    if (supplied) location = parseLocation(supplied[1], state.referral, await getStates());
  }
  if (location || asksForOffice) {
    return {extension: await referralData(location, true), locationTurn: true};
  }
  if (state.referral && /^(skip|no thanks|thanks|thank you)[.!]?$/i.test(q)) {
    state.referral = null;
    return {question: "You can ask another crop question whenever you’re ready.", locationTurn: true};
  }
  state.referral = null;
  const result = await answerQuestion(q, action, photo, previous);
  if (action.identify && result.noAIAnswer && !state.photoNote) result.offerPhotoDescription=true;
  if (needsExtension(q, action, result)) {
    result.extension = await referralData(null, true);
    result.extension.recommended = true;
  }
  return result;
}
async function submit(text, action = {}) {
  if (state.pending) return;
  const fresh = state.file,
    photo = fresh || state.lastPhoto,
    q =
      (text || "").trim() || (fresh ? "What is this?" : "");
  if (!q) {
    status("Enter a question or add a photo.");
    $("question").focus();
    return;
  }
  if (q.length > 2000) {
    status("Shorten your question to 2,000 characters.");
    return;
  }
  const cropReply = photo && !fresh && state.photoAwaitingCrop && fieldTerms(q).crop && terms(q).length <= 3;
  if (photo && !action.location && !action.guide && !action.vote && !action.manual &&
      (cropReply || wantsPhotoID(q, fresh))) {
    action = {...action, identify: true};
    if (!state.photoNote && state.photoID?.photo !== photo && !aiReady() && !action.photoConsent) {
      const notice = el("p", null, "Compare your photo with the field guide’s crop disease and pest references. Include the crop name if you know it. First use downloads about 25 MB of model weights plus the runtime. Your photo stays in this browser.");
      const run = btn("Identify this photo", () => {
        $("dialog").close();
        submit(q, {...action, photoConsent: true});
      }, "send");
      const guide = btn("Use field guide", () => {
        $("dialog").close();
        submit(q, {...action, identify: false, manual: true});
      }, "secondary");
      openDialog("Identify a pest or disease", notice, run, guide);
      return;
    }
  }
  state.photoAwaitingCrop = false;
  const previous = state.history.slice();
  state.hasChat = true;
  go("assistant");
  const user = message("user");
  user.append(el("p", null, q));
  if (fresh) user.append(img(fresh, "Your field photo", "upload-thumb"));
  $("messages").append(user);
  $("question").focus({ preventScroll: true });
  $("question").value = "";
  state.file = null;
  state.lastPhoto = photo;
  showAttachment();
  setPending(true);
  status("Finding field resources…");
  try {
    const result = await replyToTurn(q, action, photo, previous, fresh);
    const reply = responseView(result, photo);
    if (!result.locationTurn) remember("user", q);
    if (!result.locationTurn) remember(
      "assistant",
      [
        result.observation,
        ...(result.paragraphs || []).map((p) => p.text),
        result.photo ? "Reference photo: " + result.photo.caption : "",
        result.question,
      ]
        .filter(Boolean)
        .join("\n"),
    );
    status("");
    if (
      state.tab === "assistant" &&
      !$("dialog").open &&
      document.activeElement === $("question")
    ) {
      // Keep keyboard focus and the visible reading position together.
      reply.querySelector(".who").focus();
    }
  } catch (err) {
    const n = message("assistant");
    n.append(
      el(
        "p",
        null,
        err.name === "AbortError"
          ? "The research service took too long. You can retry your question."
          : err.message,
      ),
    );
    const retry = btn(
      "Retry question",
      () => {
        if (state.pending) return;
        n.remove();
        user.remove();
        if (fresh) {
          state.file = fresh;
          showAttachment();
        }
        submit(q, action);
      },
      "secondary",
    );
    n.append(retry);
    showExtension(n, await referralData(null, true));
    appendReply(n);
    status("");
    if (
      state.tab === "assistant" &&
      !$("dialog").open &&
      document.activeElement === $("question")
    )
      n.querySelector(".who").focus();
  } finally {
    setPending(false);
  }
}
$("askForm").onsubmit = (e) => {
  e.preventDefault();
  submit($("question").value);
};
$("question").onkeydown = (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    $("askForm").requestSubmit();
  }
};
$("newChat").onclick = () => {
  if (state.pending) return;
  Object.assign(state, {
    history: [],
    file: null,
    caseFile: emptyCase(),
    lastPhoto: null,
    photoAwaitingCrop: false,
    photoID: null,
    lastGuide: null,
    hasChat: false,
    referral: null,
    lastFieldSearch: null,
    crop: "",
    region: "",
  });
  $("messages").replaceChildren();
  $("readReply").hidden = true;
  $("question").value = "";
  status("");
  showAttachment();
  updateContext();
  go("assistant");
  window.scrollTo(0, 0);
  $("question").focus({ preventScroll: true });
};
go("assistant");
updateMode();
if (
  window.parent !== window &&
  new URLSearchParams(location.search).get("embed") === "1"
) {
  document.body.classList.add("embed");
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !$("dialog").open)
      window.parent.postMessage("cpn-field-guide:close", "*");
  });
}
