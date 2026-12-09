import assert from "node:assert/strict";
import {test} from "node:test";
import {readFile} from "node:fs/promises";
import {assessment, candidateEntries, emptyCase, resolveNamedHost, updateCase} from "../field-case.js";
import {cpnSearchLink, resourceVocabulary} from "../cpn-search.js";
import {photoCandidates} from "../photo-id.js";

const load = name => readFile(new URL("../data/" + name + ".json", import.meta.url), "utf8").then(JSON.parse);
const [visual, extra, catalog, index, manifest] = await Promise.all(
  ["diagnostic-atlas","cpn-conditions","catalog","cpn-search","photo-atlas/index"].map(load));
const entries = [...visual, ...extra];

test("each CPN encyclopedia listing maps to one entry with an accessible public source", () => {
  const expected = catalog.resources.filter(r => r.url.includes("/encyclopedia/")).map(r => r.url).sort();
  assert.deepEqual(entries.filter(e => e.cpnArticle).map(e => e.cpnArticle).sort(), expected);
  assert.equal(new Set(entries.map(e => e.id)).size, entries.length);
  const missing = new Set(index.missing.map(i => "https://cropprotectionnetwork.org/" + index.paths[i]));
  assert.ok(entries.every(e => !missing.has(e.source) && !missing.has(e.cpnGuide)));
});

test("terms in a CPN publication body are findable when missing from the title", () => {
  const words = resourceVocabulary(index);
  assert.equal(words.size, catalog.resources.length);
  const reports = catalog.resources.filter(r => r.title.includes("Corn Invertebrate Loss"));
  assert.ok(reports.some(r => ["banks","grass","mite"].every(w => words.get(r.url).has(w))));
  assert.equal(new URL(cpnSearchLink("corn & mites")).searchParams.get("q"), "corn & mites");
});

test("new photo entries have real vectors and mention-only sources cannot trigger a diagnosis", async () => {
  const refs = (await Promise.all(manifest.map(f => load("photo-atlas/"+f.slice(0,-5))))).flat();
  const counts = new Map();
  for (const [id] of refs) counts.set(id,(counts.get(id)||0)+1);
  for (const e of extra) assert.equal(e.photos, counts.get(e.id)||0);
  const textOnly = extra.filter(e => e.photos === 0);
  const scores = textOnly.map(e => [e.id,1,1]);
  assert.deepEqual(photoCandidates(scores, entries, "wheat").entries, []);
  const s = updateCase(emptyCase(), "My corn has yellow leaves");
  assert.ok(candidateEntries(entries,s,"").every(x => x.entry.support !== "resource"));
  const mention = candidateEntries(entries,s,"Banks grass mite")[0].entry;
  assert.equal(mention.support,"resource");
  const result = assessment(s,[mention],{management:true});
  assert.equal(result.noAIAnswer,true);
  assert.ok(result.sources[0].url.includes("corn-invertebrate-loss"));
  assert.ok(!result.paragraphs.some(p => /Management/.test(p.heading)));
});

test("names containing another plant respect a stated host and named lab-only conditions refer out", () => {
  assert.equal(resolveNamedHost("Could this be peanut mottle virus?", entries, ""), "soybean");
  assert.equal(resolveNamedHost("Western bean cutworm on my beans", entries, ""), "bean");
  const s = updateCase(emptyCase(),"on soybean");
  const item = candidateEntries(entries,s,"PeMoV")[0].entry;
  const result = assessment(s,[item],{mode:"named"});
  assert.match(result.paragraphs.map(x=>x.text).join(" "), /laboratory test/);
  assert.ok(result.noAIAnswer);
});
