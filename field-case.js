import { fieldTerms, fieldWords } from "./field-search.js";

const scouting = {
  title: "University of Delaware Extension · Diagnosing field crop problems",
  url: "https://www.udel.edu/academics/colleges/canr/cooperative-extension/fact-sheets/diagnosing-field-crop-problems/",
};
const ipm = {
  title: "EPA · Integrated pest management principles",
  url: "https://www.epa.gov/safepestcontrol/integrated-pest-management-ipm-principles",
};
const clinic = {
  title: "University of Missouri Extension · Plant diagnostic clinic",
  url: "https://extension.missouri.edu/publications/f260",
};
const umn =
  "https://extension.umn.edu/agriculture/specialty-crops/vegetable-farming/disease-management/";
const specifics = {
  "apple-apple-scab": [
    "Check young leaves for olive-green spots with a velvety surface. Look for similar spots on fruit.",
    "Clear fallen leaves from under affected trees. When replacing trees, ask about scab-resistant cultivars suited to your area.",
    "https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/yard-and-garden-problems/apple-scab",
  ],
  "squash-powdery-mildew": [
    "Inspect both sides of older leaves for white, powdery colonies.",
    "Record when the first colonies appear. For future plantings, compare resistant varieties and spacing that allows air to move through the canopy.",
    umn + "powdery-mildew-of-cucurbits",
  ],
  "grape-black-rot": [
    "Inspect tan leaf lesions for small black dots and check clusters for shriveled, dark berries.",
    "Remove old, shriveled fruit and compare the timing of new symptoms with the vine’s growth stage.",
    "https://extension.psu.edu/grape-disease-black-rot",
  ],
  "tomato-septoria-leaf-spot": [
    "Look for small pale-centered spots with dark specks. Compare these with the larger target-like rings typical of early blight.",
    "",
    "https://apps.extension.umn.edu/garden/diagnose/plant/vegetable/tomato/leavesspots.html",
  ],
  blight: [
    "Examine older leaves for dark lesions with rings nested inside one another. Photograph the entire plant to show where symptoms began.",
    "Mulch beneath the plants to limit soil splash. Water at soil level and plan rotation away from tomato and potato.",
    umn + "early-blight-in-tomato-and-potato",
  ],
  aphid: [
    "Use a hand lens to look for two short tubes near the rear of the insect. Count live aphids on whole soybean plants at several field stops.",
    "Use the crop growth stage, average aphid count, share of plants infested and whether counts are rising to interpret the local action threshold.",
    "https://extension.umn.edu/agriculture/crop-production/soybean/scouting-for-soybean-aphid",
  ],
  "soybean-frogeye-leaf-spot": [
    "Examine spots on younger leaves. Compare their gray centers and reddish-purple borders with the photos in the guide.",
    "For future plantings, consider a resistant soybean variety and a nonhost crop in the rotation. Local advice can account for the field’s history.",
    "https://cropprotectionnetwork.org/publications/an-overview-of-frogeye-leaf-spot",
  ],
  "potato-colorado-potato-beetle": [
    "Look beneath leaves for orange egg clusters. Adult beetles have dark lengthwise stripes on pale wing covers.",
    "Record defoliation, crop stage and the sizes of larvae present. Compare these observations with the threshold for the crop and region.",
    "https://extension.umn.edu/garden-and-home/yard-and-garden/yard-and-garden-insects/colorado-potato-beetle",
  ],
};
specifics["potato-early-blight"] = specifics.blight;
let atlasPromise;
export function loadAtlas() {
  if (!atlasPromise)
    atlasPromise = Promise.all(["diagnostic-atlas", "cpn-conditions"].map(async name => {
      const response = await fetch(new URL("./data/" + name + ".json", import.meta.url));
      if (!response.ok) throw Error("Field guide unavailable");
      return response.json();
    })).then(groups => groups.flat())
      .catch((e) => {
        atlasPromise = null;
        throw e;
      });
  return atlasPromise;
}

