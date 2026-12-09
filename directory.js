const files = ["guides", "catalog", "site_pages"];
const [guides, catalog, sitePages] = await Promise.all(files.map(async name => {
  const response = await fetch(new URL("./data/" + name + ".json", import.meta.url));
  if (!response.ok) throw new Error("Could not load the field guide. Refresh the page to retry.");
  return response.json();
}));
export default {
  guides,
  catalog: [...catalog.resources, ...sitePages],
  catalogCount: catalog.resources.length,
  images: Object.fromEntries(["field", ...guides.map(g => g.id)].map(id => [id, "./photos/" + id + ".jpg"])),
};
