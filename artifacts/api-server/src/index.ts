import "dotenv/config";
import app from "./app";
import { logger } from "./lib/logger";
const rawPort = process.env["PORT"] ?? "3000";
const port = Number(rawPort);

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
});
