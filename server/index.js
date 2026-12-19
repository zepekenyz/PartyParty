import express from "express";
import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { Server } from "socket.io";
import { resolve } from "node:path";
import { setup } from "./rooms.js";
import { environmentStore } from "./store.js";
const app = express(),
  http = createServer(app),
  io = new Server(http, { maxHttpBufferSize: 131072 });
const port = Number(process.env.PORT || 3001);
const ips = Object.values(networkInterfaces())
  .flat()
  .filter((i) => !i.internal && i.family === "IPv4")
  .map((i) => i.address);
const ip =
  process.env.LAN_IP ||
  ips.find((x) => x.startsWith("192.168.")) ||
  ips[0] ||
  "localhost";
setup(io, "http://" + ip + ":" + port, { store: environmentStore() });
// Seul le client compilé est public. Les réponses et modules serveur restent privés.
app.use(express.static("client/dist"));
app.get(["/join", "/join/:code"], (_, res) =>
  res.sendFile(resolve("client/dist/index.html")),
);
http.listen(port, "0.0.0.0", () =>
  console.log(
    "Écran : http://localhost:" + port,
    "Réseau :",
    ips.map((x) => "http://" + x + ":" + port),
  ),
);
