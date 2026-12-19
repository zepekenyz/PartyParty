import { createServer } from "node:http";
import { Server } from "socket.io";
import { setup } from "../server/rooms.js";
import { environmentStore } from "../server/store.js";

// La fonction reçoit directement /api/socket-io, sans réécriture de chemin.
const server = createServer((req, res) => {
  res.writeHead(426);
  res.end("Connexion WebSocket requise.");
});
const io = new Server(server, {
  maxHttpBufferSize: 131072,
  transports: ["websocket"],
});
server.prependListener("upgrade", (req) => {
  const { search } = new URL(req.url, "http://localhost");
  req.url = "/socket.io/" + search;
});
setup(io, "", { store: environmentStore() });
export default server;
