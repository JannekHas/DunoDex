/** Freunde: Liste, Anfragen, Einladungslink und das Album eines Freundes. */
import { addDays, dayKey } from "../../shared/rules";
import type { FeedItem, FriendAlbum, Invite, Person } from "../../shared/types";
import { avatarSvg } from "../avatars";
import {
  ServerError, type View, acceptFriend, acceptInvite, askFriend, friendAlbum, knownAlbum, knownFeed, loadFeed, readInvite, removeFriend,
} from "../data";
import { formatDate } from "../card";
import { ask, button, el, link, svg, toast } from "../dom";
import { headButton, mainHead } from "../head";
import { go } from "../router";
import { t } from "../texts";
import { cardElement } from "../tilt";
import { type AlbumEntry, albumEntries, compareAlbums, ownedOf, ranking } from "../varieties";
import { albumTiles, head, rarityCounts, rarityList } from "./album";
import { messageFor } from "./scan";
import { showcaseRow } from "./showcase";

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
      go("friends");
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

type Tab = keyof typeof t.friendTabs;

function tabs(current: Tab): HTMLElement {
  return el(
    "div",
    "switch",
    ...(Object.keys(t.friendTabs) as Tab[]).map((key) => {
      const node = button(t.friendTabs[key], "", () => go(key === "list" ? "friends" : `friends/${key}`));
      node.ariaPressed = String(key === current);
      return node;
    }),
  );
}

/** Freunde mit drei Reitern: Liste, Neues und Rangliste. */
export function friendsScreen(root: HTMLElement, data: View, tab: Tab): void {
  const { friends } = data.circle;
  const add = headButton("#/friends/neu", t.inviteTitle, PLUS);
  const list = { list: friendList, feed: feedList, board: boardList }[tab](data);
  list.prepend(tabs(tab));
  root.append(mainHead(t.tabs.friends, friends.length ? t.friendCount(friends.length) : "", "", add), list);
}

/** Wer hat was gezogen? Eigene Karten zeigen das eigene Foto, die der anderen die gezeichnete Dose. */
function feedList(data: View): HTMLElement {
  const items = el("div", "feed");
  const known = knownFeed();
  if (known) show(known);
  else items.append(el("p", "empty", t.loading));
  loadFeed().then(
    (next) => {
      if (JSON.stringify(next) !== JSON.stringify(known)) show(next);
    },
    (error: unknown) => {
      if (!known) items.replaceChildren(el("p", "empty", messageFor(error)));
    },
  );
  return el("section", "friends", items);

  function show(feed: FeedItem[]): void {
    if (!feed.length) return items.replaceChildren(el("p", "glass empty", t.feedEmpty));
    items.replaceChildren(
      ...feed.map(({ person, card }) => {
        const own = person.id === data.userId;
        const name = data.varieties.find((v) => v.id === card.varietyId)?.name ?? card.varietyId;
        const kept = own && data.cards.some((other) => other.id === card.id);
        return link(
          own ? (kept ? `#/card/${card.id}` : "#/album") : `#/friends/${person.id}`,
          "glass person feed-item",
          face(person),
          el("div", "", el("p", "", t.drew(own ? null : person.name, name, t.rarity[card.rarity])), el("span", "", dayLabel(card.date))),
          cardElement(card),
        );
      }),
    );
  }

  function dayLabel(date: number): string {
    const day = dayKey(date);
    return day === data.today ? t.today : day === addDays(data.today, -1) ? t.yesterday : formatDate(date);
  }
}

/** Es zählen nur entdeckte Sorten, nie Dosen, Karten oder Koffein. */
function boardList(data: View): HTMLElement {
  const me = { id: data.userId, name: data.userName, avatar: data.avatar!, varieties: Object.keys(data.discovered).length };
  const rows = ranking([me, ...data.circle.friends]).map((person) => {
    const own = person.id === me.id;
    return link(
      own ? "#/album" : `#/friends/${person.id}`,
      own ? "glass person own" : "glass person",
      el("strong", "rank", String(person.rank)),
      face(person),
      el("div", "", el("strong", "", own ? t.you : person.name)),
      el("span", "", t.varietyCount(person.varieties)),
    );
  });
  return el("section", "friends", ...rows, el("p", "tip", t.boardInfo));
}

