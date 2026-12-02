export type HairStyle = "bob" | "long" | "short" | "twin";
export type Expression = "neutral" | "smile" | "shy" | "surprised";
export type Accessory = "headphones" | "glasses" | "none";

export interface AvatarSpec {
  bg: [string, string];
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  eye: string;
  outfit: string;
  accent: string;
  expression: Expression;
  accessory: Accessory;
}

export const DEFAULT_SPEC: AvatarSpec = {
  bg: ["#2a2140", "#141019"],
  skin: "#ffe4d0",
  hair: "#3a2f45",
  hairStyle: "bob",
  eye: "#2a1f2e",
  outfit: "#443a63",
  accent: "#ffb86b",
  expression: "neutral",
  accessory: "headphones",
};

const PALETTES: Array<Pick<AvatarSpec, "bg" | "hair" | "outfit" | "accent" | "skin" | "eye">> = [
  { bg: ["#2a2140", "#141019"], hair: "#3a2f45", outfit: "#443a63", accent: "#ffb86b", skin: "#ffe4d0", eye: "#2a1f2e" },
  { bg: ["#1c2b3a", "#0d141c"], hair: "#2b1f1a", outfit: "#33506b", accent: "#7fd1ff", skin: "#f6d7c3", eye: "#20303c" },
  { bg: ["#33202a", "#170f14"], hair: "#5a2b3a", outfit: "#5e3346", accent: "#ff9db0", skin: "#ffdccc", eye: "#3a1f2a" },
  { bg: ["#243024", "#101710"], hair: "#3d3220", outfit: "#4a5b3a", accent: "#c8e08a", skin: "#f3d2b8", eye: "#2a3320" },
  { bg: ["#2d2440", "#120e1c"], hair: "#1f1b2e", outfit: "#3b3566", accent: "#b9a6ff", skin: "#f1cdb6", eye: "#241f3a" },
];

function pick<T>(arr: T[], seed: number): T {
  return arr[Math.abs(seed) % arr.length];
}

function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return h;
}

/** 没有模型时，用角色设定稳定地“挑”一套配色，保证同一个人每次一样。 */
export function deriveSpec(name: string, persona: string): AvatarSpec {
  const seed = hash(`${name}|${persona}`);
  const p = pick(PALETTES, seed);
  const hairStyle = pick<HairStyle>(["bob", "long", "short", "twin"], seed >> 3);
  const expression = pick<Expression>(["neutral", "smile", "shy"], seed >> 5);
  return { ...DEFAULT_SPEC, ...p, hairStyle, expression };
}

const HEX = /^#[0-9a-f]{6}$/i;

export function normalizeSpec(raw: unknown, fallback: AvatarSpec): AvatarSpec {
  const r = (raw ?? {}) as Record<string, unknown>;
  const color = (v: unknown, def: string) => (typeof v === "string" && HEX.test(v) ? v : def);
  const bgRaw = Array.isArray(r.bg) ? r.bg : [];
  const enums = <T extends string>(v: unknown, allowed: readonly T[], def: T): T =>
    typeof v === "string" && (allowed as readonly string[]).includes(v) ? (v as T) : def;
  return {
    bg: [color(bgRaw[0], fallback.bg[0]), color(bgRaw[1], fallback.bg[1])],
    skin: color(r.skin, fallback.skin),
    hair: color(r.hair, fallback.hair),
    hairStyle: enums(r.hairStyle, ["bob", "long", "short", "twin"] as const, fallback.hairStyle),
    eye: color(r.eye, fallback.eye),
    outfit: color(r.outfit, fallback.outfit),
    accent: color(r.accent, fallback.accent),
    expression: enums(r.expression, ["neutral", "smile", "shy", "surprised"] as const, fallback.expression),
    accessory: enums(r.accessory, ["headphones", "glasses", "none"] as const, fallback.accessory),
  };
}

