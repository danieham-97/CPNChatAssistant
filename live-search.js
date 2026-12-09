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
function passage(text, topic) {
  const words = topic.toLowerCase().split(/\s+/);
  const sentences = text.match(/[^.!?]+(?:[.!?](?=\s|$)|$)/g) || [];
  let best = "", bestScore = 0;
  for (const sentence of sentences) {
    const value = sentence.trim();
    if (value.length < 30 || value.length > 440) continue;
    const lower = value.toLowerCase();
    const tokens = new Set(lower.match(/[a-z]+/g) || []);
    if (!words.every(word => tokens.has(word))) continue;
    const score = 1 + Number(lower.includes(topic.toLowerCase())) +
      Number(/scout|look for|symptom|lesion|leaf|leaves/.test(lower));
    if (score > bestScore) { best = value; bestScore = score; }
  }
  return best;
}
async function searchPublisher(publisher, topic) {
  const url = new URL((publisher.path || "") + "/wp-json/wp/v2/posts", publisher.origin);
  url.search = new URLSearchParams({search: topic, per_page: "4", _fields: "title,link,date,excerpt,content"});
  const response = await fetch(url, {signal: AbortSignal.timeout(12000), credentials: "omit", referrerPolicy: "no-referrer"});
  if (!response.ok) throw new Error("Publisher unavailable");
  const results = [];
  for (const post of await response.json()) {
    const source = new URL(post.link);
    if (source.origin !== publisher.origin) continue;
    const title = plain(post.title?.rendered);
    if (!title) continue;
    const body = plain(post.content?.rendered || post.excerpt?.rendered);
    const note = passage(body, topic);
    if (!note && !title.toLowerCase().includes(topic.toLowerCase())) continue;
    results.push({title, url: source.href, publisher: publisher.name, date: String(post.date || "").slice(0,10), note});
  }
  return results;
}
export async function liveSearch(topic) {
  const responses = await Promise.allSettled(publishers.map(p => searchPublisher(p, topic)));
  const available = responses.filter(r => r.status === "fulfilled");
  const all = available.flatMap(r => r.value);
  const sorted = all.sort((a,b) => {
    const weight = r => Number(r.title.toLowerCase().includes(topic.toLowerCase())) * 2 + Number(Boolean(r.note));
    return weight(b) - weight(a) || b.date.localeCompare(a.date);
  });
  const firstByPublisher = new Map();
  for (const hit of sorted) if (!firstByPublisher.has(hit.publisher)) firstByPublisher.set(hit.publisher, hit);
  return {results: [...new Set([...firstByPublisher.values(), ...sorted])].slice(0, 4),
    available: available.length, total: publishers.length};
}
