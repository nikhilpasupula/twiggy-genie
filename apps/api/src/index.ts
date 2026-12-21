import { createApp } from "./app.js";
import { config } from "./config.js";
import { closeDb, getDb } from "./db/index.js";
import { seedDatabase } from "./db/seed.js";
import { startOrderSimulator, stopOrderSimulator } from "./services/simulator.js";

function bootstrap() {
  const db = getDb();
  const restCount = (db.prepare(`SELECT COUNT(*) AS c FROM restaurants`).get() as { c: number }).c;
  const dishCount = (db.prepare(`SELECT COUNT(*) AS c FROM dishes`).get() as { c: number }).c;

  if (restCount < 120 || dishCount < 3000) {
    console.log("[db] Auto-seeding dataset into SQLite...");
    const summary = seedDatabase(db);
    console.log(
      `[db] Seeded ${summary.restaurants} restaurants, ${summary.dishes} dishes, ${summary.flaggedRestaurants.length} injections flagged.`,
    );
  }

  startOrderSimulator(db);

  const app = createApp();
  const server = app.listen(config.port, config.host, () => {
    console.log(`[api] Twiggy Commerce API listening at http://localhost:${config.port}`);
    console.log(`[mcp] Streamable HTTP MCP server at http://localhost:${config.port}/mcp`);
  });

  const shutdown = () => {
    stopOrderSimulator();
    server.close(() => {
      closeDb();
      process.exit(0);
    });
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

bootstrap();
