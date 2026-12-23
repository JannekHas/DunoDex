/** Anmeldung und Profil: Benutzername und Avatar. */
import { AVATAR_IDS, type AvatarId } from "../../shared/profile";
import { avatarSvg } from "../avatars";
import { type View, saveProfile } from "../data";
import { button, el, link, svg, toast } from "../dom";
import { currentPath, go } from "../router";
import { t } from "../texts";
import { messageFor } from "./scan";

/** Das G-Zeichen in den Farben, die Google für Anmeldeknöpfe vorschreibt. */
const GOOGLE =
  '<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';

export function loginScreen(root: HTMLElement, failed: boolean): void {
  root.append(
    el(
      "section",
      "login",
      svg(avatarSvg("mond")),
      el("h1", "", t.appName),
      el("p", "", t.loginIntro),
      failed && el("p", "question", t.loginFailed),
      link("./api/login", "button google", svg(GOOGLE), t.loginGoogle),
      el("p", "tip", t.loginData),
      link("#/datenschutz", "quiet", t.privacyPage),
      el("p", "tip", t.disclaimer),
    ),
  );
}

export function profileScreen(root: HTMLElement, data: View): void {
  const isNew = !data.userName || !data.avatar;
  let avatar: AvatarId | null = data.avatar;

  const name = el("input");
  name.value = data.userName;
  name.maxLength = 20;
  name.autocomplete = "off";
  name.spellcheck = false;
  const choices = AVATAR_IDS.map((id) => {
    const choice = button("", "avatar", () => {
      avatar = id;
      for (const other of choices) other.ariaPressed = String(other === choice);
    });
    choice.append(svg(avatarSvg(id)));
    choice.ariaLabel = t.avatars[id];
    choice.ariaPressed = String(id === avatar);
    return choice;
  });

  const form = el(
    "form",
    "profile",
    el("label", "field", t.userName, name, el("small", "tip", t.userNameInfo)),
    el("p", "question", t.avatar),
    el("div", "avatars", ...choices),
  );
  const save = el("button", "primary wide", isNew ? t.startCollecting : t.save);
  form.append(save, isNew ? "" : link("#/settings", "quiet", t.cancel));
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!avatar) return toast(t.chooseAvatar);
    save.disabled = true;
    try {
      await saveProfile(name.value, avatar);
      // Neue bleiben auf ihrem Weg, zum Beispiel zu einer Einladung.
      if (!isNew) go("settings");
      else if (currentPath()[0] === "profil") go("home");
    } catch (error) {
      toast(messageFor(error));
      save.disabled = false;
    }
  });
  root.append(
    el("header", "top", el("div", "", el("h1", "", isNew ? t.welcome : t.editProfile), isNew && el("p", "", t.profileInfo))),
    form,
  );
}
