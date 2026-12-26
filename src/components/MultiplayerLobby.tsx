import React, { useEffect, useState } from 'react';
import { MultiplayerClient } from '../multiplayer/MultiplayerClient';
import { ServerRoomSnapshot } from '../multiplayer/types';

interface MultiplayerLobbyProps {
  client: MultiplayerClient;
  onEnterMatch: () => void;
  onClose: () => void;
}

export const MultiplayerLobby: React.FC<MultiplayerLobbyProps> = ({
  client,
  onEnterMatch,
  onClose,
}) => {
  const [playerName, setPlayerName] = useState('Aarav');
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
        onEnterMatch();
      }
    });
    return unsub;
  }, [client, onEnterMatch]);

  const handleCreate = async () => {
    setError(null);
    setLoading(true);
    try {
      const snap = await client.createRoom(playerName);
      setSnapshot(snap);
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message} (Make sure the Colyseus server is running with "npm run dev:server")`
          : 'Could not connect to multiplayer server.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = async () => {
    setError(null);
    setLoading(true);
    try {
      const snap = await client.joinRoomByCode(joinCode, playerName);
      setSnapshot(snap);
      if (snap.matchStatus === 'playing') {
        onEnterMatch();
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not join room. Check the room code and server.'
      );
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
          <h2>2-Player Gilli Danda Lobby</h2>
          <button className="modal-close" onClick={handleCancel}>
            ✕
          </button>
        </div>

        {!snapshot ? (
          <div className="modal-stack">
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

            <button
              className="btn-primary-game"
              disabled={loading}
              onClick={handleCreate}
            >
              {loading ? 'Connecting...' : 'Create New Room'}
            </button>

            <div style={{ textAlign: 'center', fontSize: 12, color: 'var(--muted)', margin: '4px 0' }}>
              — OR JOIN WITH A ROOM CODE —
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <input
                className="text-input"
                value={joinCode}
                maxLength={6}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="ROOM CODE (e.g. D7K4P)"
                style={{ textTransform: 'uppercase', letterSpacing: '0.14em' }}
              />
              <button
                className="btn-peacock-game"
                disabled={loading || joinCode.trim().length < 3}
                onClick={handleJoin}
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

            <p style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.5 }}>
              Local testing tip: Run <code>npm run dev:all</code>, open two browser windows at <code>http://localhost:5173</code>, create a room in Window 1, and join with the 5-character code in Window 2.
            </p>
          </div>
        ) : (
          <div className="modal-stack">
            <div className="room-code-display">
              <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.12em', color: '#ffe3b8' }}>
                SHARE THIS ROOM CODE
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
                  onEnterMatch();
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
