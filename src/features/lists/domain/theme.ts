import { z } from "zod";
export const occasions = [
  "birthday",
  "christmas",
  "wedding",
  "babyShower",
  "housewarming",
  "graduation",
  "other",
] as const;

export const themes = ["occasion", ...occasions] as const;

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/u);

export const themeDetails = z.object({
  theme: z.enum(themes),
  theme_accent: color.nullable(),
  theme_background: color.nullable(),
});

const palettes = {
  birthday: { accent: "#c02a58", background: "#fff1f4" },
  christmas: { accent: "#1b674d", background: "#edf8ed" },
  wedding: { accent: "#855785", background: "#f9edf8" },
  babyShower: { accent: "#476898", background: "#ebf4ff" },
  housewarming: { accent: "#9d502c", background: "#fff1e4" },
  graduation: { accent: "#4c4b90", background: "#efeeff" },
  other: { accent: "#237570", background: "#e8f8f3" },
};

export function listPalette(
  list: z.infer<typeof themeDetails> & { occasion: (typeof occasions)[number] }
) {
  const preset =
    palettes[list.theme === "occasion" ? list.occasion : list.theme];
  return {
    accent: list.theme_accent ?? preset.accent,
    background: list.theme_background ?? preset.background,
  };
}

export function textColor(background: string) {
  const channels = [1, 3, 5].map((offset) => {
    const value =
      Number.parseInt(background.slice(offset, offset + 2), 16) / 255;
    return value <= 0.040_45 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const [red, green, blue] = channels;
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue >= 0.179
    ? "#000"
    : "#fff";
}
