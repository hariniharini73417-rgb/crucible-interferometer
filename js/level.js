(function (global) {
  'use strict';

  const Crucible = (global.Crucible = global.Crucible || {});

  const DEFAULT_LEVELS = [
    // =========================================================================
    // LEVEL 1: FOUNDRY INITIATION (Guided Starter Stage)
    // =========================================================================
    {
      id: '01',
      name: 'Foundry Initiation',
      calmMode: true,
      tutorialEnabled: true,
      hint: 'Move to the Wave Splitter and press [E] until opposing ripples cancel (LOCK)',
      timeLimit: null,
      cooling: {
        baselineHeat: 0.16,
        warningThreshold: 0.62,
        criticalThreshold: 0.86,
        channelCoolingRate: 0.0085, // Slow ~118s cooling for beginner-friendly pacing
        warningProgress: 0.62,
        criticalProgress: 0.86,
        penaltyAmount: 0.06,
      },
      bounds: { x: 64, y: 84, width: 832, height: 404 },
      spawn: { x: 168, y: 456 },
      platforms: [
        // Simple open metal floor split by one central molten-slag channel
        { x: 64, y: 456, width: 336, height: 32, oneWay: false, kind: 'deck' },
        { x: 560, y: 456, width: 336, height: 32, oneWay: false, kind: 'deck' },
        // Gentle optional side catwalks for spatial readability
        { x: 112, y: 368, width: 176, height: 16, oneWay: true, kind: 'catwalk' },
        { x: 672, y: 368, width: 176, height: 16, oneWay: true, kind: 'catwalk' },
      ],
      channels: [
        // Single molten-slag channel with two simple opposing ripple sources
        {
          id: 'slag-init',
          x: 400,
          y: 458,
          width: 160,
          height: 28,
          flowDir: 1,
          flowSpeed: 30,
          initialState: 'molten',
          crustDuration: 8,
          linkedNodeId: 'emitter-init',
          isTarget: true,
          coolingHazard: true,
          coolingRateMultiplier: 1.0,
          sourceA: { amplitude: 1.0, phase: 0, direction: 1 },
          sourceB: { amplitude: 0.5, phase: 0, direction: 1 },
          label: 'INITIATION CHANNEL',
        },
      ],
      splitters: [
        // Single movable wave-splitter directly beside the channel
        {
          id: 'wave-splitter-init',
          label: 'INITIATION SPLITTER',
          channelId: 'slag-init',
          initialIndex: 0,
          positions: [
            { x: 308, y: 456, label: 'OUT', phaseOffset: 0, rippleDir: 1, amplitude: 0.5 },
            { x: 342, y: 456, label: 'HALF', phaseOffset: Math.PI / 2, rippleDir: -1, amplitude: 0.85 },
            { x: 376, y: 456, label: 'LOCK', phaseOffset: Math.PI, rippleDir: -1, amplitude: 1.0 },
          ],
        },
      ],
      rings: [
        // Single calm calibration ring driven by the initiation splitter
        {
          id: 'ring-init',
          label: 'INITIATION RING',
          x: 480,
          y: 168,
          radius: 32,
          teeth: 24,
          detents: 3,
          initialStep: 0,
          targetStep: 2,
          splitterId: 'wave-splitter-init',
        },
      ],
      gears: [
        { id: 'gear-init-l', x: 432, y: 174, radius: 15, teeth: 12, material: 'brass', driverId: 'ring-init' },
        { id: 'gear-init-r', x: 528, y: 174, radius: 15, teeth: 12, material: 'iron', driverId: 'ring-init' },
      ],
      couplings: [
        {
          sourceSplitterId: 'wave-splitter-init',
          effects: [{ ringId: 'ring-init', stepDelta: 1 }],
        },
      ],
      walls: [],
      nodes: [
        { id: 'emitter-init', type: 'emitter', x: 184, y: 346, label: 'EMITTER' },
        { id: 'detector-init', type: 'detector', x: 776, y: 346, label: 'DETECTOR' },
      ],
      environment: {
        lavaCascades: [],
        grates: [
          { x: 120, y: 460, width: 128, height: 24 },
          { x: 712, y: 460, width: 128, height: 24 },
        ],
        furnaces: [
          { x: 156, y: -6 },
          { x: 672, y: -6 },
        ],
        sconces: [
          { x: 72, y: 128 },
          { x: 888, y: 128 },
          { x: 72, y: 396 },
          { x: 888, y: 396 },
        ],
      },
    },

    // =========================================================================
    // LEVEL 2: SPLIT-LANE SYNCHRONIZATION (Dual-Lane Coupled Gear Stage)
    // =========================================================================
    {
      id: '02',
      name: 'Split-Lane Synchronization',
      calmMode: false,
      hint: 'Use the Center Coupler or Lane Splitters [E] to align both coupled rings & stabilize both lanes',
      timeLimit: null,
      cooling: {
        baselineHeat: 0.22,
        warningThreshold: 0.55,
        criticalThreshold: 0.8,
        channelCoolingRate: 0.026, // ~38.5s faster cooling progression
        warningProgress: 0.55,
        criticalProgress: 0.8,
        penaltyAmount: 0.09,
      },
      timing: {
        syncHoldDuration: 12.0,
        maxAdjustments: 8,
        syncBeatPeriod: 2.4,
        syncBeatDuty: 0.52,
        syncBeatCoolingRelief: 0.12,
      },
      bounds: { x: 64, y: 84, width: 832, height: 404 },
      spawn: { x: 112, y: 456 },
      platforms: [
        // Lower West Lane deck
        { x: 64, y: 456, width: 176, height: 32, oneWay: false, kind: 'deck' },
        { x: 368, y: 456, width: 528, height: 32, oneWay: false, kind: 'deck' },
        // Center gear-coupler bridge step
        { x: 404, y: 398, width: 152, height: 16, oneWay: true, kind: 'crucible-deck' },
        // Elevated East Lane split deck
        { x: 520, y: 344, width: 64, height: 18, oneWay: true, kind: 'catwalk' },
        { x: 712, y: 344, width: 148, height: 18, oneWay: true, kind: 'catwalk' },
        // Optional West balcony
        { x: 96, y: 344, width: 144, height: 16, oneWay: true, kind: 'catwalk' },
      ],
      channels: [
        // Lane 1: Slow, long-wavelength molten ripples on lower west deck
        {
          id: 'slag-lane-west',
          x: 240,
          y: 458,
          width: 128,
          height: 28,
          flowDir: 1,
          flowSpeed: 32,
          wavenumber: Math.PI * 2.0,
          angularFreq: 3.0,
          initialState: 'molten',
          crustDuration: 7,
          linkedNodeId: 'emitter-lane-w',
          isTarget: true,
          coolingHazard: true,
          coolingRateMultiplier: 0.95,
          sourceA: { amplitude: 1.0, phase: 0, direction: 1 },
          sourceB: { amplitude: 0.85, phase: Math.PI / 2, direction: -1 },
          label: 'WEST LANE',
        },
        // Lane 2: Fast, dense high-frequency ripples on elevated east deck
        {
          id: 'slag-lane-east',
          x: 584,
          y: 344,
          width: 128,
          height: 22,
          flowDir: -1,
          flowSpeed: 54,
          wavenumber: Math.PI * 4.5,
          angularFreq: 6.4,
          initialState: 'molten',
          crustDuration: 7,
          linkedNodeId: 'detector-lane-e',
          isTarget: true,
          coolingHazard: true,
          coolingRateMultiplier: 1.05,
          sourceA: { amplitude: 1.0, phase: 0, direction: -1 },
          sourceB: { amplitude: 0.55, phase: 0, direction: -1 },
          label: 'EAST LANE',
        },
      ],
      splitters: [
        // West Lane splitter (coupled +1 West, +1 East)
        {
          id: 'wave-splitter-west',
          label: 'WEST SPLITTER',
          channelId: 'slag-lane-west',
          initialIndex: 1,
          positions: [
            { x: 182, y: 456, label: 'OUT', phaseOffset: 0, rippleDir: 1, amplitude: 0.55 },
            { x: 204, y: 456, label: 'HALF', phaseOffset: Math.PI / 2, rippleDir: -1, amplitude: 0.85 },
            { x: 226, y: 456, label: 'LOCK', phaseOffset: Math.PI, rippleDir: -1, amplitude: 1.0 },
          ],
        },
        // Central Gear Coupler splitter (coupled -1 West, +1 East)
        {
          id: 'wave-splitter-coupler',
          label: 'GEAR COUPLER',
          channelId: null,
          initialIndex: 0,
          positions: [
            { x: 452, y: 398, label: 'C-1', phaseOffset: 0, rippleDir: -1, amplitude: 1.0 },
            { x: 480, y: 398, label: 'C-2', phaseOffset: Math.PI / 2, rippleDir: 0, amplitude: 1.0 },
            { x: 508, y: 398, label: 'C-3', phaseOffset: Math.PI, rippleDir: 1, amplitude: 1.0 },
          ],
        },
        // East Lane splitter (direct +1 East)
        {
          id: 'wave-splitter-east',
          label: 'EAST SPLITTER',
          channelId: 'slag-lane-east',
          initialIndex: 0,
          positions: [
            { x: 766, y: 344, label: 'OUT', phaseOffset: 0, rippleDir: -1, amplitude: 0.55 },
            { x: 744, y: 344, label: 'HALF', phaseOffset: Math.PI / 2, rippleDir: 1, amplitude: 0.85 },
            { x: 722, y: 344, label: 'LOCK', phaseOffset: Math.PI, rippleDir: 1, amplitude: 1.0 },
          ],
        },
      ],
      rings: [
        {
          id: 'ring-lane-west',
          label: 'WEST LANE RING',
          x: 340,
          y: 168,
          radius: 32,
          teeth: 24,
          detents: 3,
          initialStep: 1,
          targetStep: 2,
          splitterId: 'wave-splitter-west',
        },
        {
          id: 'ring-lane-east',
          label: 'EAST LANE RING',
          x: 620,
          y: 168,
          radius: 32,
          teeth: 24,
          detents: 3,
          initialStep: 0,
          targetStep: 2,
          splitterId: 'wave-splitter-east',
        },
      ],
      gears: [
        { id: 'gear-sl-1', x: 388, y: 174, radius: 15, teeth: 12, material: 'iron', driverId: 'ring-lane-west' },
        { id: 'gear-sl-2', x: 432, y: 178, radius: 22, teeth: 18, material: 'brass', driverId: 'gear-sl-1' },
        { id: 'gear-sl-3', x: 480, y: 178, radius: 24, teeth: 18, material: 'copper', driverId: 'gear-sl-2' },
        { id: 'gear-sl-4', x: 528, y: 178, radius: 22, teeth: 18, material: 'brass', driverId: 'gear-sl-3' },
        { id: 'gear-sl-5', x: 572, y: 174, radius: 15, teeth: 12, material: 'iron', driverId: 'gear-sl-4' },
      ],
      couplings: [
        {
          sourceSplitterId: 'wave-splitter-west',
          effects: [
            { ringId: 'ring-lane-west', stepDelta: 1 },
            { ringId: 'ring-lane-east', stepDelta: 1 },
          ],
        },
        {
          sourceSplitterId: 'wave-splitter-coupler',
          effects: [
            { ringId: 'ring-lane-west', stepDelta: -1 },
            { ringId: 'ring-lane-east', stepDelta: 1 },
          ],
        },
        {
          sourceSplitterId: 'wave-splitter-east',
          effects: [{ ringId: 'ring-lane-east', stepDelta: 1 }],
        },
      ],
      walls: [
        { x: 460, y: 416, width: 40, height: 40, kind: 'machinery' },
      ],
      nodes: [
        { id: 'emitter-lane-w', type: 'emitter', x: 152, y: 322, label: 'WEST NODE' },
        { id: 'detector-lane-e', type: 'detector', x: 822, y: 322, label: 'EAST NODE' },
      ],
      environment: {
        lavaCascades: [{ x: 452, y: 120, width: 56, height: 278 }],
        grates: [
          { x: 100, y: 460, width: 104, height: 24 },
          { x: 540, y: 460, width: 160, height: 24 },
          { x: 756, y: 460, width: 104, height: 24 },
        ],
        furnaces: [
          { x: 156, y: -6 },
          { x: 672, y: -6 },
        ],
        sconces: [
          { x: 72, y: 128 },
          { x: 480, y: 108 },
          { x: 888, y: 128 },
          { x: 72, y: 396 },
          { x: 888, y: 396 },
        ],
      },
    },

    // =========================================================================
    // LEVEL 3: GEARBOUND RESONANCE (Triple-Ring Coupled Ripple Foundry Stage)
    // =========================================================================
    {
      id: '03',
      name: 'Gearbound Resonance',
      calmMode: false,
      hint: 'Coupled gears & ripple conduits shift neighboring rings — lock all 3 slag channels in sync',
      timeLimit: null,
      cooling: {
        baselineHeat: 0.25,
        warningThreshold: 0.52,
        criticalThreshold: 0.78,
        channelCoolingRate: 0.03, // Faster than Level 2 (~33s baseline to seizure)
        warningProgress: 0.52,
        criticalProgress: 0.78,
        penaltyAmount: 0.12,
      },
      timing: {
        syncHoldDuration: 9.5,
        maxAdjustments: 8,
        syncBeatPeriod: 1.9,
        syncBeatDuty: 0.45,
        syncBeatCoolingRelief: 0.1,
      },
      bounds: { x: 64, y: 84, width: 832, height: 404 },
      spawn: { x: 118, y: 456 },
      platforms: [
        { x: 64, y: 456, width: 172, height: 32, oneWay: false, kind: 'deck' },
        { x: 328, y: 456, width: 304, height: 32, oneWay: false, kind: 'deck' },
        { x: 724, y: 456, width: 172, height: 32, oneWay: false, kind: 'deck' },
        { x: 96, y: 372, width: 176, height: 16, oneWay: true, kind: 'catwalk' },
        { x: 688, y: 372, width: 176, height: 16, oneWay: true, kind: 'catwalk' },
        { x: 334, y: 304, width: 100, height: 18, oneWay: true, kind: 'crucible-deck' },
        { x: 526, y: 304, width: 100, height: 18, oneWay: true, kind: 'crucible-deck' },
        { x: 112, y: 228, width: 164, height: 16, oneWay: true, kind: 'catwalk' },
        { x: 684, y: 228, width: 164, height: 16, oneWay: true, kind: 'catwalk' },
      ],
      channels: [
        {
          id: 'slag-west',
          x: 236,
          y: 458,
          width: 92,
          height: 28,
          flowDir: 1,
          flowSpeed: 46,
          wavenumber: Math.PI * 3.2,
          angularFreq: 4.4,
          initialState: 'molten',
          crustDuration: 6,
          linkedNodeId: 'emitter-a',
          isTarget: true,
          coolingHazard: true,
          coolingRateMultiplier: 1.05,
          sourceA: { amplitude: 1.0, phase: 0, direction: 1 },
          sourceB: { amplitude: 0.75, phase: Math.PI / 2, direction: 1 },
          label: 'WEST SLAG LANE',
        },
        {
          id: 'slag-center',
          x: 434,
          y: 305,
          width: 92,
          height: 20,
          flowDir: -1,
          flowSpeed: 40,
          wavenumber: Math.PI * 3.5,
          angularFreq: 4.8,
          initialState: 'molten',
          crustDuration: 6,
          linkedNodeId: 'splitter-a',
          isTarget: true,
          coolingHazard: true,
          coolingRateMultiplier: 1.15,
          sourceA: { amplitude: 1.0, phase: 0, direction: -1 },
          sourceB: { amplitude: 0.85, phase: Math.PI / 2, direction: 1 },
          label: 'RESONANCE CRUCIBLE',
        },
        {
          id: 'slag-east',
          x: 632,
          y: 458,
          width: 92,
          height: 28,
          flowDir: -1,
          flowSpeed: 46,
          wavenumber: Math.PI * 3.2,
          angularFreq: 4.6,
          initialState: 'molten',
          crustDuration: 6,
          linkedNodeId: 'detector-a',
          isTarget: true,
          coolingHazard: true,
          coolingRateMultiplier: 1.08,
          sourceA: { amplitude: 1.0, phase: 0, direction: -1 },
          sourceB: { amplitude: 0.75, phase: Math.PI / 2, direction: -1 },
          label: 'EAST SLAG LANE',
        },
      ],
      splitters: [
        {
          id: 'wave-splitter-west',
          label: 'WEST SPLITTER',
          channelId: 'slag-west',
          initialIndex: 1,
          positions: [
            { x: 158, y: 456, label: 'OUT', phaseOffset: 0, rippleDir: 1, amplitude: 0.5 },
            { x: 180, y: 456, label: 'SURGE', phaseOffset: Math.PI / 2, rippleDir: 1, amplitude: 0.75 },
            { x: 202, y: 456, label: 'NODE', phaseOffset: Math.PI / 2, rippleDir: -1, amplitude: 0.85 },
            { x: 224, y: 456, label: 'LOCK', phaseOffset: Math.PI, rippleDir: -1, amplitude: 1.0 },
          ],
        },
        {
          id: 'wave-splitter-center',
          label: 'CRUCIBLE SPLITTER',
          channelId: 'slag-center',
          initialIndex: 3,
          positions: [
            { x: 344, y: 304, label: 'W-OUT', phaseOffset: 0, rippleDir: -1, amplitude: 0.5 },
            { x: 368, y: 304, label: 'W-ARC', phaseOffset: Math.PI / 2, rippleDir: -1, amplitude: 0.75 },
            { x: 392, y: 304, label: 'LOCK', phaseOffset: Math.PI, rippleDir: 1, amplitude: 1.0 },
            { x: 416, y: 304, label: 'E-ARC', phaseOffset: Math.PI / 2, rippleDir: 1, amplitude: 0.85 },
          ],
        },
        {
          id: 'wave-splitter-east',
          label: 'EAST SPLITTER',
          channelId: 'slag-east',
          initialIndex: 2,
          positions: [
            { x: 736, y: 456, label: 'LOCK', phaseOffset: Math.PI, rippleDir: 1, amplitude: 1.0 },
            { x: 758, y: 456, label: 'NODE', phaseOffset: Math.PI / 2, rippleDir: 1, amplitude: 0.85 },
            { x: 780, y: 456, label: 'HALF', phaseOffset: Math.PI / 2, rippleDir: -1, amplitude: 0.75 },
            { x: 802, y: 456, label: 'OUT', phaseOffset: 0, rippleDir: -1, amplitude: 0.5 },
          ],
        },
        {
          id: 'wave-splitter-coupler',
          label: 'GEARBOUND RELAY',
          channelId: null,
          initialIndex: 0,
          positions: [
            { x: 454, y: 456, label: 'SYNC-A', phaseOffset: 0, rippleDir: -1, amplitude: 0.8 },
            { x: 480, y: 456, label: 'BRIDGE', phaseOffset: Math.PI / 2, rippleDir: 1, amplitude: 0.9 },
            { x: 506, y: 456, label: 'SYNC-B', phaseOffset: Math.PI, rippleDir: 1, amplitude: 1.0 },
          ],
        },
      ],
      rings: [
        {
          id: 'ring-west',
          label: 'WEST RING',
          x: 204,
          y: 164,
          radius: 30,
          teeth: 24,
          detents: 4,
          initialStep: 1,
          targetStep: 3,
          splitterId: 'wave-splitter-west',
        },
        {
          id: 'ring-center',
          label: 'RESONANCE RING',
          x: 480,
          y: 168,
          radius: 34,
          teeth: 24,
          detents: 4,
          initialStep: 3,
          targetStep: 2,
          splitterId: 'wave-splitter-center',
        },
        {
          id: 'ring-east',
          label: 'EAST RING',
          x: 756,
          y: 164,
          radius: 30,
          teeth: 24,
          detents: 4,
          initialStep: 2,
          targetStep: 0,
          splitterId: 'wave-splitter-east',
        },
      ],
      gears: [
        { id: 'gear-wc-1', x: 252, y: 172, radius: 15, teeth: 12, material: 'iron', driverId: 'ring-west' },
        { id: 'gear-wc-2', x: 294, y: 176, radius: 24, teeth: 18, material: 'brass', driverId: 'gear-wc-1' },
        { id: 'gear-wc-3', x: 346, y: 176, radius: 24, teeth: 18, material: 'copper', driverId: 'gear-wc-2' },
        { id: 'gear-wc-4', x: 394, y: 174, radius: 20, teeth: 15, material: 'iron', driverId: 'gear-wc-3' },
        { id: 'gear-wc-5', x: 430, y: 172, radius: 14, teeth: 12, material: 'brass', driverId: 'gear-wc-4' },
        { id: 'gear-ce-1', x: 530, y: 172, radius: 14, teeth: 12, material: 'brass', driverId: 'ring-center' },
        { id: 'gear-ce-2', x: 566, y: 174, radius: 20, teeth: 15, material: 'iron', driverId: 'gear-ce-1' },
        { id: 'gear-ce-3', x: 614, y: 176, radius: 24, teeth: 18, material: 'copper', driverId: 'gear-ce-2' },
        { id: 'gear-ce-4', x: 666, y: 176, radius: 24, teeth: 18, material: 'brass', driverId: 'gear-ce-3' },
        { id: 'gear-ce-5', x: 708, y: 172, radius: 15, teeth: 12, material: 'iron', driverId: 'gear-ce-4' },
        // Vertical differential drive tower meshing center ring down toward coupler relay
        { id: 'gear-diff-1', x: 480, y: 214, radius: 14, teeth: 12, material: 'copper', driverId: 'ring-center' },
        { id: 'gear-diff-2', x: 480, y: 244, radius: 18, teeth: 16, material: 'brass', driverId: 'gear-diff-1' },
        { id: 'gear-diff-3', x: 480, y: 274, radius: 12, teeth: 10, material: 'iron', driverId: 'gear-diff-2' },
      ],
      couplings: [
        {
          sourceSplitterId: 'wave-splitter-west',
          effects: [
            { ringId: 'ring-west', stepDelta: 1 },
            { ringId: 'ring-center', stepDelta: -1 },
          ],
        },
        {
          sourceSplitterId: 'wave-splitter-center',
          effects: [
            { ringId: 'ring-west', stepDelta: -1 },
            { ringId: 'ring-center', stepDelta: 1 },
            { ringId: 'ring-east', stepDelta: -1 },
          ],
        },
        {
          sourceSplitterId: 'wave-splitter-east',
          effects: [
            { ringId: 'ring-center', stepDelta: -1 },
            { ringId: 'ring-east', stepDelta: 1 },
          ],
        },
        {
          sourceSplitterId: 'wave-splitter-coupler',
          effects: [
            { ringId: 'ring-west', stepDelta: 1 },
            { ringId: 'ring-center', stepDelta: 1 },
            { ringId: 'ring-east', stepDelta: 1 },
          ],
        },
      ],
      ripplePaths: [
        {
          id: 'rp-west-to-center',
          label: 'W>C',
          fromChannelId: 'slag-west',
          fromRingId: 'ring-west',
          triggerDir: 1,
          toRingId: 'ring-center',
          stepDelta: 1,
          waypoints: [
            { x: 320, y: 458 },
            { x: 320, y: 348 },
            { x: 446, y: 204 },
            { x: 456, y: 186 },
          ],
        },
        {
          id: 'rp-center-to-west',
          label: 'C>W',
          fromChannelId: 'slag-center',
          fromRingId: 'ring-center',
          triggerDir: -1,
          toRingId: 'ring-west',
          stepDelta: 1,
          waypoints: [
            { x: 434, y: 315 },
            { x: 316, y: 315 },
            { x: 218, y: 192 },
          ],
        },
        {
          id: 'rp-center-to-east',
          label: 'C>E',
          fromChannelId: 'slag-center',
          fromRingId: 'ring-center',
          triggerDir: 1,
          toRingId: 'ring-east',
          stepDelta: -1,
          waypoints: [
            { x: 526, y: 315 },
            { x: 644, y: 315 },
            { x: 742, y: 192 },
          ],
        },
        {
          id: 'rp-east-to-center',
          label: 'E>C',
          fromChannelId: 'slag-east',
          fromRingId: 'ring-east',
          triggerDir: -1,
          toRingId: 'ring-center',
          stepDelta: -1,
          waypoints: [
            { x: 640, y: 458 },
            { x: 640, y: 348 },
            { x: 514, y: 204 },
            { x: 504, y: 186 },
          ],
        },
      ],
      walls: [
        { x: 360, y: 416, width: 40, height: 40, kind: 'machinery' },
        { x: 560, y: 416, width: 40, height: 40, kind: 'machinery' },
      ],
      nodes: [
        { id: 'emitter-a', type: 'emitter', x: 118, y: 350, label: 'EMITTER' },
        { id: 'splitter-a', type: 'splitter', x: 576, y: 282, label: 'CRUCIBLE NODE' },
        { id: 'detector-a', type: 'detector', x: 842, y: 350, label: 'DETECTOR' },
      ],
      environment: {
        lavaCascades: [{ x: 452, y: 120, width: 56, height: 336 }],
        grates: [
          { x: 96, y: 460, width: 104, height: 24 },
          { x: 420, y: 460, width: 120, height: 24 },
          { x: 760, y: 460, width: 104, height: 24 },
        ],
        furnaces: [
          { x: 156, y: -6 },
          { x: 672, y: -6 },
        ],
        sconces: [
          { x: 72, y: 128 },
          { x: 480, y: 108 },
          { x: 888, y: 128 },
          { x: 72, y: 396 },
          { x: 888, y: 396 },
        ],
      },
    },

    // =========================================================================
    // LEVEL 4: HARMONIC CASCADE (Elevated Triple-Channel Foundry Stage)
    // =========================================================================
    {
      id: '04',
      name: 'Harmonic Cascade',
      calmMode: false,
      hint: 'Each splitter shifts an adjacent ring — align all three elevated cascade channels',
      timeLimit: null,
      cooling: {
        baselineHeat: 0.24,
        warningThreshold: 0.55,
        criticalThreshold: 0.8,
        channelCoolingRate: 0.025,
        warningProgress: 0.55,
        criticalProgress: 0.8,
        penaltyAmount: 0.09,
      },
      timing: {
        syncHoldDuration: 14.0,
        maxAdjustments: 10,
        syncBeatPeriod: 2.0,
        syncBeatDuty: 0.5,
        syncBeatCoolingRelief: 0.12,
      },
      bounds: { x: 64, y: 84, width: 832, height: 404 },
      spawn: { x: 112, y: 456 },
      platforms: [
        { x: 64, y: 456, width: 832, height: 32, oneWay: false, kind: 'deck' },
        { x: 84, y: 376, width: 100, height: 16, oneWay: true, kind: 'catwalk' },
        { x: 280, y: 376, width: 56, height: 16, oneWay: true, kind: 'catwalk' },
        { x: 356, y: 312, width: 76, height: 18, oneWay: true, kind: 'crucible-deck' },
        { x: 528, y: 312, width: 76, height: 18, oneWay: true, kind: 'crucible-deck' },
        { x: 624, y: 376, width: 56, height: 16, oneWay: true, kind: 'catwalk' },
        { x: 776, y: 376, width: 100, height: 16, oneWay: true, kind: 'catwalk' },
      ],
      channels: [
        {
          id: 'slag-h-west',
          x: 184,
          y: 376,
          width: 96,
          height: 20,
          flowDir: 1,
          flowSpeed: 40,
          wavenumber: Math.PI * 3.5,
          angularFreq: 4.8,
          initialState: 'molten',
          isTarget: true,
          coolingHazard: true,
          coolingRateMultiplier: 0.95,
          sourceA: { amplitude: 1.0, phase: 0, direction: 1 },
          sourceB: { amplitude: 0.85, phase: Math.PI / 2, direction: -1 },
          label: 'WEST CASCADE',
        },
        {
          id: 'slag-h-center',
          x: 432,
          y: 312,
          width: 96,
          height: 20,
          flowDir: -1,
          flowSpeed: 36,
          wavenumber: Math.PI * 2.5,
          angularFreq: 3.6,
          initialState: 'molten',
          isTarget: true,
          coolingHazard: true,
          coolingRateMultiplier: 1.0,
          sourceA: { amplitude: 1.0, phase: 0, direction: -1 },
          sourceB: { amplitude: 0.6, phase: 0, direction: -1 },
          label: 'CENTER CASCADE',
        },
        {
          id: 'slag-h-east',
          x: 680,
          y: 376,
          width: 96,
          height: 20,
          flowDir: -1,
          flowSpeed: 52,
          wavenumber: Math.PI * 5.0,
          angularFreq: 6.2,
          initialState: 'molten',
          isTarget: true,
          coolingHazard: true,
          coolingRateMultiplier: 1.05,
          sourceA: { amplitude: 1.0, phase: 0, direction: -1 },
          sourceB: { amplitude: 0.6, phase: 0, direction: -1 },
          label: 'EAST CASCADE',
        },
      ],
      splitters: [
        {
          id: 'wave-splitter-h-west',
          label: 'WEST SPLITTER',
          channelId: 'slag-h-west',
          initialIndex: 1,
          positions: [
            { x: 112, y: 376, label: 'OUT', phaseOffset: 0, rippleDir: 1, amplitude: 0.55 },
            { x: 136, y: 376, label: 'HALF', phaseOffset: Math.PI / 2, rippleDir: -1, amplitude: 0.85 },
            { x: 160, y: 376, label: 'LOCK', phaseOffset: Math.PI, rippleDir: -1, amplitude: 1.0 },
          ],
        },
        {
          id: 'wave-splitter-h-center',
          label: 'CENTER SPLITTER',
          channelId: 'slag-h-center',
          initialIndex: 0,
          positions: [
            { x: 372, y: 312, label: 'OUT', phaseOffset: 0, rippleDir: -1, amplitude: 0.6 },
            { x: 392, y: 312, label: 'HALF', phaseOffset: Math.PI / 2, rippleDir: 1, amplitude: 0.85 },
            { x: 412, y: 312, label: 'LOCK', phaseOffset: Math.PI, rippleDir: 1, amplitude: 1.0 },
          ],
        },
        {
          id: 'wave-splitter-h-east',
          label: 'EAST SPLITTER',
          channelId: 'slag-h-east',
          initialIndex: 2,
          positions: [
            { x: 800, y: 376, label: 'LOCK', phaseOffset: Math.PI, rippleDir: 1, amplitude: 1.0 },
            { x: 824, y: 376, label: 'HALF', phaseOffset: Math.PI / 2, rippleDir: 1, amplitude: 0.85 },
            { x: 848, y: 376, label: 'OUT', phaseOffset: 0, rippleDir: -1, amplitude: 0.6 },
          ],
        },
      ],
      rings: [
        {
          id: 'ring-h-west',
          label: 'WEST RING',
          x: 204,
          y: 164,
          radius: 30,
          teeth: 24,
          detents: 3,
          initialStep: 1,
          targetStep: 2,
          splitterId: 'wave-splitter-h-west',
        },
        {
          id: 'ring-h-center',
          label: 'CENTER RING',
          x: 480,
          y: 168,
          radius: 34,
          teeth: 24,
          detents: 3,
          initialStep: 0,
          targetStep: 2,
          splitterId: 'wave-splitter-h-center',
        },
        {
          id: 'ring-h-east',
          label: 'EAST RING',
          x: 756,
          y: 164,
          radius: 30,
          teeth: 24,
          detents: 3,
          initialStep: 2,
          targetStep: 0,
          splitterId: 'wave-splitter-h-east',
        },
      ],
      gears: [
        { id: 'gear-h-1', x: 252, y: 172, radius: 15, teeth: 12, material: 'iron', driverId: 'ring-h-west' },
        { id: 'gear-h-2', x: 294, y: 176, radius: 24, teeth: 18, material: 'brass', driverId: 'gear-h-1' },
        { id: 'gear-h-3', x: 346, y: 176, radius: 24, teeth: 18, material: 'copper', driverId: 'gear-h-2' },
        { id: 'gear-h-4', x: 394, y: 174, radius: 20, teeth: 15, material: 'iron', driverId: 'gear-h-3' },
        { id: 'gear-h-5', x: 430, y: 172, radius: 14, teeth: 12, material: 'brass', driverId: 'gear-h-4' },
        { id: 'gear-h-6', x: 530, y: 172, radius: 14, teeth: 12, material: 'brass', driverId: 'ring-h-center' },
        { id: 'gear-h-7', x: 566, y: 174, radius: 20, teeth: 15, material: 'iron', driverId: 'gear-h-6' },
        { id: 'gear-h-8', x: 614, y: 176, radius: 24, teeth: 18, material: 'copper', driverId: 'gear-h-7' },
        { id: 'gear-h-9', x: 666, y: 176, radius: 24, teeth: 18, material: 'brass', driverId: 'gear-h-8' },
        { id: 'gear-h-10', x: 708, y: 172, radius: 15, teeth: 12, material: 'iron', driverId: 'ring-h-east' },
      ],
      couplings: [
        {
          sourceSplitterId: 'wave-splitter-h-west',
          effects: [
            { ringId: 'ring-h-west', stepDelta: 1 },
            { ringId: 'ring-h-center', stepDelta: 1 },
          ],
        },
        {
          sourceSplitterId: 'wave-splitter-h-center',
          effects: [
            { ringId: 'ring-h-center', stepDelta: 1 },
            { ringId: 'ring-h-east', stepDelta: -1 },
          ],
        },
        {
          sourceSplitterId: 'wave-splitter-h-east',
          effects: [
            { ringId: 'ring-h-west', stepDelta: -1 },
            { ringId: 'ring-h-east', stepDelta: 1 },
          ],
        },
      ],
      walls: [
        { x: 460, y: 416, width: 40, height: 40, kind: 'machinery' },
      ],
      nodes: [
        { id: 'emitter-h-w', type: 'emitter', x: 108, y: 434, label: 'EMITTER' },
        { id: 'detector-h-e', type: 'detector', x: 852, y: 434, label: 'DETECTOR' },
      ],
      environment: {
        lavaCascades: [
          { x: 204, y: 120, width: 44, height: 256 },
          { x: 712, y: 120, width: 44, height: 256 },
        ],
        grates: [
          { x: 140, y: 460, width: 140, height: 24 },
          { x: 680, y: 460, width: 140, height: 24 },
        ],
        furnaces: [
          { x: 156, y: -6 },
          { x: 672, y: -6 },
        ],
        sconces: [
          { x: 72, y: 128 },
          { x: 480, y: 108 },
          { x: 888, y: 128 },
          { x: 72, y: 396 },
          { x: 888, y: 396 },
        ],
      },
    },

    // =========================================================================
    // LEVEL 5: CRUCIBLE RESONANCE CORE (Grand Finale Three-Tier Stage)
    // =========================================================================
    {
      id: '05',
      name: 'Crucible Resonance Core',
      calmMode: false,
      hint: 'Master the full coupled resonance core across all three tiers before critical cooling',
      timeLimit: null,
      cooling: {
        baselineHeat: 0.25,
        warningThreshold: 0.54,
        criticalThreshold: 0.78,
        channelCoolingRate: 0.028,
        warningProgress: 0.54,
        criticalProgress: 0.78,
        penaltyAmount: 0.1,
      },
      timing: {
        syncHoldDuration: 12.0,
        maxAdjustments: 10,
        syncBeatPeriod: 1.8,
        syncBeatDuty: 0.5,
        syncBeatCoolingRelief: 0.12,
      },
      bounds: { x: 64, y: 84, width: 832, height: 404 },
      spawn: { x: 112, y: 456 },
      platforms: [
        { x: 64, y: 456, width: 176, height: 32, oneWay: false, kind: 'deck' },
        { x: 352, y: 456, width: 544, height: 32, oneWay: false, kind: 'deck' },
        { x: 384, y: 372, width: 96, height: 16, oneWay: true, kind: 'catwalk' },
        { x: 560, y: 372, width: 72, height: 16, oneWay: true, kind: 'catwalk' },
        { x: 744, y: 372, width: 132, height: 16, oneWay: true, kind: 'catwalk' },
        { x: 344, y: 288, width: 84, height: 18, oneWay: true, kind: 'crucible-deck' },
        { x: 532, y: 288, width: 84, height: 18, oneWay: true, kind: 'crucible-deck' },
      ],
      channels: [
        {
          id: 'slag-core-west',
          x: 240,
          y: 458,
          width: 112,
          height: 28,
          flowDir: 1,
          flowSpeed: 44,
          wavenumber: Math.PI * 2.5,
          angularFreq: 3.4,
          initialState: 'molten',
          isTarget: true,
          coolingHazard: true,
          coolingRateMultiplier: 0.95,
          sourceA: { amplitude: 1.0, phase: 0, direction: 1 },
          sourceB: { amplitude: 0.55, phase: 0, direction: 1 },
          label: 'CORE WEST',
        },
        {
          id: 'slag-core-center',
          x: 428,
          y: 288,
          width: 104,
          height: 20,
          flowDir: -1,
          flowSpeed: 48,
          wavenumber: Math.PI * 4.0,
          angularFreq: 5.2,
          initialState: 'molten',
          isTarget: true,
          coolingHazard: true,
          coolingRateMultiplier: 1.0,
          sourceA: { amplitude: 1.0, phase: 0, direction: -1 },
          sourceB: { amplitude: 0.6, phase: 0, direction: -1 },
          label: 'CORE ZENITH',
        },
        {
          id: 'slag-core-east',
          x: 632,
          y: 372,
          width: 112,
          height: 20,
          flowDir: -1,
          flowSpeed: 56,
          wavenumber: Math.PI * 5.0,
          angularFreq: 6.5,
          initialState: 'molten',
          isTarget: true,
          coolingHazard: true,
          coolingRateMultiplier: 1.05,
          sourceA: { amplitude: 1.0, phase: 0, direction: -1 },
          sourceB: { amplitude: 0.85, phase: Math.PI / 2, direction: 1 },
          label: 'CORE EAST',
        },
      ],
      splitters: [
        {
          id: 'wave-splitter-core-w',
          label: 'WEST CORE SPLITTER',
          channelId: 'slag-core-west',
          initialIndex: 2,
          positions: [
            { x: 176, y: 456, label: 'OUT', phaseOffset: 0, rippleDir: 1, amplitude: 0.55 },
            { x: 200, y: 456, label: 'LOCK', phaseOffset: Math.PI, rippleDir: -1, amplitude: 1.0 },
            { x: 224, y: 456, label: 'HALF', phaseOffset: Math.PI / 2, rippleDir: -1, amplitude: 0.85 },
          ],
        },
        {
          id: 'wave-splitter-core-c',
          label: 'ZENITH SPLITTER',
          channelId: 'slag-core-center',
          initialIndex: 0,
          positions: [
            { x: 362, y: 288, label: 'OUT', phaseOffset: 0, rippleDir: -1, amplitude: 0.6 },
            { x: 386, y: 288, label: 'HALF', phaseOffset: Math.PI / 2, rippleDir: 1, amplitude: 0.85 },
            { x: 410, y: 288, label: 'LOCK', phaseOffset: Math.PI, rippleDir: 1, amplitude: 1.0 },
          ],
        },
        {
          id: 'wave-splitter-core-e',
          label: 'EAST CORE SPLITTER',
          channelId: 'slag-core-east',
          initialIndex: 1,
          positions: [
            { x: 764, y: 372, label: 'LOCK', phaseOffset: Math.PI, rippleDir: 1, amplitude: 1.0 },
            { x: 792, y: 372, label: 'HALF', phaseOffset: Math.PI / 2, rippleDir: 1, amplitude: 0.85 },
            { x: 820, y: 372, label: 'OUT', phaseOffset: 0, rippleDir: -1, amplitude: 0.6 },
          ],
        },
      ],
      rings: [
        {
          id: 'ring-core-w',
          label: 'WEST RING',
          x: 204,
          y: 164,
          radius: 30,
          teeth: 24,
          detents: 3,
          initialStep: 2,
          targetStep: 1,
          splitterId: 'wave-splitter-core-w',
        },
        {
          id: 'ring-core-c',
          label: 'CORE RING',
          x: 480,
          y: 168,
          radius: 34,
          teeth: 24,
          detents: 3,
          initialStep: 0,
          targetStep: 2,
          splitterId: 'wave-splitter-core-c',
        },
        {
          id: 'ring-core-e',
          label: 'EAST RING',
          x: 756,
          y: 164,
          radius: 30,
          teeth: 24,
          detents: 3,
          initialStep: 1,
          targetStep: 0,
          splitterId: 'wave-splitter-core-e',
        },
      ],
      gears: [
        { id: 'gear-c-1', x: 252, y: 172, radius: 15, teeth: 12, material: 'iron', driverId: 'ring-core-w' },
        { id: 'gear-c-2', x: 294, y: 176, radius: 24, teeth: 18, material: 'brass', driverId: 'gear-c-1' },
        { id: 'gear-c-3', x: 346, y: 176, radius: 24, teeth: 18, material: 'copper', driverId: 'gear-c-2' },
        { id: 'gear-c-4', x: 394, y: 174, radius: 20, teeth: 15, material: 'iron', driverId: 'gear-c-3' },
        { id: 'gear-c-5', x: 430, y: 172, radius: 14, teeth: 12, material: 'brass', driverId: 'gear-c-4' },
        { id: 'gear-c-6', x: 530, y: 172, radius: 14, teeth: 12, material: 'brass', driverId: 'ring-core-c' },
        { id: 'gear-c-7', x: 566, y: 174, radius: 20, teeth: 15, material: 'iron', driverId: 'gear-c-6' },
        { id: 'gear-c-8', x: 614, y: 176, radius: 24, teeth: 18, material: 'copper', driverId: 'gear-c-7' },
        { id: 'gear-c-9', x: 666, y: 176, radius: 24, teeth: 18, material: 'brass', driverId: 'gear-c-8' },
        { id: 'gear-c-10', x: 708, y: 172, radius: 15, teeth: 12, material: 'iron', driverId: 'ring-core-e' },
      ],
      couplings: [
        {
          sourceSplitterId: 'wave-splitter-core-w',
          effects: [
            { ringId: 'ring-core-w', stepDelta: 1 },
            { ringId: 'ring-core-c', stepDelta: -1 },
          ],
        },
        {
          sourceSplitterId: 'wave-splitter-core-c',
          effects: [
            { ringId: 'ring-core-w', stepDelta: -1 },
            { ringId: 'ring-core-c', stepDelta: 1 },
            { ringId: 'ring-core-e', stepDelta: -1 },
          ],
        },
        {
          sourceSplitterId: 'wave-splitter-core-e',
          effects: [
            { ringId: 'ring-core-c', stepDelta: -1 },
            { ringId: 'ring-core-e', stepDelta: 1 },
          ],
        },
      ],
      walls: [
        { x: 500, y: 416, width: 40, height: 40, kind: 'machinery' },
      ],
      nodes: [
        { id: 'emitter-core', type: 'emitter', x: 112, y: 434, label: 'CORE EMIT' },
        { id: 'detector-core', type: 'detector', x: 848, y: 434, label: 'CORE DET' },
      ],
      environment: {
        lavaCascades: [{ x: 456, y: 120, width: 48, height: 168 }],
        grates: [
          { x: 110, y: 460, width: 96, height: 24 },
          { x: 420, y: 460, width: 120, height: 24 },
          { x: 720, y: 460, width: 120, height: 24 },
        ],
        furnaces: [
          { x: 156, y: -6 },
          { x: 672, y: -6 },
        ],
        sconces: [
          { x: 72, y: 128 },
          { x: 480, y: 108 },
          { x: 888, y: 128 },
          { x: 72, y: 396 },
          { x: 888, y: 396 },
        ],
      },
    },
  ];

  class LevelManager {
    constructor(levels = DEFAULT_LEVELS) {
      this.levels = levels.map((level) => this._cloneLevel(level));
      this.currentIndex = 0;
    }

    loadLevel(index) {
      if (index < 0 || index >= this.levels.length) {
        return null;
      }
      this.currentIndex = index;
      return this.getCurrentLevel();
    }

    nextLevel() {
      if (this.currentIndex + 1 >= this.levels.length) {
        return null;
      }
      this.currentIndex += 1;
      return this.getCurrentLevel();
    }

    hasNextLevel() {
      return this.currentIndex + 1 < this.levels.length;
    }

    getCurrentLevel() {
      return this.levels[this.currentIndex] || null;
    }

    resetCurrentLevel() {
      return this.getCurrentLevel();
    }

    getLevelCount() {
      return this.levels.length;
    }

    getLevelsSummary() {
      return this.levels.map((lvl, index) => ({
        index,
        id: lvl.id,
        name: lvl.name,
      }));
    }

    _cloneLevel(level) {
      const env = level.environment || {};
      return {
        id: level.id,
        name: level.name,
        calmMode: Boolean(level.calmMode),
        tutorialEnabled: Boolean(level.tutorialEnabled),
        hint: level.hint || null,
        timeLimit: typeof level.timeLimit === 'number' ? level.timeLimit : null,
        cooling: level.cooling ? { ...level.cooling } : null,
        timing: level.timing ? { ...level.timing } : null,
        bounds: { ...level.bounds },
        spawn: { ...level.spawn },
        platforms: (level.platforms || []).map((p) => ({ ...p })),
        channels: (level.channels || []).map((c) => ({
          ...c,
          sourceA: c.sourceA ? { ...c.sourceA } : undefined,
          sourceB: c.sourceB ? { ...c.sourceB } : undefined,
        })),
        splitters: (level.splitters || []).map((s) => ({
          ...s,
          positions: (s.positions || []).map((pos) => ({ ...pos })),
        })),
        rings: (level.rings || []).map((r) => ({ ...r })),
        gears: (level.gears || []).map((g) => ({ ...g })),
        couplings: (level.couplings || []).map((c) => ({
          ...c,
          requires: (c.requires || []).map((r) => ({ ...r })),
          effects: (c.effects || []).map((e) => ({ ...e })),
        })),
        ripplePaths: (level.ripplePaths || []).map((rp) => ({
          ...rp,
          waypoints: (rp.waypoints || []).map((pt) => ({ ...pt })),
        })),
        walls: (level.walls || []).map((w) => ({ ...w })),
        nodes: (level.nodes || []).map((n) => ({ ...n })),
        environment: {
          lavaCascades: (env.lavaCascades || []).map((c) => ({ ...c })),
          grates: (env.grates || []).map((g) => ({ ...g })),
          furnaces: (env.furnaces || []).map((f) => ({ ...f })),
          sconces: (env.sconces || []).map((s) => ({ ...s })),
        },
      };
    }
  }

  Crucible.LevelManager = LevelManager;
})(window);
