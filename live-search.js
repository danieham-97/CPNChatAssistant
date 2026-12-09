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
function passage(text, topicWords) {
  const sentences = text.match(/[^.!?]+(?:[.!?](?=\s|$)|$)/g) || [];
  let best = "", score = 0;
  for (const sentence of sentences) {
    const value = sentence.trim();
    if (value.length < 35 || value.length > 400) continue;
    const lower = value.toLowerCase();
    const matches = topicWords.filter(w => lower.includes(w)).length;
    if (matches > score) { best = value; score = matches; }
  }
  return best;
}
async function searchPublisher(publisher, topic) {
  const url = new URL((publisher.path || "") + "/wp-json/wp/v2/posts", publisher.origin);
  url.search = new URLSearchParams({search: topic, per_page: "4", _fields: "title,link,date,excerpt,content"});
  const response = await fetch(url, {signal: AbortSignal.timeout(12000), credentials: "omit", referrerPolicy: "no-referrer"});
  if (!response.ok) throw new Error("Publisher unavailable");
  const words = topic.toLowerCase().match(/[a-z]{3,}/g) || [];
  const results = [];
  for (const post of await response.json()) {
    const source = new URL(post.link);
    if (source.origin !== publisher.origin) continue;
    const title = plain(post.title?.rendered);
    if (!title) continue;
    const body = plain(post.content?.rendered || post.excerpt?.rendered);
    const combined = (title + " " + body).toLowerCase();
    if (!words.every(word => combined.includes(word))) continue;
    results.push({title, url: source.href, publisher: publisher.name, date: String(post.date || "").slice(0,10),
      note: passage(body, words)});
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
  return {results: sorted.slice(0, 4), available: available.length, total: publishers.length};
}