/** 用固定几何 + 参数渲染 SVG，不接收模型输出的任意 markup，避免 XSS。 */
export function renderAvatarSvg(spec: AvatarSpec): string {
  const { bg, skin, hair, hairStyle, eye, outfit, accent, expression, accessory } = spec;

  const backHair =
    hairStyle === "long"
      ? `M54 96 C50 56 74 38 100 38 C126 38 150 56 146 96 L150 168 C142 158 134 130 130 104 L70 104 C66 130 58 158 50 168 Z`
      : hairStyle === "short"
        ? `M62 92 C60 62 78 46 100 46 C122 46 140 62 138 92 L140 114 C132 108 128 98 126 90 L74 90 C72 98 68 108 60 114 Z`
        : `M56 96 C52 58 74 40 100 40 C126 40 148 58 144 96 L146 132 C138 128 132 116 130 104 L70 104 C68 116 62 128 54 132 Z`;

  const twinBuns =
    hairStyle === "twin"
      ? `<circle cx="52" cy="74" r="15" fill="${hair}"/><circle cx="148" cy="74" r="15" fill="${hair}"/>`
      : "";

  const eyes =
    expression === "shy"
      ? `<path d="M82 98 q6 5 12 0" fill="none" stroke="${eye}" stroke-width="3" stroke-linecap="round"/>
         <path d="M106 98 q6 5 12 0" fill="none" stroke="${eye}" stroke-width="3" stroke-linecap="round"/>`
      : `<ellipse cx="88" cy="97" rx="5.4" ry="6.6" fill="${eye}"/>
         <ellipse cx="112" cy="97" rx="5.4" ry="6.6" fill="${eye}"/>
         <circle cx="86" cy="95" r="2" fill="#fff8ef"/>
         <circle cx="110" cy="95" r="2" fill="#fff8ef"/>
         <circle cx="90" cy="100" r="1.1" fill="${accent}"/>
         <circle cx="114" cy="100" r="1.1" fill="${accent}"/>`;

  const mouth =
    expression === "smile"
      ? `<path d="M92 114 q8 8 16 0" fill="none" stroke="#b96a6a" stroke-width="2.2" stroke-linecap="round"/>`
      : expression === "surprised"
        ? `<ellipse cx="100" cy="117" rx="3.4" ry="4.4" fill="#b96a6a"/>`
        : `<path d="M94 116 q6 5 12 0" fill="none" stroke="#b96a6a" stroke-width="2.2" stroke-linecap="round"/>`;

  const blush = expression === "neutral" ? 0.24 : expression === "shy" ? 0.4 : 0.3;

  const accessorySvg =
    accessory === "headphones"
      ? `<path d="M62 86 C60 58 78 40 100 40 C122 40 140 58 138 86" fill="none" stroke="${accent}" stroke-width="7" stroke-linecap="round"/>
         <rect x="52" y="82" width="16" height="28" rx="8" fill="${accent}"/>
         <rect x="132" y="82" width="16" height="28" rx="8" fill="${accent}"/>
         <rect x="55" y="86" width="10" height="20" rx="5" fill="${outfit}"/>
         <rect x="135" y="86" width="10" height="20" rx="5" fill="${outfit}"/>
         <path d="M58 110 C64 122 74 128 82 130" fill="none" stroke="${accent}" stroke-width="3" stroke-linecap="round"/>
         <circle cx="83" cy="130" r="3.4" fill="${accent}"/>`
      : accessory === "glasses"
        ? `<rect x="76" y="89" width="22" height="16" rx="7" fill="none" stroke="${accent}" stroke-width="2.4"/>
           <rect x="102" y="89" width="22" height="16" rx="7" fill="none" stroke="${accent}" stroke-width="2.4"/>
           <path d="M98 96 h4" stroke="${accent}" stroke-width="2.4"/>`
        : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" role="img">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${bg[0]}"/><stop offset="1" stop-color="${bg[1]}"/>
    </linearGradient>
    <linearGradient id="hair" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${hair}"/><stop offset="1" stop-color="${bg[1]}"/>
    </linearGradient>
    <radialGradient id="skin" cx="0.45" cy="0.35" r="0.8">
      <stop offset="0" stop-color="${skin}"/><stop offset="1" stop-color="${skin}" stop-opacity="0.82"/>
    </radialGradient>
    <clipPath id="round"><circle cx="100" cy="100" r="100"/></clipPath>
    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="${accent}" stop-opacity="0.18"/>
      <stop offset="1" stop-color="${accent}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <g clip-path="url(#round)">
    <rect width="200" height="200" fill="url(#bg)"/>
    <circle cx="152" cy="40" r="60" fill="url(#glow)"/>
    <circle cx="44" cy="150" r="70" fill="${outfit}" opacity="0.10"/>

    <path d="M30 200 C34 160 62 146 100 146 C138 146 166 160 170 200 Z" fill="${outfit}"/>
    <path d="M82 148 L100 170 L118 148 L112 200 L88 200 Z" fill="${bg[1]}"/>

    ${twinBuns}
    <path d="${backHair}" fill="url(#hair)"/>

    <path d="M88 124 h24 v20 q-12 9 -24 0 Z" fill="${skin}" opacity="0.92"/>
    <path d="M70 84 C70 64 84 54 100 54 C116 54 130 64 130 84 L130 100 C130 118 116 130 100 130 C84 130 70 118 70 100 Z" fill="url(#skin)"/>
    <path d="M68 86 C68 60 84 48 100 48 C118 48 132 60 132 84 C126 78 122 72 118 68 C112 78 104 82 96 82 C88 82 80 78 74 72 C72 78 70 82 68 86 Z" fill="url(#hair)"/>
    <path d="M74 72 C80 80 90 84 100 84 C110 84 118 78 122 70" fill="none" stroke="${hair}" stroke-width="2" stroke-linecap="round" opacity="0.7"/>

    <path d="M82 88 q6 -4 12 -1" fill="none" stroke="${hair}" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M106 87 q6 -3 12 1" fill="none" stroke="${hair}" stroke-width="2.4" stroke-linecap="round"/>

    ${eyes}
    <path d="M100 102 q2 5 -1 7" fill="none" stroke="${skin}" stroke-width="1.8" stroke-linecap="round" opacity="0.9"/>
    ${mouth}
    <ellipse cx="78" cy="107" rx="7" ry="4" fill="#ff9d9d" opacity="${blush}"/>
    <ellipse cx="122" cy="107" rx="7" ry="4" fill="#ff9d9d" opacity="${blush}"/>

    ${accessorySvg}
    <path d="M128 62 C138 74 140 92 136 108" fill="none" stroke="${accent}" stroke-width="3" stroke-linecap="round" opacity="0.45"/>
  </g>
</svg>`;
}
