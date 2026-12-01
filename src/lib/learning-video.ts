/** Convert supported public lesson links to fixed, privacy-conscious embed origins. */
export function learningVideoEmbed(value: string): string | null {
  let url: URL;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;

  const host = url.hostname.toLowerCase();
  let id: string | null = null;
  if (host === "youtube.com" || host === "www.youtube.com" || host === "m.youtube.com") {
    if (url.pathname === "/watch") id = url.searchParams.get("v");
    else if (/^\/(embed|shorts)\/[A-Za-z0-9_-]{11}$/.test(url.pathname)) id = url.pathname.split("/")[2];
  } else if (host === "youtu.be" || host === "www.youtu.be") {
    id = url.pathname.slice(1);
  }
  if (id !== null) return /^[A-Za-z0-9_-]{11}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null;

  if (host === "vimeo.com" || host === "www.vimeo.com" || host === "player.vimeo.com") {
    const match = url.pathname.match(/^\/(?:video\/)?([0-9]{1,20})\/?$/);
    return match ? `https://player.vimeo.com/video/${match[1]}` : null;
  }
  return null;
}
