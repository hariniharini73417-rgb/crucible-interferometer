(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});

  const TWO_PI = Math.PI * 2;
  const DEFAULT_WAVENUMBER = Math.PI * 3; // 1.5 wavelengths across normalized [0, 1] channel
  const DEFAULT_ANGULAR_FREQ = 4.2;

  /**
   * Normalizes an angle in radians into (-PI, PI].
   * @param {number} angle
   * @returns {number}
   */
  function normalizeAngle(angle) {
    let a = ((angle % TWO_PI) + TWO_PI) % TWO_PI;
    if (a > Math.PI) a -= TWO_PI;
    return a;
  }

  /**
   * Evaluates a single propagating wave source at normalized position u in [0, 1] and time t.
   * @param {{ amplitude: number, phase: number, direction: number }} source
   * @param {number} u
   * @param {number} time
   * @param {number} [wavenumber]
   * @param {number} [angularFreq]
   * @returns {number}
   */
  function evaluateWave(
    source,
    u,
    time,
    wavenumber = DEFAULT_WAVENUMBER,
    angularFreq = DEFAULT_ANGULAR_FREQ
  ) {
    if (!source || source.amplitude <= 0) return 0;
    const dir = source.direction >= 0 ? 1 : -1;
    const xRel = u - 0.5;
    const phase = dir * wavenumber * xRel - angularFreq * time + (source.phase || 0);
    return source.amplitude * Math.sin(phase);
  }

  /**
   * Computes deterministic interference metrics at the channel meeting point (u = 0.5).
   * Opposing waves (directionA * directionB < 0) in anti-phase with matching amplitudes
   * produce complete destructive interference (resultingAmplitude -> 0).
   *
   * @param {{ amplitude: number, phase: number, direction: number }} sourceA
   * @param {{ amplitude: number, phase: number, direction: number }} sourceB
   * @param {{ stabilizationThreshold?: number }} [options]
   * @param {object} [output] Optional result object to update in place.
   * @returns {{
   *   opposing: boolean,
   *   phaseDelta: number,
   *   resultingAmplitude: number,
   *   maxAmplitude: number,
   *   cancellationRatio: number,
   *   stabilized: boolean
   * }}
   */
  function computeInterferenceMetrics(sourceA, sourceB, options = {}, output = null) {
    const metrics = output || {};
    const a1 = Math.max(0, sourceA ? sourceA.amplitude : 0);
    const a2 = Math.max(0, sourceB ? sourceB.amplitude : 0);
    const d1 = sourceA && sourceA.direction < 0 ? -1 : 1;
    const d2 = sourceB && sourceB.direction < 0 ? -1 : 1;
    const p1 = sourceA ? sourceA.phase || 0 : 0;
    const p2 = sourceB ? sourceB.phase || 0 : 0;

    const opposing = d1 * d2 < 0;
    const phaseDelta = normalizeAngle(p2 - p1);
    const maxAmplitude = a1 + a2;

    if (maxAmplitude <= 1e-6) {
      metrics.opposing = opposing;
      metrics.phaseDelta = phaseDelta;
      metrics.resultingAmplitude = 0;
      metrics.maxAmplitude = 0;
      metrics.cancellationRatio = 0;
      metrics.stabilized = false;
      return metrics;
    }

    // Exact phasor sum amplitude at meeting point u = 0.5
    const sumSq = a1 * a1 + a2 * a2 + 2 * a1 * a2 * Math.cos(phaseDelta);
    const rawResulting = Math.sqrt(Math.max(0, sumSq));

    // Co-directional waves do not collide as opposing beams to stabilize the channel
    const resultingAmplitude = opposing ? rawResulting : Math.max(rawResulting, a1 + a2 * 0.5);
    const cancellationRatio = opposing
      ? Math.max(0, Math.min(1, 1 - rawResulting / maxAmplitude))
      : 0;

    const threshold =
      typeof options.stabilizationThreshold === 'number' ? options.stabilizationThreshold : 0.28;
    const stabilized = opposing && rawResulting <= threshold;

    metrics.opposing = opposing;
    metrics.phaseDelta = phaseDelta;
    metrics.resultingAmplitude = resultingAmplitude;
    metrics.maxAmplitude = maxAmplitude;
    metrics.cancellationRatio = cancellationRatio;
    metrics.stabilized = stabilized;
    return metrics;
  }

  /**
   * Computes exact normalized cancellation node locations u in [0.05, 0.95]
   * where opposing waves destructively interfere: cos(2k(u - 0.5) + p1 - p2) = -1.
   *
   * @param {{ amplitude: number, phase: number, direction: number }} sourceA
   * @param {{ amplitude: number, phase: number, direction: number }} sourceB
   * @param {number} [wavenumber]
   * @param {Array<{ u: number, residualAmplitude: number }>} [output]
   * @returns {Array<{ u: number, residualAmplitude: number }>}
   */
  function findCancellationPoints(
    sourceA,
    sourceB,
    wavenumber = DEFAULT_WAVENUMBER,
    output = null
  ) {
    const points = output || [];
    if (!sourceA || !sourceB) {
      points.length = 0;
      return points;
    }
    const d1 = sourceA.direction < 0 ? -1 : 1;
    const d2 = sourceB.direction < 0 ? -1 : 1;
    if (d1 * d2 >= 0) {
      points.length = 0;
      return points;
    }

    const a1 = Math.max(0, sourceA.amplitude);
    const a2 = Math.max(0, sourceB.amplitude);
    if (a1 <= 0.05 || a2 <= 0.05) {
      points.length = 0;
      return points;
    }

    const p1 = sourceA.phase || 0;
    const p2 = sourceB.phase || 0;
    // Ensure sign matches (+k * d1) vs (-k * d1)
    const sign = d1;
    const phaseDiff = p1 - p2;
    const residual = Math.abs(a1 - a2);
    let pointCount = 0;
    for (let m = -4; m <= 4; m++) {
      const target = (2 * m + 1) * Math.PI;
      const u = 0.5 + (target - phaseDiff) / (2 * sign * wavenumber);
      if (u >= 0.06 && u <= 0.94) {
        const point = points[pointCount] || (points[pointCount] = {});
        point.u = u;
        point.residualAmplitude = residual;
        pointCount += 1;
      }
    }

    points.length = pointCount;
    points.sort(compareCancellationPoints);
    return points;
  }

  function compareCancellationPoints(a, b) {
    return a.u - b.u;
  }

  /**
   * Samples wave1, wave2, resultant displacement, and envelope across [0, 1].
   * @param {{ amplitude: number, phase: number, direction: number }} sourceA
   * @param {{ amplitude: number, phase: number, direction: number }} sourceB
   * @param {number} time
   * @param {number} [sampleCount]
   * @param {number} [wavenumber]
   * @param {number} [angularFreq]
   * @param {Array<{ u: number, y1: number, y2: number, ySum: number, envelope: number }>} [output]
   * @returns {Array<{ u: number, y1: number, y2: number, ySum: number, envelope: number }>}
   */
  function sampleWaveform(
    sourceA,
    sourceB,
    time,
    sampleCount = 24,
    wavenumber = DEFAULT_WAVENUMBER,
    angularFreq = DEFAULT_ANGULAR_FREQ,
    output = null
  ) {
    const samples = output || [];
    const a1 = sourceA ? sourceA.amplitude : 0;
    const a2 = sourceB ? sourceB.amplitude : 0;
    const d1 = sourceA && sourceA.direction < 0 ? -1 : 1;
    const d2 = sourceB && sourceB.direction < 0 ? -1 : 1;
    const p1 = sourceA ? sourceA.phase || 0 : 0;
    const p2 = sourceB ? sourceB.phase || 0 : 0;
    const opposing = d1 * d2 < 0;

    samples.length = sampleCount;
    for (let i = 0; i < sampleCount; i++) {
      const u = sampleCount > 1 ? i / (sampleCount - 1) : 0.5;
      const xRel = u - 0.5;
      const y1 =
        a1 > 0 ? a1 * Math.sin(d1 * wavenumber * xRel - angularFreq * time + p1) : 0;
      const y2 =
        a2 > 0 ? a2 * Math.sin(d2 * wavenumber * xRel - angularFreq * time + p2) : 0;
      const spatialDiff = opposing ? 2 * d1 * wavenumber * (u - 0.5) + (p1 - p2) : p1 - p2;
      const envSq = a1 * a1 + a2 * a2 + 2 * a1 * a2 * Math.cos(spatialDiff);

      const sample = samples[i] || (samples[i] = {});
      sample.u = u;
      sample.y1 = y1;
      sample.y2 = y2;
      sample.ySum = y1 + y2;
      sample.envelope = Math.sqrt(Math.max(0, envSq));
    }

    return samples;
  }

  Crucible.InterferometerWave = {
    DEFAULT_WAVENUMBER,
    DEFAULT_ANGULAR_FREQ,
    normalizeAngle,
    evaluateWave,
    computeInterferenceMetrics,
    findCancellationPoints,
    sampleWaveform,
  };
})(window);
