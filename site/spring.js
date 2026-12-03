/**
 * Apple-style critically-damped / velocity-preserving Spring solver
 * parameterized by (dampingRatio, responseSeconds) per WWDC "Designing Fluid Interfaces".
 */
export class SpringValue {
  constructor(initial = 0, { damping = 1.0, response = 0.35 } = {}) {
    this.value = initial;
    this.target = initial;
    this.velocity = 0;
    this.damping = damping;
    this.response = response;
    this._raf = null;
    this._lastTime = 0;
    this._onUpdate = null;
    this._reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  onUpdate(fn) {
    this._onUpdate = fn;
    return this;
  }

  snap(value) {
    this.cancel();
    this.value = value;
    this.target = value;
    this.velocity = 0;
    this._onUpdate?.(value);
  }

  animateTo(target, { velocity, damping, response } = {}) {
    if (damping !== undefined) this.damping = damping;
    if (response !== undefined) this.response = response;
    if (velocity !== undefined) this.velocity = velocity;
    this.target = target;

    if (this._reducedMotion) {
      this.snap(target);
      return;
    }

    if (!this._raf) {
      this._lastTime = performance.now();
      this._tick(this._lastTime);
    }
  }

  cancel() {
    if (this._raf) {
      cancelAnimationFrame(this._raf);
      this._raf = null;
    }
  }

  _tick = (now) => {
    const dt = Math.min((now - this._lastTime) / 1000, 0.032);
    this._lastTime = now;

    if (dt > 0) {
      const omega = (2 * Math.PI) / Math.max(0.05, this.response);
      const stiffness = omega * omega;
      const c = 2 * this.damping * omega;

      const displacement = this.value - this.target;
      const accel = -stiffness * displacement - c * this.velocity;
      this.velocity += accel * dt;
      this.value += this.velocity * dt;
    }

    this._onUpdate?.(this.value);

    const settled =
      Math.abs(this.value - this.target) < 0.05 && Math.abs(this.velocity) < 0.5;
    if (settled) {
      this.value = this.target;
      this.velocity = 0;
      this._onUpdate?.(this.value);
      this._raf = null;
      return;
    }

    this._raf = requestAnimationFrame(this._tick);
  };
}

/** Apple exponential-decay momentum projection (WWDC 2018). */
export function projectMomentum(velocityPxPerSec, decelerationRate = 0.998) {
  return ((velocityPxPerSec / 1000) * decelerationRate) / (1 - decelerationRate);
}

/** Continuous soft-boundary rubber-banding. */
export function rubberband(overshoot, dimension, constant = 0.55) {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}
