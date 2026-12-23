/**
 * Die Avatare zur Auswahl im Profil: Neonschilder ohne Hintergrund, gezeichnet auf 200 x 200.
 * Die Kennungen stehen in shared/profile.ts, die Namen in texts.ts.
 */
import type { AvatarId } from "../shared/profile";

type Color = readonly [glow: string, core: string];
const PINK: Color = ["#ff2f8e", "#ffd3e6"];
const TEAL: Color = ["#12c9bd", "#cffffa"];
const AMBER: Color = ["#ff9d00", "#fff0b8"];
const VIOLET: Color = ["#a03bff", "#ecd3ff"];

const circle = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;

const SIGNS = {
  katze: [[PINK, "M56 92L52 48L84 68Q100 64 116 68L148 48L144 92Q156 112 146 132Q130 156 100 156Q70 156 54 132Q44 112 56 92Z"], [TEAL, "M78 100V112M122 100V112M94 126L100 132L106 126M34 112L52 116M36 134L54 130M166 112L148 116M164 134L146 130"]],
  mond: [[AMBER, "M122 44A60 60 0 1 0 156 126A48 48 0 0 1 122 44Z"], [TEAL, "M148 56L153 70L167 75L153 80L148 94L143 80L129 75L143 70Z"]],
  gamepad: [[VIOLET, "M66 72H134Q158 72 164 104Q170 140 154 146Q140 148 126 124H74Q60 148 46 146Q30 140 36 104Q42 72 66 72Z"], [PINK, `M70 88V110M59 99H81${circle(122, 106, 3)}${circle(138, 92, 3)}`]],
  kopfhoerer: [[TEAL, "M46 116V104A54 54 0 0 1 154 104V116"], [PINK, "M46 112H62V152H54Q42 150 42 132Q42 114 46 112ZM154 112H138V152H146Q158 150 158 132Q158 114 154 112Z"], [AMBER, "M88 112V138M100 100V150M112 112V138"]],
  geist: [[TEAL, "M52 154V98A48 48 0 0 1 148 98V154L132 142L116 154L100 142L84 154L68 142Z"], [PINK, "M82 94V106M118 94V106M92 122Q100 130 108 122"]],
  ramen: [[PINK, "M38 100H162Q160 142 126 154H74Q40 142 38 100Z"], [AMBER, "M60 100Q66 84 78 88Q90 74 104 86Q122 76 132 100"], [TEAL, "M112 78L150 36M126 82L164 46"]],
  blitz: [[AMBER, "M114 36L60 110H94L84 164L140 88H106Z"], [TEAL, "M44 66L54 74M40 134L52 128M160 132L150 126M160 64L148 70"]],
  rakete: [[TEAL, `M100 34Q132 66 128 126H72Q68 66 100 34Z${circle(100, 84, 12)}`], [PINK, "M71 98L48 124V144L74 126M129 98L152 124V144L126 126"], [AMBER, "M86 140Q88 156 100 168Q112 156 114 140"]],
  pizza: [[AMBER, "M44 66Q100 38 156 66L100 166ZM54 84Q100 60 146 84"], [PINK, `${circle(84, 96, 8)}${circle(114, 98, 8)}${circle(100, 124, 7)}`]],
  kassette: [[VIOLET, "M44 60H156Q164 60 164 68V134Q164 142 156 142H44Q36 142 36 134V68Q36 60 44 60Z"], [TEAL, `${circle(74, 94, 12)}${circle(126, 94, 12)}M86 94H114`], [PINK, "M64 142L72 122H128L136 142"]],
  ufo: [[TEAL, "M70 88A30 34 0 0 1 130 88"], [PINK, "M34 102Q60 86 100 86Q140 86 166 102Q140 120 100 120Q60 120 34 102Z"], [AMBER, "M74 136L62 160M100 136V166M126 136L138 160"]],
  kaktus: [[TEAL, "M88 136V66A12 12 0 0 1 112 66V136M88 114H74Q60 114 60 100V84M112 104H126Q140 104 140 90V74"], [PINK, "M68 136H132L125 166H75Z"], [AMBER, "M100 42V32M88 45L81 37M112 45L119 37"]],
} as const satisfies Record<AvatarId, readonly (readonly [Color, string])[]>;

/**
 * Klare Linie mit farbigem Rand und nur einem schmalen Schein. Die weichere Röhre der
 * Karten wirkt in dieser Größe verschwommen.
 */
const line = (path: string, color: string, width: number, opacity = 1) =>
  `<path d="${path}" fill="none" stroke="${color}" stroke-width="${width}" stroke-opacity="${opacity}"/>`;

/** Kleine Zeichen im selben Stil für Knöpfe. */
const TOOLS = {
  stift: [[TEAL, "M52 148L60 116L128 48Q134 42 140 48L152 60Q158 66 152 72L84 140ZM114 62L138 86"]],
  tonne: [[PINK, "M50 68H150M82 68V54Q82 48 88 48H112Q118 48 118 54V68M62 68L70 146Q71 154 79 154H121Q129 154 130 146L138 68M88 90V130M112 90V130"]],
} as const satisfies Record<string, readonly (readonly [Color, string])[]>;

const neon = (sign: readonly (readonly [Color, string])[]): string =>
  `<svg viewBox="24 24 152 152" aria-hidden="true"><g stroke-linecap="round" stroke-linejoin="round">` +
  sign.map(([[glow, core], path]) => line(path, glow, 18, 0.2) + line(path, glow, 11) + line(path, core, 5)).join("") +
  "</g></svg>";

export const avatarSvg = (id: AvatarId): string => neon(SIGNS[id]);
export const neonSvg = (name: keyof typeof TOOLS): string => neon(TOOLS[name]);
