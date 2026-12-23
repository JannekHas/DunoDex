import { avatarSvg } from "../avatars";
import { type View, deleteAccount, disconnectDrive, logout, waitingScans } from "../data";
import { ask, button, el, link, svg, toast } from "../dom";
import { install, installWay } from "../install";
import { photosToUpload, syncPhotos } from "../photos";
import { t } from "../texts";
import { head } from "./album";
import { messageFor } from "./scan";

declare const __OPERATOR__: string[];

const title = (text: string) => el("header", "top", el("h1", "", text));

async function confirmed(question: string, yes: string, action: () => Promise<void>, done = ""): Promise<void> {
  if (!(await ask(question, yes, t.cancel))) return;
  try {
    await action();
    if (done) toast(done);
  } catch (error) {
    toast(messageFor(error));
  }
}

function driveSection(data: View): HTMLElement {
  if (!data.drive) {
    return el(
      "div",
      "glass drive",
      el("h2", "", t.driveTitle),
      el("p", "", t.driveOff),
      link("./api/drive/connect", "button primary wide", t.driveConnect),
    );
  }
  const status = el("p", "", t.driveOn);
  const update = () =>
    photosToUpload().then((photos) => {
      status.textContent = photos.length ? t.driveWaiting(photos.length) : t.driveOn;
    }, () => {});
  void update().then(syncPhotos).then(update);
  const disconnect = button(t.driveDisconnect, "quiet", () => void confirmed(t.driveDisconnectAsk, t.driveDisconnect, disconnectDrive));
  return el("div", "glass drive", el("h2", "", t.driveTitle), status, disconnect);
}

function installSection(): HTMLElement | null {
  const way = installWay();
  if (!way) return null;
  const action = way === "button" ? button(t.install, "secondary wide", () => void install()) : null;
  return el("div", "glass drive", el("h2", "", t.installTitle), el("p", "", action ? t.installHint : t.installApple), action);
}

export function settingsScreen(root: HTMLElement, data: View): void {
  root.append(
    head(t.profile, "#/home", ""),
    el(
      "section",
      "prose",
      el("div", "glass me", el("div", "avatar", svg(avatarSvg(data.avatar!))), el("strong", "", data.userName)),
      link("#/profil", "button secondary wide", t.editProfile),
      driveSection(data),
      installSection(),
      link("#/feedback", "button secondary wide", t.feedbackGive),
      link("#/datenschutz", "button secondary wide", t.privacyPage),
      button(t.logout, "secondary wide", () => {
        const question = waitingScans() ? `${t.logoutAsk}\n\n${t.logoutWaiting}` : t.logoutAsk;
        void confirmed(question, t.logout, logout);
      }),
      button(t.deleteAccount, "quiet", () => {
        const action = async () => deleteAccount(data.drive && (await ask(t.deleteDriveAsk, t.deleteDriveYes, t.deleteDriveNo)));
        void confirmed(t.deleteAccountAsk, t.deleteAccountYes, action, t.accountDeleted);
      }),
      el("p", "tip", t.disclaimer),
    ),
  );
}

