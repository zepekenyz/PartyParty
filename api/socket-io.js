import { createServer } from "node:http";
import { Server } from "socket.io";
import { setup } from "../server/rooms.js";

// Vercel transmet les connexions WebSocket à cette fonction Node.
const server = createServer();
const io = new Server(server, { maxHttpBufferSize: 8192 });
setup(io, "");
export default server;