function friendList(data: View): HTMLElement {
  const { friends, incoming, outgoing } = data.circle;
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
  if (!list.children.length) {
    list.append(el("div", "glass empty", el("p", "", t.noFriendsYet), link("#/friends/neu", "button primary", t.inviteTitle)));
  }
  return list;
}

const PLUS =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';

/** Hinter dem Plus: Link verschicken oder nach dem Namen suchen. */
export function addFriendScreen(root: HTMLElement, data: View): void {
  const { invite } = data.circle;
  root.append(
    head(t.inviteTitle, "#/friends", ""),
    el(
      "section",
      "friends",
      el(
        "div",
        "glass invite",
        el("h2", "", t.inviteByLink),
        el("p", "", t.inviteInfo),
        invite && button(t.inviteShare, "primary wide", () => void shareInvite(invite)),
      ),
      el("div", "glass invite", el("h2", "", t.inviteByName), el("p", "", t.inviteNameInfo), searchForm()),
    ),
  );
}

/** Übersicht eines Freundes, dahinter sein Album (part "album") und eine Sorte daraus. Einzelne Karten gibt es hier nicht. */
export function friendScreen(root: HTMLElement, data: View, id: string, part: string): void {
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
    const variety = data.varieties.find((v) => v.id === part);
    if (variety) {
      return content.replaceChildren(...rarityList(data, variety, album.owned, `#/friends/${id}/album`));
    }
    const entries = albumEntries(data.varieties, album.owned);
    const found = entries.filter((entry) => entry.rarities.length).length;
    if (part === "album") {
      const top = head(t.albumOf(album.name), `#/friends/${id}`, t.albumProgress(found, entries.length));
      return content.replaceChildren(top, albumTiles(entries, `#/friends/${id}`));
    }
    if (part === "compare") return content.replaceChildren(...comparison(data, album, entries));
    const cards = album.owned.reduce((sum, item) => sum + item.count, 0);
    const firsts = data.firstOwners.filter((owner) => owner.name === album.name).length;
    const fact = (value: string, label: string) => el("p", "", el("strong", "", value), ` ${label}`);
    const remove = button(t.friendRemove, "quiet", async () => {
      if (!(await ask(t.friendRemoveAsk(album.name), t.friendRemove, t.cancel))) return;
      void run(async () => (await removeFriend(id), t.friendRemoved(album.name)));
    });
    content.replaceChildren(
      head(album.name, "#/friends", ""),
      el(
        "div",
        "friend",
        el(
          "section",
          "glass friend-card",
          svg(avatarSvg(album.avatar)),
          el(
            "div",
            "",
            fact(String(found), t.ofVarieties(entries.length)),
            fact(String(cards), t.cardsWord(cards)),
            firsts > 0 && fact(`${firsts}\u00d7`, "First Owner"),
          ),
          el(
            "div",
            "row",
            link(`#/friends/${id}/compare`, "button secondary", t.compare),
            link(`#/friends/${id}/album`, "button primary", t.openAlbum),
          ),
        ),
        album.showcase.length > 0 && el("section", "glass showcase", el("h2", "", t.showcase), showcaseRow(album.showcase, false)),
        rarityCounts(t.cardsByRarity, album.owned),
        remove,
      ),
    );
  }
}

type Part = keyof typeof t.compareTabs;
let comparing: Part = "missing";

/** Was fehlt mir, was haben beide, was habe nur ich? */
function comparison(data: View, album: FriendAlbum, entries: AlbumEntry[]): HTMLElement[] {
  const parts = compareAlbums(albumEntries(data.varieties, ownedOf(data)), entries);
  const result = el("div");
  const choices = (Object.keys(t.compareTabs) as Part[]).map((key) => {
    const node = button(`${t.compareTabs[key]} ${parts[key].length}`, "", () => {
      comparing = key;
      draw();
    });
    node.dataset.part = key;
    return node;
  });
  draw();
  return [
    head(t.compareWith(album.name), `#/friends/${album.id}`, ""),
    el("div", "album-tools", el("div", "switch", ...choices)),
    result,
  ];

  function draw(): void {
    for (const node of choices) node.ariaPressed = String(node.dataset.part === comparing);
    const base = comparing === "mine" ? "#/album" : `#/friends/${album.id}`;
    result.replaceChildren(
      parts[comparing].length ? albumTiles(parts[comparing], base) : el("p", "empty", t.compareEmpty[comparing]),
    );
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
