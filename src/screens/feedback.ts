/** Feedback schreiben und, nur für den Betreiber, lesen. */
import { FEEDBACK_MAX, type Feedback } from "../../shared/types";
import { avatarSvg } from "../avatars";
import { formatDate } from "../card";
import { type View, finishFeedback, loadFeedback, sendFeedback } from "../data";
import { button, el, link, svg, toast } from "../dom";
import { go } from "../router";
import { t } from "../texts";
import { head } from "./album";
import { messageFor } from "./scan";

/** Kasten am Ende der Startseite. */
export function feedbackBox(data: View): HTMLElement {
  return el(
    "section",
    "glass feedback-box",
    el("h2", "", t.feedbackTitle),
    el("p", "", t.feedbackShort),
    link("#/feedback", "button secondary wide", t.feedbackGive),
    data.inbox !== null && link("#/feedback/inbox", "quiet", t.feedbackInbox(data.inbox)),
  );
}

export function feedbackScreen(root: HTMLElement): void {
  // Beim zweiten Versuch dieselbe Kennung, damit nichts doppelt ankommt.
  const id = crypto.randomUUID();
  const text = el("textarea");
  text.maxLength = FEEDBACK_MAX;
  text.rows = 7;
  text.required = true;
  text.placeholder = t.feedbackPlaceholder;
  const label = el("label", "field", el("span", "", t.feedbackLabel), text);
  const send = el("button", "primary wide", t.feedbackSend);
  const form = el("form", "prose", label, el("p", "tip", t.feedbackInfo), send);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!text.value.trim()) return text.focus();
    send.disabled = true;
    try {
      await sendFeedback(id, text.value);
      toast(t.feedbackThanks);
      go("home");
    } catch (error) {
      toast(messageFor(error));
      send.disabled = false;
    }
  });
  root.append(head(t.feedbackTitle, "#/home", ""), form);
}

export function inboxScreen(root: HTMLElement): void {
  const list = el("section", "friends", el("p", "empty", t.loading));
  root.append(head(t.feedbackInboxTitle, "#/home", ""), list);
  void show();

  async function show(): Promise<void> {
    try {
      const items = await loadFeedback();
      list.replaceChildren(...(items.length ? items.map(row) : [el("p", "glass empty", t.feedbackNone)]));
    } catch (error) {
      list.replaceChildren(el("p", "empty", messageFor(error)));
    }
  }

  function row(item: Feedback): HTMLElement {
    const done = button(t.feedbackDone, "secondary", async () => {
      done.disabled = true;
      try {
        await finishFeedback(item.id);
        await show();
      } catch (error) {
        toast(messageFor(error));
        done.disabled = false;
      }
    });
    return el(
      "article",
      item.done ? "glass message done" : "glass message",
      el(
        "div",
        "sender",
        el("div", "avatar", item.avatar && svg(avatarSvg(item.avatar))),
        el("div", "", el("strong", "", item.name || t.feedbackNoName), el("span", "", formatDate(item.at))),
      ),
      el("p", "", item.text),
      el("small", "", item.device),
      !item.done && done,
    );
  }
}
