/** Freunde: Liste, Anfragen, Einladungslink und das Album eines Freundes. */
import type { FriendAlbum, Invite, Person } from "../../shared/types";
import { avatarSvg } from "../avatars";
import {
  ServerError, type View, acceptFriend, acceptInvite, askFriend, friendAlbum, knownAlbum, readInvite, removeFriend,
} from "../data";
import { ask, button, el, link, svg, toast } from "../dom";
import { mainHead } from "../head";
import { go } from "../router";
import { t } from "../texts";
import { albumEntries } from "../varieties";
import { albumTiles, head, rarityList } from "./album";
import { messageFor } from "./scan";

const face = (person: Person) => el("span", "face", svg(avatarSvg(person.avatar)));

/** Führt etwas aus und zeigt danach einen Hinweis. Die Liste baut sich über den neuen Stand selbst neu auf. */
async function run(action: () => Promise<string>): Promise<void> {
  try {
    toast(await action());
  } catch (error) {
    toast(messageFor(error));
  }
}

/** Bleibt stehen, falls während des Tippens neue Daten kommen. */
let typed = "";

function searchForm(): HTMLElement {
  const name = el("input");
  name.value = typed;
  name.maxLength = 20;
  name.autocomplete = "off";
  name.spellcheck = false;
  name.addEventListener("input", () => (typed = name.value));
  const form = el(
    "form",
    "search",
    el("label", "field", t.friendName, name),
    el("button", "secondary", t.friendAsk),
  );
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const wanted = name.value.trim();
    if (!wanted) return name.focus();
    void run(async () => {
      typed = ""; // vorher leeren, denn der neue Stand baut das Feld neu auf
      const { accepted } = await askFriend(wanted).catch((error: unknown) => {
        typed = wanted;
        throw error;
      });
      if (name.isConnected) name.value = "";
      return accepted ? t.friendsNow(wanted) : t.friendAsked(wanted);
    });
  });
  return form;
}

async function shareInvite(code: string): Promise<void> {
  const url = `${location.origin}/#/einladung/${code}`;
  if (navigator.share) {
    // Bricht man das Teilen ab, ist nichts weiter zu tun.
    return navigator.share({ text: t.inviteText, url }).catch(() => {});
  }
  try {
    await navigator.clipboard.writeText(url);
    toast(t.inviteCopied);
  } catch {
    toast(url);
  }
}

export function friendsScreen(root: HTMLElement, data: View): void {
  const { friends, incoming, outgoing, invite } = data.circle;
  const list = el("section", "friends");
  for (const person of incoming) {
    list.append(
      el(
        "div",
        "glass request",
        el("div", "person", face(person), el("div", "", el("strong", "", person.name), el("span", "", t.friendWants))),
        el(
          "div",
          "row",
          button(t.decline, "secondary", () => void run(async () => (await removeFriend(person.id), t.declined))),
          button(t.acceptFriend, "primary", () => void run(async () => (await acceptFriend(person.id), t.friendsNow(person.name)))),
        ),
      ),
    );
  }
  for (const friend of friends) {
    list.append(
      link(
        `#/friends/${friend.id}`,
        "glass person",
        face(friend),
        el("div", "", el("strong", "", friend.name), el("span", "", t.varietiesFound(friend.varieties))),
      ),
    );
  }
  for (const person of outgoing) {
    list.append(
      el(
        "div",
        "glass person",
        face(person),
        el("div", "", el("strong", "", person.name), el("span", "", t.friendWaiting)),
        button(t.withdraw, "quiet", () => void run(async () => (await removeFriend(person.id), t.withdrawn))),
      ),
    );
  }
  list.append(
    el(
      "div",
      "glass invite",
      el("h2", "", t.inviteTitle),
      el("p", "", t.inviteInfo),
      invite && button(t.inviteShare, "primary wide", () => void shareInvite(invite)),
      searchForm(),
    ),
  );
  root.append(mainHead(data, t.tabs.friends, friends.length ? t.friendCount(friends.length) : t.noFriends), list);
}

/** Album eines Freundes: Ebene 1, mit varietyId Ebene 2. Einzelne Karten gibt es hier nicht. */
export function friendScreen(root: HTMLElement, data: View, id: string, varietyId: string): void {
  if (!data.circle.friends.some((friend) => friend.id === id)) return go("friends");
  const content = el("section", "friend-album");
  root.append(content);
  const known = knownAlbum(id);
  if (known) show(known);
  else content.append(el("p", "empty", t.loading));
  friendAlbum(id).then(
    (album) => {
      if (JSON.stringify(album) !== JSON.stringify(known)) show(album);
    },
    (error: unknown) => {
      if (!known) content.replaceChildren(head(t.tabs.friends, "#/friends", ""), el("p", "empty", messageFor(error)));
    },
  );

  function show(album: FriendAlbum): void {
    const variety = data.varieties.find((v) => v.id === varietyId);
    if (variety) {
      return content.replaceChildren(...rarityList(data, variety, album.owned, `#/friends/${id}`));
    }
    const entries = albumEntries(data.varieties, album.owned);
    const found = entries.filter((entry) => entry.rarities.length).length;
    const top = head(album.name, "#/friends", t.albumProgress(found, entries.length));
    top.append(face(album));
    const remove = button(t.friendRemove, "quiet", async () => {
      if (!(await ask(t.friendRemoveAsk(album.name), t.friendRemove, t.cancel))) return;
      void run(async () => (await removeFriend(id), t.friendRemoved(album.name)));
    });
    content.replaceChildren(top, albumTiles(entries, `#/friends/${id}`), remove);
  }
}

const PENDING = "einladung";
/** Die Einladung übersteht den Umweg über die Anmeldung und das Anlegen des Profils. */
export const rememberInvite = (code: string): void => localStorage.setItem(PENDING, code);
export const pendingInvite = (): string | null => localStorage.getItem(PENDING);

export function inviteScreen(root: HTMLElement, code: string): void {
  const content = el("section", "login", el("p", "", t.loading));
  root.append(content);
  readInvite(code).then(show, failed);

  function failed(error: unknown): void {
    // Ohne Verbindung oder Anmeldung bleibt die Einladung gemerkt.
    if (error instanceof ServerError) localStorage.removeItem(PENDING);
    content.replaceChildren(el("p", "", messageFor(error)), link("#/friends", "button secondary", t.toFriends));
  }

  function show(from: Invite): void {
    localStorage.removeItem(PENDING);
    const note = { self: t.inviteSelf, friend: t.inviteKnown(from.name), none: t.inviteFrom }[from.relation];
    const accept = button(t.acceptFriend, "primary", async () => {
      accept.disabled = true;
      try {
        await acceptInvite(code);
        toast(t.friendsNow(from.name));
        go(`friends/${from.id}`);
      } catch (error) {
        toast(messageFor(error));
        accept.disabled = false;
      }
    });
    content.replaceChildren(
      svg(avatarSvg(from.avatar)),
      el("h1", "", from.name),
      el("p", "", note),
      from.relation === "none"
        ? el("div", "row", link("#/home", "button secondary", t.notNow), accept)
        : link("#/friends", "button secondary", t.toFriends),
    );
    if (from.relation === "none") content.append(el("p", "tip", t.friendSees));
  }
}
