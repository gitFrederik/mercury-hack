const PALETTE = ["#1ed760", "#ff4fa3", "#ffd23f", "#6ec6ff", "#b388ff", "#ff8a50", "#64ffda", "#f06292"];

export function genreColor(genre: string | null | undefined) {
  if (!genre) return "#888";
  let h = 0;
  for (const c of genre.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}
