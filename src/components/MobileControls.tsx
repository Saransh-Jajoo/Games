import React, { useRef, useState } from 'react';
import { InputManager } from '../engine/InputManager';
import { GameId, UnifiedHUDState } from '../platform/types';

interface MobileControlsProps {
  gameId: GameId;
  hud: UnifiedHUDState | null;
  inputManager: InputManager | null;
}

type ActionKind =
  | 'interact'
  | 'cycle-target'
  | 'lift'
  | 'reset'
  | 'charge-swing'
  | 'hold-key';

interface MobileButtonDef {
  id: string;
  label: string;
  sublabel?: string;
  variant: 'primary' | 'secondary' | 'utility';
  kind: ActionKind;
  holdKey?: string;
}

interface GameControlLayout {
  joystickHint: string;
  buttons: MobileButtonDef[];
}

function getGameControlLayout(
  gameId: GameId,
  hud: UnifiedHUDState | null
): GameControlLayout {
  switch (gameId) {
    case 'gilli-danda':
      return {
        joystickHint: 'MOVE',
        buttons: [
          { id: 'align', label: 'ALIGN', variant: 'utility', kind: 'interact' },
          { id: 'reset', label: 'RESET', variant: 'utility', kind: 'reset' },
          { id: 'lift', label: 'LIFT', sublabel: 'TAP', variant: 'secondary', kind: 'lift' },
          { id: 'swing', label: 'SWING', sublabel: 'HOLD', variant: 'primary', kind: 'charge-swing' },
        ],
      };

    case 'kancha':
      return {
        joystickHint: 'AIM',
        buttons: [
          { id: 'target', label: 'TARGET', sublabel: 'NEXT', variant: 'secondary', kind: 'cycle-target' },
          { id: 'reset', label: 'RESET', variant: 'utility', kind: 'reset' },
          { id: 'flick', label: 'FLICK', sublabel: 'HOLD', variant: 'primary', kind: 'charge-swing' },
        ],
      };

    case 'lagori': {
      const throwPhase = hud?.phaseLabel?.includes('Phase 1') ?? true;
      const carrying = hud?.secondaryMetricValue === '1 Stone';

      if (throwPhase) {
        return {
          joystickHint: 'MOVE',
          buttons: [
            { id: 'reset', label: 'RESET', variant: 'utility', kind: 'reset' },
            { id: 'jump', label: 'JUMP', variant: 'secondary', kind: 'lift' },
            { id: 'throw', label: 'THROW', sublabel: 'HOLD', variant: 'primary', kind: 'charge-swing' },
          ],
        };
      }

      return {
        joystickHint: 'RUN',
        buttons: [
          { id: 'reset', label: 'RESET', variant: 'utility', kind: 'reset' },
          { id: 'jump', label: 'JUMP', sublabel: 'DODGE', variant: 'secondary', kind: 'lift' },
          {
            id: 'interact',
            label: carrying ? 'STACK' : 'PICK UP',
            sublabel: 'TAP',
            variant: 'primary',
            kind: 'interact',
          },
        ],
      };
    }

    case 'kite-flying':
      return {
        joystickHint: 'STEER',
        buttons: [
          { id: 'dheel', label: 'DHEEL', sublabel: 'HOLD', variant: 'utility', kind: 'hold-key', holdKey: 'ShiftLeft' },
          { id: 'reset', label: 'RESET', variant: 'utility', kind: 'reset' },
          { id: 'tug', label: 'TUG', sublabel: 'TAP', variant: 'secondary', kind: 'lift' },
          { id: 'kheench', label: 'KHEENCH', sublabel: 'HOLD', variant: 'primary', kind: 'charge-swing' },
        ],
      };
  }
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  gameId,
  hud,
  inputManager,
}) => {
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [pressedIds, setPressedIds] = useState<Record<string, boolean>>({});
  const joyPointerIdRef = useRef<number | null>(null);
  const joyOriginRef = useRef<{ x: number; y: number } | null>(null);
  const camPointerIdRef = useRef<number | null>(null);
  const camLastRef = useRef<{ x: number; y: number } | null>(null);

  const layout = getGameControlLayout(gameId, hud);

  const setPressed = (id: string, isDown: boolean) => {
    setPressedIds((prev) => (prev[id] === isDown ? prev : { ...prev, [id]: isDown }));
  };

  // --- Virtual Joystick (Pointer Events: works smoothly on touch & hybrid devices) ---
  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerIdRef.current !== null) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    joyPointerIdRef.current = e.pointerId;
    const rect = e.currentTarget.getBoundingClientRect();
    joyOriginRef.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    updateJoystick(e.clientX, e.clientY);
  };

  const updateJoystick = (clientX: number, clientY: number) => {
    if (!joyOriginRef.current) return;
    const dx = clientX - joyOriginRef.current.x;
    const dy = clientY - joyOriginRef.current.y;
    const maxR = 40;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const angle = Math.atan2(dy, dx);
    const ox = Math.cos(angle) * clamped;
    const oy = Math.sin(angle) * clamped;
    setKnobOffset({ x: ox, y: oy });

    const normX = ox / maxR;
    const normY = -oy / maxR;
    inputManager?.setVirtualMove(normX, normY, dist > maxR * 0.78);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joyPointerIdRef.current) return;
    e.preventDefault();
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joyPointerIdRef.current) return;
    joyPointerIdRef.current = null;
    joyOriginRef.current = null;
    setKnobOffset({ x: 0, y: 0 });
    inputManager?.setVirtualMove(0, 0, false);
  };

  // --- Camera Drag Pad ---
  const handleCamDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (camPointerIdRef.current !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    camPointerIdRef.current = e.pointerId;
    camLastRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleCamMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== camPointerIdRef.current || !camLastRef.current) return;
    const dx = e.clientX - camLastRef.current.x;
    const dy = e.clientY - camLastRef.current.y;
    camLastRef.current = { x: e.clientX, y: e.clientY };
    inputManager?.triggerMobileCameraDelta(dx * 1.45, dy * 1.45);
  };

  const handleCamUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== camPointerIdRef.current) return;
    camPointerIdRef.current = null;
    camLastRef.current = null;
  };

  // --- Action Buttons (Pointer Events: zero double-fires, no stuck holds) ---
  const handleBtnDown = (btn: MobileButtonDef, e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unavailable
    }
    setPressed(btn.id, true);

    switch (btn.kind) {
      case 'interact':
        inputManager?.triggerMobileInteract();
        break;
      case 'cycle-target':
        inputManager?.triggerMobileCycleTarget();
        break;
      case 'lift':
        inputManager?.triggerMobileLift();
        break;
      case 'reset':
        inputManager?.triggerMobileReset();
        break;
      case 'charge-swing':
        inputManager?.triggerMobileSwingStart();
        break;
      case 'hold-key':
        if (btn.holdKey) inputManager?.setVirtualKey(btn.holdKey, true);
        break;
    }
  };

  const handleBtnUp = (btn: MobileButtonDef, e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setPressed(btn.id, false);

    if (btn.kind === 'charge-swing') {
      inputManager?.triggerMobileSwingRelease();
    } else if (btn.kind === 'hold-key' && btn.holdKey) {
      inputManager?.setVirtualKey(btn.holdKey, false);
    }
  };

  return (
    <div className="mobile-controls-layer">
      {/* Right-half touch drag area for camera look */}
      <div
        className="mobile-cam-pad"
        onPointerDown={handleCamDown}
        onPointerMove={handleCamMove}
        onPointerUp={handleCamUp}
        onPointerCancel={handleCamUp}
      />

      {/* Virtual Movement / Aim / Steer Joystick */}
      <div
        className="joystick-base"
        onPointerDown={handleJoyDown}
        onPointerMove={handleJoyMove}
        onPointerUp={handleJoyUp}
        onPointerCancel={handleJoyUp}
      >
        <div
          className="joystick-knob"
          style={{
            transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
          }}
        >
          {layout.joystickHint}
        </div>
      </div>

      {/* Game-Specific Action Buttons */}
      <div className={`mobile-action-cluster count-${layout.buttons.length}`}>
        {layout.buttons.map((btn) => {
          const isDown = Boolean(pressedIds[btn.id]);
          const cls =
            btn.variant === 'primary'
              ? 'mobile-btn swing'
              : btn.variant === 'secondary'
              ? 'mobile-btn lift'
              : 'mobile-btn small';
          return (
            <button
              key={btn.id}
              type="button"
              className={`${cls}${isDown ? ' pressed' : ''}`}
              onPointerDown={(e) => handleBtnDown(btn, e)}
              onPointerUp={(e) => handleBtnUp(btn, e)}
              onPointerCancel={(e) => handleBtnUp(btn, e)}
              onContextMenu={(e) => e.preventDefault()}
            >
              <span className="mobile-btn-label">{btn.label}</span>
              {btn.sublabel && <span className="mobile-btn-sub">{btn.sublabel}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
};
