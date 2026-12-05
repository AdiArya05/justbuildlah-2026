import "dotenv/config";
import http from "http";
import { createApp } from "./app";
import { closeVerifierBrowser } from "./verifier";

const PORT = Number(process.env.PORT || 8080);
const HOST = "0.0.0.0";

let boundPort = PORT;
const app = createApp(() => `http://127.0.0.1:${boundPort}`);
const server = http.createServer(app);

server.listen(PORT, HOST, () => {
  const addr = server.address();
  if (addr && typeof addr === "object") {
    boundPort = addr.port;
  }
  console.info(
    JSON.stringify({
      event: "server_started",
      host: HOST,
      port: boundPort,
    })
  );
});

async function shutdown(signal: string) {
  console.info(JSON.stringify({ event: "server_shutdown", signal }));
  server.close();
  await closeVerifierBrowser();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
