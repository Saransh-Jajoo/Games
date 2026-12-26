import http from 'http';
import express from 'express';
import cors from 'cors';
import colyseus from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { GilliDandaRoom } from './rooms/GilliDandaRoom.js';
import { KhelLokMatchRoom } from './rooms/KhelLokMatchRoom.js';

const { Server, matchMaker } = colyseus;

const PORT = Number(process.env.PORT || 2567);

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'KhelLok Colyseus Multiplayer Server',
    games: ['gilli_danda', 'kancha', 'lagori', 'kite_flying'],
  });
});

app.get('/api/room-by-code/:code', async (req, res) => {
  try {
    const targetCode = String(req.params.code || '').trim().toUpperCase();
    const rooms = await matchMaker.query({});
    const match = rooms.find(
      (r) =>
        String((r.metadata as { roomCode?: string } | undefined)?.roomCode || '').toUpperCase() ===
        targetCode
    );

    if (!match) {
      res.status(404).json({ error: `Room "${targetCode}" not found.` });
      return;
    }

    if (match.clients >= match.maxClients) {
      res.status(409).json({ error: `Room "${targetCode}" is already full.` });
      return;
    }

    res.json({
      roomId: match.roomId,
      roomCode: targetCode,
      roomName: match.name,
      clients: match.clients,
      maxClients: match.maxClients,
    });
  } catch (err) {
    console.error('[Server] Error looking up room code:', err);
    res.status(500).json({ error: 'Internal server error looking up room.' });
  }
});

const httpServer = http.createServer(app);
const gameServer = new Server({
  transport: new WebSocketTransport({
    server: httpServer,
  }),
});

gameServer.define('gilli_danda', GilliDandaRoom);
gameServer.define('kancha', KhelLokMatchRoom);
gameServer.define('lagori', KhelLokMatchRoom);
gameServer.define('kite_flying', KhelLokMatchRoom);

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`[KhelLok] Colyseus multiplayer server listening on http://localhost:${PORT}`);
});
