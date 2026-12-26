import React, { useEffect, useState } from 'react';
import { MultiplayerClient } from '../multiplayer/MultiplayerClient';
import { ServerRoomSnapshot } from '../multiplayer/types';
import { GameRegistry } from '../platform/GameRegistry';
import { GameId } from '../platform/types';

interface MultiplayerLobbyProps {
  client: MultiplayerClient;
  initialGameId: GameId;
  defaultPlayerName: string;
  onEnterMatch: (gameId: GameId) => void;
  onClose: () => void;
}

function roomNameToGameId(roomName: string, fallback: GameId): GameId {
  if (roomName === 'gilli_danda') return 'gilli-danda';
  if (roomName === 'kancha') return 'kancha';
  if (roomName === 'lagori') return 'lagori';
  if (roomName === 'kite_flying') return 'kite-flying';
  return fallback;
}

export const MultiplayerLobby: React.FC<MultiplayerLobbyProps> = ({
  client,
  initialGameId,
  defaultPlayerName,
  onEnterMatch,
  onClose,
}) => {
  const [selectedGame, setSelectedGame] = useState<GameId>(initialGameId);
  const [playerName, setPlayerName] = useState(defaultPlayerName || 'Aarav');
  const [joinCode, setJoinCode] = useState('');
  const [snapshot, setSnapshot] = useState<ServerRoomSnapshot | null>(
    client.getLatestSnapshot()
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = client.onSnapshot((snap) => {
      setSnapshot(snap);
      if (snap.matchStatus === 'playing') {
        onEnterMatch(selectedGame);
      }
    });
    return unsub;
  }, [client, onEnterMatch, selectedGame]);

  const handleCreatePrivate = async () => {
    setError(null);
    setLoading(true);
    try {
      const snap = await client.createRoom(playerName, selectedGame, true);
      setSnapshot(snap);
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message} (Run "npm run dev:server" to start the KhelLok Colyseus server)`
          : 'Could not connect to multiplayer server.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleQuickMatch = async () => {
    setError(null);
    setLoading(true);
    try {
      const snap = await client.quickMatch(playerName, selectedGame);
      setSnapshot(snap);
      if (snap.matchStatus === 'playing') {
        onEnterMatch(selectedGame);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not join public matchmaking queue.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleJoinCode = async () => {
    setError(null);
    setLoading(true);
    try {
      const { snapshot: snap, roomName } = await client.joinRoomByCode(joinCode, playerName);
      const resolvedGame = roomNameToGameId(roomName, selectedGame);
      setSelectedGame(resolvedGame);
      setSnapshot(snap);
      if (snap.matchStatus === 'playing') {
        onEnterMatch(resolvedGame);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join room.');
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    client.leave();
    setSnapshot(null);
    onClose();
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card">
        <div className="modal-header">
          <h2>KhelLok 2P Multiplayer</h2>
          <button className="modal-close" onClick={handleCancel}>✕</button>
        </div>

        {!snapshot ? (
          <div className="modal-stack">
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6, color: 'var(--muted)' }}>
                SELECT GAME WORLD
              </label>
              <div className="segmented" style={{ flexWrap: 'wrap' }}>
                {GameRegistry.getAll().map((g) => (
                  <button
                    key={g.id}
                    className={selectedGame === g.id ? 'active' : ''}
                    onClick={() => setSelectedGame(g.id)}
                  >
                    {g.title.split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6, color: 'var(--muted)' }}>
                YOUR PLAYER NAME
              </label>
              <input
                className="text-input"
                value={playerName}
                maxLength={16}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Enter your name"
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <button className="btn-primary-game" disabled={loading} onClick={handleQuickMatch}>
                {loading ? 'Matching...' : 'Public Quick Match'}
              </button>
              <button className="btn-secondary-game" disabled={loading} onClick={handleCreatePrivate}>
                Create Private Room
              </button>
            </div>

            <div style={{ textAlign: 'center', fontSize: 12, color: 'var(--muted)', margin: '4px 0' }}>
              — OR JOIN PRIVATE ROOM BY CODE —
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <input
                className="text-input"
                value={joinCode}
                maxLength={6}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="ROOM CODE (e.g. FMJZS)"
                style={{ textTransform: 'uppercase', letterSpacing: '0.14em' }}
              />
              <button
                className="btn-peacock-game"
                disabled={loading || joinCode.trim().length < 3}
                onClick={handleJoinCode}
                style={{ whiteSpace: 'nowrap' }}
              >
                Join Room
              </button>
            </div>

            {error && (
              <div
                style={{
                  background: 'rgba(224, 49, 49, 0.2)',
                  border: '1px solid #e03131',
                  borderRadius: 12,
                  padding: '10px 14px',
                  fontSize: 13,
                  color: '#ffc9c9',
                }}
              >
                {error}
              </div>
            )}
          </div>
        ) : (
          <div className="modal-stack">
            <div className="room-code-display">
              <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.12em', color: '#ffe3b8' }}>
                {GameRegistry.get(selectedGame).title.toUpperCase()} · ROOM CODE
              </div>
              <div className="room-code-value">{snapshot.roomCode}</div>
            </div>

            <div className="shot-list">
              {snapshot.players.map((p, idx) => (
                <div key={p.sessionId} className="shot-row">
                  <span>
                    Player {idx + 1}: <strong>{p.name}</strong>
                    {p.sessionId === client.sessionId ? ' (You)' : ''}
                  </span>
                  <span style={{ color: 'var(--emerald)', fontWeight: 700 }}>READY</span>
                </div>
              ))}
              {snapshot.players.length < 2 && (
                <div className="shot-row" style={{ opacity: 0.65 }}>
                  <span>Waiting for Player 2 to join...</span>
                  <span>...</span>
                </div>
              )}
            </div>

            {snapshot.players.length >= 2 && (
              <button
                className="btn-primary-game"
                onClick={() => {
                  client.sendStartMatch();
                  onEnterMatch(selectedGame);
                }}
              >
                Start Match Now
              </button>
            )}

            <button className="btn-secondary-game" onClick={handleCancel}>
              Leave Lobby
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
