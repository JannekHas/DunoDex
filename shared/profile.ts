/** Regeln fürs Profil. Die Avatar-Kennungen stehen beim Konto in der Datenbank, deshalb nie umbenennen. */
export const AVATAR_IDS = [
  "katze", "mond", "gamepad", "kopfhoerer", "geist", "ramen",
  "blitz", "rakete", "pizza", "kassette", "ufo", "kaktus",
] as const;
export type AvatarId = (typeof AVATAR_IDS)[number];

export const NAME_RULE = "3 bis 20 Zeichen: Buchstaben, Ziffern, _ und -";
export const cleanName = (name: string): string => name.normalize("NFC").trim();
export const isValidName = (name: string): boolean => /^[\p{Script=Latin}\d_-]{3,20}$/u.test(name);