/** Beschreibt nur, was die App heute wirklich tut. */
export function privacyScreen(root: HTMLElement): void {
  const section = (heading: string, ...paragraphs: string[]) => [
    el("h2", "", heading),
    ...paragraphs.map((text) => el("p", "", text)),
  ];
  root.append(
    title(t.privacyPage),
    el(
      "section",
      "prose",
      el("p", "tip", "Stand: 23. Dezember 2026"),
      ...section(
        "Wer verantwortlich ist",
        "DunoDex ist ein privates Fanprojekt. Verantwortlich ist:",
      ),
      el("address", "", ...__OPERATOR__.flatMap((line) => [line, el("br")])),
      ...section(
        "Was auf dem Server liegt",
        "DunoDex läuft auf einem gemieteten Server bei MC-Host24. Gespeichert werden dein Benutzername, dein Avatar, deine Google-Kennung, deine Dosen mit Sorte, Größe, Koffein, Zeitpunkt und der Angabe, ob du sie getrunken hast, außerdem deine Packs und Karten und mit wem du befreundet bist, dein erster und dein letzter Tag bei DunoDex. Ohne diese Daten funktioniert das Sammelalbum nicht.",
        "Deine Koffein-Einträge siehst nur du. Freunde, die du angenommen hast oder die deinen Einladungslink benutzt haben, sehen deinen Namen, deinen Avatar, wie viele Karten du von welcher Sorte und Rarität hast und deine beste Nummer. Unter „Neues“ sehen sie außerdem, welche Karten du an welchem Tag gezogen hast, und auf deiner Seite die Karten deiner Vitrine. Fotos, Koffein und Uhrzeiten sehen sie nicht. Du kannst eine Freundschaft jederzeit beenden.",
        "Wer deinen genauen Benutzernamen kennt, kann dir eine Anfrage schicken. Ziehst du als Erster eine Karte einer Sorte und Rarität, sehen andere Nutzer dort deinen Namen als First Owner.",
        "Beim Aufruf der Seite verarbeitet der Server deine IP-Adresse, um dir zu antworten. Ein Zugriffsprotokoll führt DunoDex nicht. Die Datenbank wird täglich gesichert, jede Sicherung wird nach 14 Tagen gelöscht.",
        "Damit nach einem Ausfall des Servers nichts verloren ist, liegen dieselben Sicherungen verschlüsselt in einem privaten Speicher bei GitHub, auch in den USA. Lesen kann sie dort niemand, auch GitHub nicht. Nach 14 Tagen werden sie auch dort entfernt, technisch kann GitHub gelöschte Dateien noch eine Weile aufbewahren.",
        "Wählst du zu einem unbekannten Barcode eine Sorte aus, merkt sich der Server deine Wahl, damit die Dose auch bei anderen erkannt wird. Andere sehen nicht, von wem die Zuordnung stammt.",
      ),
      ...section(
        "Feedback",
        "Schickst du über „Feedback geben“ eine Nachricht, speichert der Server sie mit deinem Benutzernamen, dem Zeitpunkt und der Kennung deines Browsers, aus der sich Gerät und System ablesen lassen. So lassen sich Fehler nachstellen. Lesen kann sie nur der Betreiber. Mit deinem Konto werden auch deine Nachrichten gelöscht.",
      ),
      ...section(
        "Zahlen zur Nutzung",
        "Damit der Betreiber sieht, ob und wie DunoDex genutzt wird, zählt der Server für jeden Tag, wie viele Nutzer da waren, dazugekommen sind oder ihr Konto gelöscht haben und wie viele Dosen gescannt und Packs geöffnet wurden. Diese Zahlen enthalten keine Namen und bleiben erhalten.",
        "Der Betreiber wertet auch die übrigen Daten zusammengefasst aus, zum Beispiel die beliebtesten Sorten. Am ersten Tag lässt sich später erkennen, wer schon in der Testphase dabei war. Eine Liste der Tage, an denen du da warst, gibt es nicht. Die Auswertung bleibt auf dem eigenen Server.",
      ),
      ...section(
        "Anmeldung mit Google",
        "Du meldest dich über Google an. Dabei leitet dich DunoDex zu Google weiter, und Google erfährt, dass du DunoDex benutzt. Dafür gilt die Datenschutzerklärung von Google, die Daten können auch in den USA verarbeitet werden.",
        "DunoDex bekommt nur eine Kennung, an der es dich wiedererkennt. Deinen Namen, deine E-Mail-Adresse und dein Passwort bekommt es nicht.",
        "Damit du angemeldet bleibst, legt DunoDex ein Cookie auf deinem Gerät ab. Es ist für die Anmeldung nötig und dient keinem anderen Zweck. Nach 180 Tagen ohne Besuch gilt es nicht mehr.",
      ),
      link("https://policies.google.com/privacy?hl=de", "quiet", "Datenschutzerklärung von Google"),
      ...section(
        "Was auf deinem Gerät bleibt",
        "Deine Fotos werden auf deinem Gerät gespeichert und nie an den DunoDex-Server geschickt. Das Kamerabild wird ausschließlich im Browser ausgewertet. Löschst du die Browserdaten, sind die Fotos auf diesem Gerät weg.",
        "Damit DunoDex auch ohne Netz startet, speichert dein Browser auch die Dateien der App.",
        "Außerdem merkt sich die App den letzten Stand deines Albums und Scans, die noch nicht übertragen wurden, damit sie bei schlechter Verbindung weiterläuft.",
      ),
      ...section(
        "Fotos in Google Drive",
        "Das ist freiwillig. Verbindest du Google Drive, lädt dein Browser deine Fotos direkt in den Ordner „DunoDex“ in deinem Drive und holt sie auf deinen anderen Geräten von dort. Google speichert sie dann in deinem Konto.",
        "DunoDex darf nur Dateien sehen und ändern, die es selbst angelegt hat. Der Server bewahrt dafür einen verschlüsselten Zugangsschlüssel auf. Er wird gelöscht und bei Google ungültig gemacht, wenn du die Verbindung trennst oder dein Konto löschst.",
      ),
      ...section(
        "Was es nicht gibt",
        "DunoDex nutzt keine Werbung, keine Analyse-Dienste anderer Anbieter, keine Cookies zur Verfolgung und lädt keine fremden Skripte.",
      ),
      ...section(
        "Rechtsgrundlage und Dauer",
        "Die Daten werden verarbeitet, um dir die App bereitzustellen (Art. 6 Abs. 1 lit. b DSGVO). Feedback und die Zahlen zur Nutzung beruhen auf dem berechtigten Interesse, Fehler zu finden und die App zu verbessern (Art. 6 Abs. 1 lit. f DSGVO). Die Daten bleiben gespeichert, bis du dein Konto im Profil löschst. Aus den Sicherungen werden sie nach 14 Tagen entfernt. Vergebene Kartennummern und Barcode-Zuordnungen bleiben ohne deinen Namen bestehen.",
      ),
      ...section(
        "Deine Rechte",
        "Du kannst Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung und eine Kopie deiner Daten verlangen oder der Verarbeitung widersprechen. Schreib dafür an die Adresse oben.",
        "Beschweren kannst du dich beim Landesbeauftragten für den Datenschutz und die Informationsfreiheit Baden-Württemberg.",
      ),
      link("#/settings", "quiet", t.back),
    ),
  );
}
