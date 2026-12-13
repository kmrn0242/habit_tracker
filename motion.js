// Spring animation, momentum projection and rubber-banding.

export function prefersReducedMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function springPhysics(dampingRatio, response) {
  const omega = (2 * Math.PI) / response;
  return { k: omega * omega, c: 2 * dampingRatio * omega };
}

export function stepSpring(x, v, target, { k, c }, dt) {
  const a = -k * (x - target) - c * v;
  const nv = v + a * dt;
  return { x: x + nv * dt, v: nv };
}

export function project(velocity, decelerationRate = 0.998) {
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}

export function rubberband(overshoot, dimension, constant = 0.55) {
  if (overshoot <= 0) return 0;
  return (overshoot * dimension * constant) / (dimension + constant * overshoot);
}

export function animateSpring({
  from,
  to,
  velocity = 0,
  dampingRatio = 1,
  response = 0.4,
  precision = 0.1,
  onUpdate,
  onDone,
}) {
  const physics = springPhysics(dampingRatio, response);
  let x = from;
  let v = velocity;
  let raf = 0;
  let last = 0;
  let stopped = false;

  if (prefersReducedMotion()) {
    onUpdate?.(to);
    onDone?.();
    return { stop() {}, get value() { return to; }, get velocity() { return 0; } };
  }

  function frame(now) {
    if (stopped) return;
    const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
    last = now;
    const steps = Math.ceil(dt / (1 / 240));
    for (let i = 0; i < steps; i += 1) ({ x, v } = stepSpring(x, v, to, physics, dt / steps));
    if (Math.abs(v) < precision * 10 && Math.abs(x - to) < precision) {
      x = to;
      v = 0;
      onUpdate?.(x);
      stopped = true;
      onDone?.();
      return;
    }
    onUpdate?.(x);
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  return {
    stop() {
      stopped = true;
      cancelAnimationFrame(raf);
    },
    get value() { return x; },
    get velocity() { return v; },
  };
}
