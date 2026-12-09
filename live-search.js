import {fieldWords} from "./field-search.js";

// Each publisher exposes a public WordPress search API. Only the selected topic is sent.
const publishers = [
  {origin: "https://ipcm.wisc.edu", name: "Wisconsin IPM"},
  {origin: "https://fieldcropnews.com", name: "Ontario Field Crop News"},
  {origin: "https://extension.entm.purdue.edu", path: "/newsletters/pestandcrop", name: "Purdue Pest & Crop"},
];

function plain(html) {
  const element = document.createElement("textarea");
  element.innerHTML = String(html || "").replace(/<[^>]*>/g, " ");
  return element.value.replace(/\s+/g, " ").trim();
}
function relevance(text, plan) {
  const words = new Set(fieldWords(text));
  if (plan.crop && !words.has(plan.crop)) return 0;
  const count = plan.core.filter(w => words.has(w)).length;
  // Require the full symptom/topic combination, allowing ordinary word variants.
  if (count < plan.core.length) return 0;
  return 1 + count + plan.parts.filter(w => words.has(w)).length;
}
function passage(text, title, plan) {
  const sentences = text.match(/[^.!?]+(?:[.!?](?=\s|$)|$)/g) || [];
  let best = "", score = 0;
  for (const sentence of sentences) {
    const value = sentence.trim();
    if (value.length < 30 || value.length > 440) continue;
    const words = new Set(fieldWords(value));
    if (plan.core.length && !plan.core.some(w => words.has(w))) continue;
    const hits = relevance(title + " " + value, plan);
    if (hits > score) { score = hits; best = value; }
  }
  return best;
}
async function queryPublisher(publisher, plan, query) {
  const url = new URL((publisher.path || "") + "/wp-json/wp/v2/posts", publisher.origin);
  url.search = new URLSearchParams({search: query, per_page: "6", _fields: "title,link,date,excerpt,content"});
  const response = await fetch(url, {signal: AbortSignal.timeout(12000), credentials: "omit", referrerPolicy: "no-referrer"});
  if (!response.ok) throw new Error("Publisher unavailable");
  const results = [];
  for (const post of await response.json()) {
    const source = new URL(post.link);
    if (source.origin !== publisher.origin) continue;
    const title = plain(post.title?.rendered);
    if (!title) continue;
    const body = plain(post.content?.rendered || post.excerpt?.rendered);
    const note = passage(body, title, plan);
    if (!note && !relevance(title, plan)) continue;
    results.push({title, url: source.href, publisher: publisher.name, date: String(post.date || "").slice(0,10), note});
  }
  return results;
}
async function searchPublisher(publisher, plan) {
  const first = await queryPublisher(publisher, plan, plan.topic);
  if (first.length || !plan.alternative) return first;
  try { return await queryPublisher(publisher, plan, plan.alternative); }
  catch { return first; }
}
export async function liveSearch(plan) {
  const responses = await Promise.allSettled(publishers.map(p => searchPublisher(p, plan)));
  const available = responses.filter(r => r.status === "fulfilled");
  const all = available.flatMap(r => r.value);
  const sorted = all.sort((a,b) => {
    const weight = r => Number(Boolean(relevance(r.title, plan))) * 2 + Number(Boolean(r.note));
    return weight(b) - weight(a) || b.date.localeCompare(a.date);
  });
  const firstByPublisher = new Map();
  for (const hit of sorted) if (!firstByPublisher.has(hit.publisher)) firstByPublisher.set(hit.publisher, hit);
  return {results: [...new Set([...firstByPublisher.values(), ...sorted])].slice(0, 4),
    available: available.length, total: publishers.length};
}