export function emptyCase() {
  return {
    crop: "",
    signs: [],
    parts: [],
    excluded: [],
    pattern: "",
    stage: "",
    extent: "",
    timing: "",
    candidates: [],
    excludedIds: [],
  };
}
const patternRE =
  /\b(?:field edges?|edges? of (?:the |my )?(?:field|garden)|along (?:a |the )?rows?|low (?:spots?|areas?)|scattered|in (?:small |large )?patches|throughout (?:the |my )?(?:field|garden)|whole field|one plant|single plant)\b/i;
const stageRE =
  /\b(?:seedlings?|flowering|bloom(?:ing)?|fruiting|tasseling|vegetative|pod fill|silking|heading|tillering|[rv]\d{1,2})\b/i;
const extentRE =
  /\b(?:\d+\s*(?:of|out of)\s*\d+\s*(?:plants?|leaves|trees|vines|stems)?|\d+(?:\.\d+)?\s*(?:%|percent)(?:\s+of\s+(?:the\s+)?(?:plants?|leaves|trees|field))?)/i;
const timeRE =
  /\b(?:yesterday|today|last (?:week|month)|(?:\d+|one|two|three|four|a few) (?:days?|weeks?) ago)\b/i;
const insectWords =
  /\b(?:insects?|bugs?|beetles?|aphids?|mites?|larvae|larva|nymphs?|caterpillars?|eggs?|winged|antennae|chewing|honeydew|webbing|frass|stippling|tunneling|borers?)\b/i;
export const adviceRequest = (q) =>
  /\b(?:recommend\w*|treat\w*|manage\w*|control|prevent\w*|spray|threshold|fungicide|insecticide|what (?:should|can|do) (?:i|we) do|next steps?)\b/i.test(
    q,
  );

