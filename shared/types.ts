import type { AvatarId } from "./profile.ts";
import type { Rarity } from "./rules.ts";

export interface Variety {
  id: string;
  name: string;
  color: string;
  /** Koffein in mg pro 100 ml. */
  mg100: number;
  /** Nicht mehr im deutschen Sortiment. Erscheint im Album erst, wenn man sie entdeckt hat. */
  old?: true;
  barcodes: { code: string; ml: number }[];
}
export interface Entry {
  id: string;
  varietyId: string | null;
  customName: string | null;
  ml: number;
  mg: number;
  drunk: boolean;
  at: number;
  day: string;
  /** Für diese Dose gab es ein Pack. Ist es offen, steht die Sorte fest. */
  pack: boolean;
}
export interface EntryEdit {
  varietyId: string | null;
  custom: { name: string; mg: number } | null;
  ml: number;
  drunk: boolean;
}
export interface Pack {
  id: string;
  varietyId: string;
  scannedAt: number;
}
export interface Card {
  id: string;
  varietyId: string;
  rarity: Rarity;
  /** Trade-Up-Karten haben keine Nummer. */
  number: number | null;
  date: number;
}
export interface State {
  userId: string;
  /** Leer, solange nach der ersten Anmeldung noch kein Profil angelegt ist. */
  userName: string;
  avatar: AvatarId | null;
  /** Fotos dürfen in Google Drive abgelegt werden. */
  drive: boolean;
  varieties: Variety[];
  entries: Entry[];
  /** Noch nicht geöffnete Packs. */
  packs: Pack[];
  /** Heute schon vergebene Packs, offen oder nicht. */
  packsToday: number;
  today: string;
  cards: Card[];
  /** Je Sorte alle jemals entdeckten Raritäten, auch wenn die Karten verschmolzen wurden. */
  discovered: Record<string, Rarity[]>;
  firstOwners: { varietyId: string; rarity: Rarity; name: string }[];
  /** Kennungen der eigenen Lieblingskarten. */
  showcase: string[];
  circle: Circle;
  /** Offene Rückmeldungen, nur für den Betreiber. Sonst null. */
  inbox: number | null;
}
export interface Person {
  id: string;
  name: string;
  avatar: AvatarId;
}
export interface Circle {
  /** Code im eigenen Einladungslink. */
  invite: string;
  friends: (Person & { /** Entdeckte Sorten. */ varieties: number })[];
  /** Anfragen an mich und von mir, noch ohne Antwort. */
  incoming: Person[];
  outgoing: Person[];
}
export interface Invite extends Person {
  relation: "self" | "friend" | "none";
}
/** Was jemand von einer Rarität einer Sorte hat. Mehr sehen Freunde nicht. */
export interface Owned {
  varietyId: string;
  rarity: Rarity;
  /** 0, wenn alle Karten verschmolzen wurden. */
  count: number;
  /** Null, wenn es nur Trade-Up-Karten gibt. */
  best: number | null;
}
export interface FriendAlbum extends Person {
  owned: Owned[];
  /** Karten anderer kommen immer ohne Kennung und nur mit dem Tag, nie mit der Uhrzeit. */
  showcase: Card[];
}
export interface FeedItem {
  person: Person;
  card: Card;
}
export const FEEDBACK_MAX = 2000;
export interface Feedback {
  id: string;
  name: string;
  avatar: AvatarId | null;
  text: string;
  /** Browser und Gerät, damit sich Fehler nachstellen lassen. */
  device: string;
  at: number;
  done: boolean;
}
export interface ScanInput {
  id: string;
  barcode: string | null;
  varietyId: string | null;
  /** Nur wenn die Sorte in der Liste fehlt. */
  custom: { name: string; mg: number } | null;
  ml: number;
  drunk: boolean;
  scannedAt: number;
  /** Nachtrag für einen früheren Tag: nur Koffein, kein Pack. */
  backfill: boolean;
}
export interface FuseInput {
  id: string;
  cardIds: string[];
}
