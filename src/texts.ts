import { NAME_RULE } from "../shared/profile";

/** Alle sichtbaren Texte an einer Stelle, damit später Englisch dazukommen kann. */
export const t = {
  appName: "DunoDex",
  tabs: { home: "Home", album: "Album", scan: "Scan", stats: "Statistik", settings: "Profil" },
  rarity: {
    gewoehnlich: "Gewöhnlich",
    ungewoehnlich: "Ungewöhnlich",
    selten: "Selten",
    episch: "Episch",
    legendaer: "Legendär",
  },
  tradeUp: "Trade-Up",
  back: "Zurück",
  cancel: "Abbrechen",
  retry: "Erneut versuchen",
  offline: "Keine Verbindung. Du siehst den letzten Stand.",
  needServer: "Für den ersten Start braucht DunoDex eine Verbindung zum Server.",
  packsDenied: (n: number) =>
    `${n === 1 ? "Ein Scan brachte" : `${n} Scans brachten`} kein Pack, weil das Tageslimit schon erreicht war. Das Koffein ist gezählt.`,

  // Home
  hello: (name: string) => `Hallo ${name}`,
  lastCard: "Letzte Karte",
  number: "Nummer",
  drawnOn: "Gezogen",
  today: "Heute",
  caffeineHint:
    "Heute sind es mindestens 400 mg. So viel am Tag gilt laut EFSA für gesunde Erwachsene als unbedenklich. Der Wert gilt nicht für Kinder, Schwangere oder Menschen mit Vorerkrankungen und ersetzt keine medizinische Beratung.",
  packsLeft: (n: number) =>
    n === 0 ? "Heute sind keine Packs mehr frei" : `Noch ${n} ${n === 1 ? "Pack" : "Packs"} heute`,
  waiting: "1 Pack wartet",
  packOf: (n: number, all: number) => `Pack ${n} von ${all}`,
  openPack: "Öffnen",
  openPackOf: (name: string) => `Pack öffnen: ${name}`,
  packOffline: "wartet auf Verbindung",
  noCards: "Noch keine Karte. Scanne deine erste Dose und öffne ein Pack.",

  // Scan
  cameraStarting: "Kamera startet …",
  scanHint: "Halte den Barcode ins Bild",
  scanTip: "Klappt nicht? Etwas weiter weg halten und Spiegelungen vermeiden.",
  isRight: (name: string, ml: number) => `Monster ${name}, ${ml} ml, richtig?`,
  notDrunk: "Nicht getrunken (leer oder gefunden)",
  rescan: "Neu scannen",
  otherVariety: "Andere Sorte",
  yes: "Ja, passt",
  unknownTitle: "Diesen Barcode kennt DunoDex noch nicht",
  unknownInfo: "Such die Sorte aus. Danach erkennt DunoDex die Dose bei allen.",
  photoHint: "Dose in die Form einpassen",
  shutter: "Foto aufnehmen",
  retake: "Nochmal",
  accept: "Passt",
  previewAlt: "Ausgeschnittene Dose",
  savedNoPack: "Koffein gespeichert. Heute sind keine Packs mehr frei.",
  savedCustom: "Koffein gespeichert. Ein Pack gibt es, sobald die Sorte in der Liste steht.",
  photoLater: "Dein Pack wartet auf der Startseite. Das Foto kannst du auch später machen.",

  // Formular
  variety: "Sorte",
  pleaseChoose: "Bitte wählen",
  missing: "Sorte fehlt in der Liste",
  name: "Name der Dose",
  size: "Füllmenge in ml",
  caffeine: "Koffein in mg",
  day: "Tag",
  save: "Speichern",

  // Pack
  cutHint: "Wisch oben entlang, um das Pack aufzuschneiden",
  cutButton: "Aufschneiden",
  wrongVariety: "Falsche Sorte?",
  changeTitle: "Welche Sorte ist es?",
  packNeedsServer: "Zum Öffnen brauchst du eine Verbindung. Das Pack bleibt auf der Startseite.",
  packGone: "Dieses Pack ist schon offen.",
  toAlbum: "Im Album ansehen",
  done: "Fertig",

  // Album
  avatars: {
    katze: "Katze", mond: "Mond", gamepad: "Gamepad", kopfhoerer: "Kopfhörer", geist: "Geist", ramen: "Ramen",
    blitz: "Blitz", rakete: "Rakete", pizza: "Pizza", kassette: "Kassette", ufo: "Ufo", kaktus: "Kaktus",
  },
  albumProgress: (n: number, all: number) => `${n} von ${all} Sorten entdeckt`,
  discoveredOf: (n: number) => `${n} von 5 Raritäten`,
  notFound: "Noch nicht entdeckt",
  missingVariety: "Fehlt noch",
  count: (n: number) => (n === 1 ? "1 Karte" : `${n} Karten`),
  allFused: "Alle verschmolzen",
  lowest: (label: string) => `Beste Nummer ${label}`,
  firstOwner: (name: string) => `First Owner: ${name || "gelöschtes Konto"}`,
  noCardsHere: "Von dieser Rarität hast du gerade keine Karte.",
  replacePhoto: "Foto ersetzen",
  photoSaved: "Foto ersetzt",

  // Verschmelzen
  fuse: "5 Karten verschmelzen",
  fusePick: (n: number) => `Wähle 5 Karten (${n} von 5)`,
  fusePhoto: "Welches Foto soll auf die neue Karte?",
  fuseNext: "Weiter",
  fuseWarn: (rarity: string) =>
    `Die 5 Karten werden verbraucht und lassen sich nicht zurückholen. Du bekommst dafür eine Karte „${rarity}“ mit der Markierung Trade-Up, ohne Nummer.`,
  fuseWarnFirst: "Achtung: Darunter ist deine #1! Diese Karte mit First-Owner-Sticker ist danach weg.",
  fuseYes: "Verschmelzen",

  // Statistik
  periods: { tag: "Tag", woche: "Woche", monat: "Monat", jahr: "Jahr" },
  cans: (n: number) => (n === 1 ? "Dose" : "Dosen"),
  caffeineTitle: "Koffein",
  perDayTitle: "Koffein pro Tag",
  perMonthTitle: "Koffein pro Monat",
  yourCards: "Deine Karten",
  entries: "Einträge",
  perDay: (mg: number) => `Im Schnitt ${mg} mg am Tag`,
  favorite: (name: string) => `Lieblingssorte: ${name}`,
  noEntries: "In diesem Zeitraum gibt es keine Einträge.",
  backfill: "Dose nachtragen",
  backfillInfo: "Nachgetragene Dosen zählen nur fürs Koffein und bringen kein Pack.",
  delete: "Löschen",
  deleteAsk: "Eintrag löschen? Das Koffein verschwindet, deine Karte bleibt.",
  notDrunkShort: "nicht getrunken",
  entryWaiting: "Dieser Eintrag ist noch nicht beim Server. Versuch es mit Verbindung nochmal.",

  // Profil und Einstellungen
  privacyPage: "Datenschutz",
  disclaimer:
    "Inoffizielles Fanprojekt ohne Verbindung zu Monster Energy. Sortennamen dienen nur als Produktbezeichnung.",
  editProfile: "Profil ändern",
  logout: "Abmelden",
  logoutAsk: "Abmelden? Deine Karten bleiben auf dem Server, Fotos auf diesem Gerät bleiben liegen.",
  logoutWaiting: "Es warten noch Scans auf eine Verbindung. Sie werden verschickt, sobald du dich hier wieder anmeldest.",
  deleteAccount: "Konto löschen",
  deleteAccountAsk:
    "Konto wirklich löschen? Dein Album, deine Koffein-Einträge und die Fotos auf diesem Gerät verschwinden für immer. Das lässt sich nicht rückgängig machen.\n\nVergebene Kartennummern bleiben ohne deinen Namen bestehen.",
  deleteAccountYes: "Endgültig löschen",
  accountDeleted: "Dein Konto ist gelöscht.",

  deleteDriveAsk: "Sollen auch deine Fotos in Google Drive weg? Der Ordner „DunoDex“ kommt dann in den Papierkorb von Drive.",
  deleteDriveYes: "Fotos auch löschen",
  deleteDriveNo: "Fotos behalten",

  // Google Drive
  driveTitle: "Fotos in Google Drive",
  driveOff: "Deine Fotos liegen nur auf diesem Gerät. Mit Google Drive sind sie gesichert und erscheinen auch auf deinen anderen Geräten.",
  driveConnect: "Mit Drive verbinden",
  driveOn: "Verbunden. Deine Fotos liegen im Ordner „DunoDex“ in deinem Google Drive.",
  driveWaiting: (n: number) => `Verbunden. ${n === 1 ? "1 Foto wird" : `${n} Fotos werden`} noch hochgeladen.`,
  driveDisconnect: "Verbindung trennen",
  driveDisconnectAsk: "Drive trennen? Deine Fotos bleiben im Drive und auf diesem Gerät, neue kommen nicht mehr dazu.",
  driveConnected: "Google Drive ist verbunden",
  driveFailed: "Drive wurde nicht verbunden. Wähle dasselbe Google-Konto und setz bei der Abfrage das Häkchen für Drive.",
  driveHint: "Deine Fotos liegen bisher nur auf diesem Gerät. Sichere sie in deinem Google Drive, dann siehst du sie auch am PC.",
  notNow: "Nicht jetzt",

  // Installieren
  installTitle: "Als App",
  install: "App installieren",
  installHint: "Leg DunoDex auf deinen Startbildschirm. Dann öffnet es sich wie eine App.",
  installApple: "Tippe in Safari auf „Teilen“ und dann auf „Zum Home-Bildschirm“. Dann öffnet sich DunoDex wie eine App.",

  // Anmeldung und Profil
  loginIntro: "Scanne deine Dosen, öffne Packs und fülle dein Album.",
  loginGoogle: "Mit Google anmelden",
  loginData: "DunoDex bekommt von Google nur eine Kennung, weder deinen Namen noch deine E-Mail-Adresse.",
  loginFailed: "Die Anmeldung hat nicht geklappt. Versuch es bitte nochmal.",
  welcome: "Willkommen",
  profileInfo: "Wähle einen Namen und einen Avatar.",
  userName: "Benutzername",
  userNameInfo: `${NAME_RULE}. Andere sehen ihn, wenn du First Owner wirst.`,
  avatar: "Avatar",
  chooseAvatar: "Wähle noch einen Avatar aus.",
  startCollecting: "Los geht's",

  errors: {
    denied:
      "Die Kamera ist gesperrt. Erlaube sie in den Browser-Einstellungen für diese Seite und versuch es erneut.",
    missing: "Auf diesem Gerät wurde keine Kamera gefunden.",
    busy: "Die Kamera wird gerade von einer anderen App benutzt. Schließ sie und versuch es erneut.",
    insecure: "Die Kamera geht nur über eine sichere Adresse (https).",
    unknown: "Die Kamera konnte nicht gestartet werden.",
    scanner: "Der Barcode-Leser konnte nicht geladen werden. Prüf deine Verbindung.",
    photo: "Das Foto hat nicht geklappt. Versuch es bitte nochmal.",
    save: "Das konnte nicht gespeichert werden. Vielleicht ist der Speicher voll.",
    offline: "Keine Verbindung zum Server. Versuch es gleich nochmal.",
  },
};
