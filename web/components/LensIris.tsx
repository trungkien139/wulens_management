import type { CSSProperties } from "react";

// The shop sells colored lenses, so each model is drawn in the color its name describes.
// Order matters: "Cream brown" is a beige, "TIA-GR" is gray, "Moss Green" is green.
const colors: [RegExp, string][] = [
  [/green|olive|moss|sage|luna/, "#6f8a4a"],
  [/blue|\bblu\b|nav-blu|lapis|marine/, "#4d7fa6"],
  [/violet|poppy/, "#8a6aa8"],
  [/pink/, "#c27f8a"],
  [/beige|cream/, "#b89868"],
  [/black|đen/, "#34312d"],
  [/choco|brown|mocha|caramel|amber|\bbr\b|icbr|mil-ch|burnt|ocher/, "#8a5a32"],
  [/gr[ae]y|\bgr\b|icgr/, "#7d8587"],
];

export function LensIris({ name, size = 48 }: { name: string; size?: number }) {
  const text = name.toLowerCase();
  const clear = /clear|\bcle\b/.test(text);
  const color = clear ? "#cfe0e2" : colors.find(([pattern]) => pattern.test(text))?.[1] ?? "#989c89";
  return <span aria-hidden className={`iris ${clear ? "iris-clear" : ""}`}
    style={{ "--iris": color, "--size": `${size}px` } as CSSProperties} />;
}
