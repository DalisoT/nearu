export function slugify(name: string): string {
  const cleaned = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return cleaned.length > 0 ? cleaned : "place";
}

export function buildSlug(name: string, id: string): string {
  const suffix = id.replace(/-/g, "").slice(0, 6).toLowerCase();
  return slugify(name) + "-" + suffix;
}
