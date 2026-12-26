import React, { useRef, useState } from 'react';
import { InputManager } from '../engine/InputManager';

interface MobileControlsProps {
  inputManager: InputManager | null;
}

export const MobileControls: React.FC<MobileControlsProps> = ({ inputManager }) => {
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const joyOriginRef = useRef<{ x: number; y: number } | null>(null);
  const camLastRef = useRef<{ x: number; y: number } | null>(null);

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

      {/* Virtual Movement Joystick */}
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
          }}
        />
      </div>

      {/* Action Buttons */}
      <div className="mobile-action-cluster">
        <button
          className="mobile-btn small"
          onTouchStart={(e) => {
            e.preventDefault();
            inputManager?.triggerMobileInteract();
          }}
          onClick={() => inputManager?.triggerMobileInteract()}
        >
          ALIGN
        </button>
        <button
          className="mobile-btn small"
          onTouchStart={(e) => {
            e.preventDefault();
            inputManager?.triggerMobileReset();
          }}
          onClick={() => inputManager?.triggerMobileReset()}
        >
          RESET
        </button>
        <button
          className="mobile-btn lift"
          onTouchStart={(e) => {
            e.preventDefault();
            inputManager?.triggerMobileLift();
          }}
          onClick={() => inputManager?.triggerMobileLift()}
        >
          LIFT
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
          SWING
        </button>
      </div>
    </div>
  );
};