export function updateCase(previous, q, preferredCrop = "", fresh = false, namedHost) {
  const parsed = fieldTerms(q);
  const stated = q.match(
    /\b(?:my (?:crop|plant|tree) is|the (?:crop|host) is|what(?:'s|’s| is) wrong with my)\s+(?:(?:a|an)\s+)?([a-z]+(?:[- ][a-z]+)?)[?.!]?$/i,
  )?.[1];
  const crop =
    (namedHost ?? parsed.crop) || stated?.toLowerCase() || previous.crop || preferredCrop;
  const reset = crop && previous.crop && crop !== previous.crop;
  const s =
    reset || fresh
      ? emptyCase()
      : {
          ...previous,
          signs: [...previous.signs],
          parts: [...previous.parts],
          excluded: [...previous.excluded],
        };
  s.crop = crop || (!reset && previous.crop) || "";
  // Keep an explicit absence from becoming positive evidence in the differential.
  const positive = q.replace(
    /\b(?:no|without|not seeing|don't see|do not see)\s+([^,.!?;]{1,68}?)(?=\s+(?:but|and there|although|with)\b|[,.!?;]|$)/gi,
    (_, text) => {
      const absent = fieldWords(text).filter(
        (w) => !["any", "sign", "of"].includes(w),
      );
      s.excluded = [...new Set([...s.excluded, ...absent])];
      s.signs = s.signs.filter((w) => !absent.includes(w));
      return " ";
    },
  );
  const f = fieldTerms(positive);
  const extra = fieldWords(positive).filter((w) =>
    /^(?:insect|bug|beetle|aphid|mite|larva|nymph|caterpillar|egg|wing|snout|shield|antennae|frass|stippling|honeydew|webbing|tunnel|velvety|olive|concentric|target|silvery|skeletonized)$/.test(
      w,
    ),
  );
  const added = [...f.signs, ...extra];
  s.excluded = s.excluded.filter((w) => !added.includes(w));
  s.signs = [...new Set([...s.signs, ...added])].slice(-14);
  s.parts = [...new Set([...s.parts, ...f.parts])].slice(-8);
  for (const [key, pattern] of Object.entries({
    pattern: patternRE,
    stage: stageRE,
    extent: extentRE,
    timing: timeRE,
  })) {
    const found = positive.match(pattern);
    if (found) s[key] = found[0].toLowerCase();
  }
  return s;
}
export function isFieldReply(q) {
  const f = fieldTerms(q);
  return Boolean(
    f.crop ||
    f.signs.length ||
    f.parts.length ||
    insectWords.test(q) ||
    patternRE.test(q) ||
    stageRE.test(q) ||
    extentRE.test(q) ||
    timeRE.test(q),
  );
}
function normalizedName(text) {
  const words = String(text || "").toLowerCase().match(/[a-z]+/g) || [];
  return words.flatMap(w => fieldWords(w)).map(word =>
    word.length > 3 && word.endsWith("s") && !/(ss|is|us|ps)$/.test(word) ? word.slice(0, -1) : word
  ).join(" ");
}
function matchedLabel(entry, words) {
  let best = "";
  for (const label of [entry.title, entry.organism, ...(entry.aliases || [])]) {
    if (!label) continue;
    const name = normalizedName(label);
    if (name.length > best.length && words.includes(" " + name + " ")) best = name;
  }
  return best;
}

// A plant name within an organism name is not necessarily the host in the question.
export function resolveNamedHost(q, entries, previousCrop) {
  const detected = fieldTerms(q).crop;
  if (!detected) return;
  const words = " " + normalizedName(q) + " ";
  const hits = entries.map(e => ({e, label:matchedLabel(e, words)})).filter(x => x.label);
  const longest = Math.max(0, ...hits.map(x => x.label.length));
  const best = hits.filter(x => x.label.length === longest);
  if (!best.length || !fieldWords(best[0].label).includes(detected)) return;
  const remainingHost = fieldTerms(words.replace(" " + best[0].label + " ", " ")).crop;
  if (remainingHost) return remainingHost;
  const hosts = [...new Set(best.map(x => x.e.crop))];
  if (hosts.includes(previousCrop)) return previousCrop;
  return hosts.includes(detected) ? detected : hosts.length === 1 ? hosts[0] : "";
}
export function candidateEntries(entries, s, q) {
  const words = " " + normalizedName(q) + " ";
  const scores = [];
  for (const e of entries) {
    if (s.crop && e.crop !== s.crop) continue;
    const specificity = matchedLabel(e, words).length;
    const named = specificity > 0;
    if (e.support === "resource" && !named) continue;
    if (s.excludedIds.includes(e.id)) continue;
    const terms = new Set(
      fieldWords(
        [e.title, e.mark, e.keywords.join(" "), specifics[e.id]?.[0]].join(" "),
      ),
    );
    const signs = s.signs.filter((w) => terms.has(w));
    if (!named && (signs.length === 0 || !s.crop)) continue;
    const score =
      (named ? 40 + specificity : 0) +
      signs.reduce(
        (t, w) =>
          t + (/^(?:brown|yellow|black|dark|spot|white|red)$/.test(w) ? 1 : 3),
        0,
      ) +
      s.parts.filter((w) => terms.has(w)).length -
      s.excluded.filter((w) => terms.has(w)).length * 2;
    if (named || (score >= 3 && (signs.length >= 2 || score >= 4)))
      scores.push({ entry: e, score, named, specificity, signs });
  }
  return scores.sort(
    (a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title),
  );
}
function nextQuestion(s, pest) {
  if (!s.crop)
    return "What plant is affected? The crop helps distinguish problems that look alike.";
  if (!s.parts.length)
    return pest
      ? "Where on the plant did you see the insect or feeding injury?"
      : "Which part showed symptoms first: older leaves, new growth, stems, roots or fruit?";
  if (!s.pattern)
    return "Are affected plants scattered, clustered in patches, along an edge, or spread throughout the planting?";
  if (!s.stage) return "What growth stage is the crop in?";
  if (!s.extent)
    return "How many plants did you check, and how many were affected?";
  if (!s.timing)
    return "When did you first notice the problem, and is it changing?";
  return "Which feature differs most from the reference, or what management decision are you trying to make?";
}
function focusedCheck(e) {
  const name = e.title.toLowerCase();
  if (specifics[e.id]?.[0]) return specifics[e.id][0];
  if (/nematode/.test(name))
    return "Compare roots and growth on affected and nearby healthy plants. Ask a diagnostic clinic which samples it needs to identify nematodes.";
  if (e.kind === "Pest") {
    if (/borer|tuberworm|leafminer|leafroller|pinworm/.test(name))
      return "Look for the insect at the margin of fresh injury. Photograph the entry hole, mine or folded leaf and any insect you can see.";
    if (/aphid|mite|whitefly|scale|psyllid|hopper|thrips|mealybug/.test(name))
      return "Use a hand lens on new growth and leaf undersides. Photograph the insect from above and from the side, with a size reference.";
    return "Check several damaged and nearby undamaged plants. Photograph the insect’s head, back and side beside a size reference, and note its life stage.";
  }
  if (/wilt|root|crown|stem|stalk/.test(name))
    return "Compare roots, the crown and the lower stem on a recently affected plant and a nearby healthy plant. Note where discoloration begins.";
  if (/fruit|ear rot|boll|pod/.test(name))
    return "Check where damage begins on the fruit, ear or pod. Photograph that area as well as the surrounding plant.";
  return "Compare early and advanced symptoms on both leaf surfaces. Include a whole-plant photo that shows which leaves were affected first.";
}
function ref(result, title, url) {
  let i = result.sources.findIndex((s) => s.url === url);
  if (i < 0) i = result.sources.push({ title, url }) - 1;
  return i + 1;
}
export function assessment(
  s,
  candidates,
  { mode = "text", management = false } = {},
) {
  const out = { paragraphs: [], sources: [], fieldAssessment: true };
  const entries = candidates.slice(0, 3),
    first = entries[0],
    pest = first?.kind === "Pest";
  const add = (heading, text, refs = []) =>
    out.paragraphs.push({ heading, text, refs });
  if (first?.support === "resource") {
    const refId = ref(out, first.publisher + " · " + first.title, first.source);
    add("Covered in CPN resources", "CPN covers " + first.title + " on " + first.crop +
      ". This source provides background. To identify it in your field, record the affected plant part, the pattern of injury and any insect you can see.", [refId]);
    out.question = "For help confirming the cause or choosing a response, what state and town or county are you in?";
    out.noAIAnswer = true;
    return out;
  }
  const counts = s.extent.match(/(\d+)\s*(?:of|out of)\s*(\d+)/);
  const proportion =
    counts && +counts[2] > 0 && +counts[1] <= +counts[2]
      ? " (" + Math.round((100 * counts[1]) / counts[2]) + "% of those checked)"
      : "";
  const facts = [
    s.crop,
    ...s.signs,
    ...s.parts,
    s.stage,
    s.pattern,
    s.extent + proportion,
    s.timing,
    ...s.excluded.map((x) => "no " + x),
  ].filter(Boolean);
  if (facts.length > 1) add("What you reported", facts.join(" · "));
  if (!first) {
    if (s.pattern || s.signs.length) {
      const check = s.signs.some((w) => insectWords.test(w))
        ? "Check leaf undersides, growing tips and stems for the insect itself. Record its size, life stage and whether feeding injury occurs on those same plants."
        : "Photograph both leaf surfaces, the whole plant, and the edge between healthy and affected plants. Note any recent irrigation, weather or field operation that follows the same pattern.";
      add("Evidence to collect", check, [
        ref(out, scouting.title, scouting.url),
      ]);
    }
    add(
      "Narrowing the cause",
      "There isn’t enough evidence to name a pest or disease yet. Compare a recently affected plant with a nearby healthy one. Check whether the pattern follows rows, low areas or a recent field operation.",
      [ref(out, scouting.title, scouting.url)],
    );
    if (management)
      add(
        "What you can do now",
        "Keep a count of affected plants and photograph the same area again to track change. Before choosing a treatment, share the photos and field history with Extension so they can assess whether a pest, disease or growing condition is responsible.",
        [ref(out, clinic.title, clinic.url)],
      );
    out.sources.push({
      title:
        "University of Minnesota Extension · Garden plant diagnostic guide",
      url: "https://apps.extension.umn.edu/garden/diagnose/plant/",
    });
    const query = [fieldTerms(s.crop).crop, ...s.signs, ...s.parts]
      .filter(Boolean)
      .join(" ");
    if (query)
      out.external = {
        title: "Search university Extension for " + query,
        url:
          "https://www.google.com/search?" +
          new URLSearchParams({
            q: query + " plant diagnosis extension site:edu",
          }),
      };
    out.question = nextQuestion(s, false);
    out.noAIAnswer = true;
    return out;
  }
  entries.forEach((e, i) => {
    const link = ref(out, e.publisher + " · " + e.title, e.source);
    const heading =
      e.kind === "Abiotic lookalike" ? "Environmental or crop injury to compare" :
      mode === "photo" && entries.length === 1
        ? "Possible photo match"
        : entries.length > 1
          ? "Compare " + e.title
          : mode === "named"
            ? "Field guide entry"
            : "Possibility to check";
    const title =
      e.title +
      " on " +
      e.crop +
      (e.organism ? " (" + e.organism + ")" : "") +
      ".";
    const evidence =
      e.mark ||
      specifics[e.id]?.[0] ||
      "Use the labeled reference photographs to compare the visible features and the affected plant part.";
    const why =
      mode === "photo"
        ? entries.length === 1
          ? " Your photo resembles labeled reference images. "
          : " One of the closer visual references. "
        : " ";
    const citations = [link];
    if (e.cpnGuide) citations.push(ref(out, "CPN encyclopedia · " + e.title, e.cpnGuide));
    if (!e.mark && specifics[e.id]?.[0])
      citations.push(
        ref(out, "Extension field guidance · " + e.title, specifics[e.id][2]),
      );
    const terms = new Set(
      fieldWords(
        [e.mark, e.title, e.keywords.join(" "), specifics[e.id]?.[0]].join(" "),
      ),
    );
    const overlap =
      mode === "text" ? s.signs.filter((w) => terms.has(w)).slice(0, 4) : [];
    const support = overlap.length
      ? " Features shared with your description include " +
        overlap.join(", ") +
        "."
      : "";
    add(heading, title + why + evidence + support, citations);
  });
  const check = specifics[first.id];
  if (first.scouting?.length)
    add("Scouting this issue", first.scouting.join(" "), [
      ref(out, first.publisher + " · " + first.title, first.source),
    ]);
  const observed =
    !first.mark && check?.[0]
      ? "Compare younger and older tissue on several plants and photograph the earliest visible change. Note whether the same signs occur on nearby plants."
      : focusedCheck(first);
  add("What to check next", observed, [
    check
      ? ref(out, "Extension field guidance · " + first.title, check[2])
      : ref(out, scouting.title, scouting.url),
  ]);
  if (management || entries.length === 1) {
    if (check?.[1])
      add("Management considerations", check[1], [
        ref(out, "Extension field guidance · " + first.title, check[2]),
      ]);
    else if (first.management?.length)
      add("Management considerations", first.management.join(" "), [
        ref(out, first.publisher + " · " + first.title, first.source),
      ]);
    else if (pest && !/nematode/i.test(first.title))
      add(
        "Management considerations",
        "Record the pest count and fresh feeding injury on several plants, along with the crop stage. Check the local threshold for that crop and pest before deciding whether treatment is warranted.",
        [ref(out, ipm.title, ipm.url)],
      );
    else
      add(
        "Management considerations",
        "Record how many plants are affected and whether new tissue is developing symptoms. A local diagnostic clinic can use the crop stage, field history and a sample to help select an appropriate response.",
        [ref(out, clinic.title, clinic.url)],
      );
  }
  out.question = nextQuestion(s, pest);
  out.noAIAnswer = entries.length > 1 || /laboratory test|diagnostic lab|diagnostic clinic|nematode test/i.test(first.mark);
  return out;
}
