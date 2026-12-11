import { requireOwner, router } from "../http";
import { db } from "../db";

const failures = router();
export const syncFailuresRouter = failures.instance;

// Offline writes the server refused when a phone sent them. Owner only: they hold customer details.
failures.get("/", async (_request, response) => {
  requireOwner(response);
  response.json(await db.syncFailure.findMany({ orderBy: { id: "desc" }, take: 20 }));
});
