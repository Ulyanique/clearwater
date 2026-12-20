// World-space translation is independent of the small head sway in cameraBasis.
export function bindTravel(signal: AbortSignal) {
  const held = new Set<string>();
  let x = 0,
    z = 0,
    vx = 0,
    vz = 0;
  function stop() {
    held.clear();
    vx = vz = 0;
  }
  window.addEventListener(
    "keydown",
    (e) => {
      if (
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        !["KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE"].includes(e.code) ||
        (e.target instanceof Element &&
          e.target.matches("input,select,textarea,[contenteditable]"))
      )
        return;
      held.add(e.code);
    },
    { signal },
  );
  window.addEventListener("keyup", (e) => held.delete(e.code), { signal });
  window.addEventListener("blur", stop, { signal });
  document.addEventListener("visibilitychange", stop, { signal });
  return {
    get vertical() {
      return Number(held.has("KeyE")) - Number(held.has("KeyQ"));
    },
    get position() {
      return { x, z };
    },
    setPosition(nextX: number, nextZ: number) {
      stop();
      x = nextX;
      z = nextZ;
    },
    reset() {
      stop();
      x = z = 0;
    },
    step(seconds: number, yaw: number, cruise: number) {
      const dt = Math.min(seconds, 0.2);
      const side = Number(held.has("KeyD")) - Number(held.has("KeyA"));
      const ahead = Number(held.has("KeyW")) - Number(held.has("KeyS"));
      const speed = 1.35 / Math.max(1, Math.hypot(side, ahead));
      const forward = ahead * speed + cruise,
        right = side * speed;
      const dx = Math.sin(yaw) * forward + Math.cos(yaw) * right;
      const dz = -Math.cos(yaw) * forward + Math.sin(yaw) * right;
      // Exact integral of a first-order velocity response at constant heading.
      const k = 1 - Math.exp(-5 * dt);
      x += dx * dt + ((vx - dx) * k) / 5;
      z += dz * dt + ((vz - dz) * k) / 5;
      vx += (dx - vx) * k;
      vz += (dz - vz) * k;
      return { x, z };
    },
  };
}
