import React, { useRef, useState } from 'react';
import { InputManager } from '../engine/InputManager';
import { GameId, UnifiedHUDState } from '../platform/types';

interface MobileControlsProps {
  gameId: GameId;
  hud: UnifiedHUDState | null;
  inputManager: InputManager | null;
}

interface GameButtonConfig {
  topLeftLabel: string;
  topLeftHoldKey?: string;
  topRightLabel: string;
  bottomLeftLabel: string;
  bottomRightLabel: string;
  joystickHint: string;
}

function getButtonConfig(gameId: GameId, hud: UnifiedHUDState | null): GameButtonConfig {
  switch (gameId) {
    case 'gilli-danda':
      return {
        topLeftLabel: 'ALIGN',
        topRightLabel: 'RESET',
        bottomLeftLabel: 'LIFT',
        bottomRightLabel: 'SWING',
        joystickHint: 'MOVE',
      };
    case 'kancha':
      return {
        topLeftLabel: 'TARGET',
        topRightLabel: 'RESET',
        bottomLeftLabel: 'AIM',
        bottomRightLabel: 'FLICK',
        joystickHint: 'AIM',
      };
    case 'lagori': {
      const carrying = hud?.secondaryMetricValue === '1 Stone';
      return {
        topLeftLabel: carrying ? 'STACK' : 'PICK UP',
        topRightLabel: 'RESET',
        bottomLeftLabel: 'JUMP',
        bottomRightLabel: 'THROW',
        joystickHint: 'RUN',
      };
    }
    case 'kite-flying':
      return {
        topLeftLabel: 'DHEEL',
        topLeftHoldKey: 'ShiftLeft',
        topRightLabel: 'RESET',
        bottomLeftLabel: 'TUG',
        bottomRightLabel: 'KHEENCH',
        joystickHint: 'STEER',
      };
  }
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  gameId,
  hud,
  inputManager,
}) => {
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const joyOriginRef = useRef<{ x: number; y: number } | null>(null);
  const camLastRef = useRef<{ x: number; y: number } | null>(null);
  const cfg = getButtonConfig(gameId, hud);

  const handleJoyStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (!t) return;
    const rect = e.currentTarget.getBoundingClientRect();
    joyOriginRef.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
  };

  const handleJoyMove = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (!t || !joyOriginRef.current) return;
    const maxR = 40;
    const dx = t.clientX - joyOriginRef.current.x;
    const dy = t.clientY - joyOriginRef.current.y;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(dist, maxR);
    const angle = Math.atan2(dy, dx);
    const ox = Math.cos(angle) * clampedDist;
    const oy = Math.sin(angle) * clampedDist;

    setKnobOffset({ x: ox, y: oy });
    inputManager?.setVirtualMove(ox / maxR, -oy / maxR, clampedDist > maxR * 0.8);
  };

  const handleJoyEnd = () => {
    joyOriginRef.current = null;
    setKnobOffset({ x: 0, y: 0 });
    inputManager?.setVirtualMove(0, 0, false);
  };

  const handleCamStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (t) camLastRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleCamMove = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (!t || !camLastRef.current) return;
    const dx = t.clientX - camLastRef.current.x;
    const dy = t.clientY - camLastRef.current.y;
    camLastRef.current = { x: t.clientX, y: t.clientY };
    inputManager?.triggerMobileCameraDelta(dx * 1.4, dy * 1.4);
  };

  const handleCamEnd = () => {
    camLastRef.current = null;
  };

  return (
    <div className="mobile-controls-layer">
      {/* Camera drag area */}
      <div
        className="mobile-cam-pad"
        onTouchStart={handleCamStart}
        onTouchMove={handleCamMove}
        onTouchEnd={handleCamEnd}
      />

      {/* Virtual Movement / Aim / Steer Joystick */}
      <div
        className="joystick-base"
        onTouchStart={handleJoyStart}
        onTouchMove={handleJoyMove}
        onTouchEnd={handleJoyEnd}
      >
        <div
          className="joystick-knob"
          style={{
            transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 10,
            fontWeight: 800,
            color: '#1b0f0c',
          }}
        >
          {cfg.joystickHint}
        </div>
      </div>

      {/* Game-Specific Action Buttons */}
      <div className="mobile-action-cluster">
        <button
          className="mobile-btn small"
          onTouchStart={(e) => {
            e.preventDefault();
            if (cfg.topLeftHoldKey) {
              inputManager?.setVirtualKey(cfg.topLeftHoldKey, true);
            } else {
              inputManager?.triggerMobileInteract();
            }
          }}
          onTouchEnd={(e) => {
            e.preventDefault();
            if (cfg.topLeftHoldKey) {
              inputManager?.setVirtualKey(cfg.topLeftHoldKey, false);
            }
          }}
          onMouseDown={() => {
            if (cfg.topLeftHoldKey) {
              inputManager?.setVirtualKey(cfg.topLeftHoldKey, true);
            }
          }}
          onMouseUp={() => {
            if (cfg.topLeftHoldKey) {
              inputManager?.setVirtualKey(cfg.topLeftHoldKey, false);
            }
          }}
          onClick={() => {
            if (!cfg.topLeftHoldKey) {
              inputManager?.triggerMobileInteract();
            }
          }}
        >
          {cfg.topLeftLabel}
        </button>

        <button
          className="mobile-btn small"
          onTouchStart={(e) => {
            e.preventDefault();
            inputManager?.triggerMobileReset();
          }}
          onClick={() => inputManager?.triggerMobileReset()}
        >
          {cfg.topRightLabel}
        </button>

        <button
          className="mobile-btn lift"
          onTouchStart={(e) => {
            e.preventDefault();
            inputManager?.triggerMobileLift();
          }}
          onClick={() => inputManager?.triggerMobileLift()}
        >
          {cfg.bottomLeftLabel}
        </button>

        <button
          className="mobile-btn swing"
          onTouchStart={(e) => {
            e.preventDefault();
            inputManager?.triggerMobileSwingStart();
          }}
          onTouchEnd={(e) => {
            e.preventDefault();
            inputManager?.triggerMobileSwingRelease();
          }}
          onMouseDown={() => inputManager?.triggerMobileSwingStart()}
          onMouseUp={() => inputManager?.triggerMobileSwingRelease()}
        >
          {cfg.bottomRightLabel}
        </button>
      </div>
    </div>
  );
};
