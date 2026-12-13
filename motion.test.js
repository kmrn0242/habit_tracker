import { test } from 'node:test';
import assert from 'node:assert/strict';
import { project, rubberband, springPhysics, stepSpring } from '../src/motion.js';

function simulate(dampingRatio, response, seconds = 3) {
  const p = springPhysics(dampingRatio, response);
  let x = 0;
  let v = 0;
  let peak = 0;
  for (let i = 0; i < seconds * 240; i += 1) {
    ({ x, v } = stepSpring(x, v, 100, p, 1 / 240));
    peak = Math.max(peak, x);
  }
  return { x, peak };
}

test('critically damped spring settles without overshoot', () => {
  const { x, peak } = simulate(1, 0.4);
  assert.ok(Math.abs(x - 100) < 0.1);
  assert.ok(peak <= 100.01);
});

test('under-damped spring overshoots, then settles', () => {
  const { x, peak } = simulate(0.5, 0.4);
  assert.ok(peak > 105);
  assert.ok(Math.abs(x - 100) < 0.5);
});

test('project follows the exponential decay formula', () => {
  assert.ok(Math.abs(project(1000) - 499) < 0.001);
  assert.equal(project(0), 0);
  assert.ok(project(-500) < 0);
});

test('rubberband resists more the further you pull and never passes the dimension', () => {
  assert.equal(rubberband(0, 400), 0);
  assert.equal(rubberband(-5, 400), 0);
  const near = rubberband(50, 400);
  const far = rubberband(500, 400);
  assert.ok(near < 50 && far > near);
  assert.ok(far < 400);
});
