import { expect, test } from "vitest";
import { AVATAR_IDS } from "../shared/profile";
import { avatarSvg } from "../src/avatars";
import { t } from "../src/texts";

test("zwölf verschiedene Avatare, jeder mit Namen", () => {
  expect(AVATAR_IDS).toHaveLength(12);
  expect(new Set(AVATAR_IDS.map(avatarSvg)).size).toBe(12);
  expect(Object.keys(t.avatars).sort()).toEqual([...AVATAR_IDS].sort());
});
