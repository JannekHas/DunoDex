import type { IncomingMessage, ServerResponse } from "node:http";
import type { EntryEdit, FuseInput, ScanInput } from "../shared/types.ts";
import type { Friends } from "./friends.ts";
import { type Game, GameError } from "./game.ts";
import type { Operator } from "./operator.ts";

const MAX_BODY = 16 * 1024;

export function createApi(
  game: Game,
  friends: Friends,
  operator: Operator,
  currentUser: (req: IncomingMessage) => string | null,
) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
      res.end(JSON.stringify(body));
    };
    try {
      const user = currentUser(req);
      if (!user) throw new GameError(401, "Bitte melde dich an.");
      const now = Date.now();
      operator.visit(user, now);
      const [, resource, id, action] = new URL(req.url ?? "/", "http://x").pathname.split("/");
      const route = `${req.method} ${resource}${id ? "/:id" : ""}${action ? `/${action}` : ""}`;
      switch (route) {
        case "GET state":
          return send(200, { ...game.state(user, now), circle: friends.circle(user), inbox: operator.inbox(user) });
        case "POST scans":
          return send(200, game.recordScan(user, await readJson<ScanInput>(req), now));
        case "POST packs/:id/open":
          await readJson(req);
          return send(200, game.openPack(user, id!));
        case "POST packs/:id/variety": {
          const { varietyId } = await readJson<{ varietyId: string }>(req);
          game.changeVariety(user, id!, varietyId);
          return send(200, {});
        }
        case "POST fuse":
          return send(200, game.fuse(user, await readJson<FuseInput>(req), now));
        case "POST profile":
          game.setProfile(user, await readJson<{ name: string; avatar: string }>(req));
          return send(200, {});
        case "POST showcase":
          game.setShowcase(user, (await readJson<{ cardIds: string[] }>(req)).cardIds);
          return send(200, {});
        case "GET feed":
          return send(200, friends.feed(user));
        case "POST feedback":
          operator.send(user, await readJson<{ id: string; text: string }>(req), req.headers["user-agent"] ?? "", now);
          return send(200, {});
        case "GET feedback":
          return send(200, operator.list(user));
        case "POST feedback/:id/done":
          await readJson(req);
          operator.finish(user, id!);
          return send(200, {});
        case "DELETE account":
          game.deleteAccount(user);
          return send(200, {});
        case "POST entries/:id":
          game.editEntry(user, id!, await readJson<EntryEdit>(req));
          return send(200, {});
        case "DELETE entries/:id":
          game.deleteEntry(user, id!);
          return send(200, {});
        case "POST friends":
          return send(200, friends.ask(user, (await readJson<{ name: string }>(req)).name, now));
        case "GET friends/:id":
          return send(200, friends.album(user, id!));
        case "POST friends/:id/accept":
          await readJson(req);
          friends.accept(user, id!, now);
          return send(200, {});
        case "DELETE friends/:id":
          friends.remove(user, id!);
          return send(200, {});
        case "GET invites/:id":
          return send(200, friends.invite(user, id!));
        case "POST invites/:id":
          await readJson(req);
          return send(200, friends.acceptInvite(user, id!, now));
        default:
          throw new GameError(404, "Das gibt es hier nicht.");
      }
    } catch (error) {
      if (error instanceof GameError) return send(error.status, { error: error.message });
      console.error(error);
      send(500, { error: "Auf dem Server ist etwas schiefgelaufen." });
    }
  };
}

async function readJson<T = unknown>(req: IncomingMessage): Promise<T> {
  // Andere Webseiten können diesen Typ nicht ohne Erlaubnis schicken (Schutz vor CSRF).
  if (!req.headers["content-type"]?.startsWith("application/json")) {
    throw new GameError(415, "Falsches Format.");
  }
  let text = "";
  for await (const chunk of req) {
    text += chunk;
    if (text.length > MAX_BODY) throw new GameError(413, "Die Anfrage ist zu groß.");
  }
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new GameError(400, "Die Anfrage ist fehlerhaft.");
  }
  if (typeof data !== "object" || data === null) throw new GameError(400, "Die Anfrage ist fehlerhaft.");
  return data as T;
}
