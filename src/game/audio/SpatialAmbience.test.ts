import assert from 'node:assert/strict';
import test from 'node:test';
import { SpatialAmbience } from './SpatialAmbience.ts';

function makeFakeAudioParam(initial = 0) {
  const param = {
    value: initial,
    targets: [] as number[],
    setTargetAtTime(v: number) {
      param.value = v;
      param.targets.push(v);
    },
    setValueAtTime(v: number) {
      param.value = v;
    },
    exponentialRampToValueAtTime(v: number) {
      param.value = v;
    },
  };
  return param;
}

function makeFakeAudioContext() {
  let bufferSources = 0;
  let stoppedSources = 0;
  const gains: ReturnType<typeof makeFakeAudioParam>[] = [];
  const panners: { positionX: ReturnType<typeof makeFakeAudioParam>; positionY: ReturnType<typeof makeFakeAudioParam>; positionZ: ReturnType<typeof makeFakeAudioParam> }[] = [];

  const ctx = {
    currentTime: 1.0,
    createBufferSource() {
      bufferSources++;
      return {
        buffer: null,
        loop: false,
        loopStart: 0,
        connect() {},
        start() {},
        stop() {
          stoppedSources++;
        },
      };
    },
    createBiquadFilter() {
      return {
        type: 'bandpass',
        frequency: makeFakeAudioParam(1000),
        Q: makeFakeAudioParam(1),
        connect() {},
      };
    },
    createGain() {
      const g = makeFakeAudioParam(0);
      gains.push(g);
      return { gain: g, connect() {} };
    },
    createPanner() {
      const p = {
        panningModel: 'HRTF',
        distanceModel: 'inverse',
        refDistance: 1,
        maxDistance: 50,
        rolloffFactor: 1,
        positionX: makeFakeAudioParam(0),
        positionY: makeFakeAudioParam(0),
        positionZ: makeFakeAudioParam(0),
        connect() {},
      };
      panners.push(p);
      return p;
    },
  } as unknown as AudioContext;

  const bus = { connect() {} } as unknown as GainNode;
  const noiseBuf = { duration: 2.0 } as unknown as AudioBuffer;

  return {
    ctx,
    bus,
    noiseBuf,
    gains,
    panners,
    getStats: () => ({ bufferSources, stoppedSources }),
  };
}

test('SpatialAmbience allocates fixed 3-voice fire pool plus 1 water voice and silences on pause/mute', () => {
  const fake = makeFakeAudioContext();
  const amb = new SpatialAmbience();
  amb.init(fake.ctx, fake.bus, fake.noiseBuf);

  assert.equal(fake.getStats().bufferSources, 4);

  amb.update({
    playerPos: { x: 0, y: 0, z: -86 },
    zone: 'zone2',
    campfires: [
      { x: 1, y: 0, z: -86 },
      { x: 4, y: 0, z: -86 },
      { x: 7, y: 0, z: -86 },
      { x: 12, y: 0, z: -86 },
    ],
    braziers: [],
    zone2WaterLow: false,
    bossPhase: 0,
    enclosure: 0.6,
    dt: 0.016,
    muted: false,
    paused: false,
  });

  // Active fire voices and cistern water should be audible
  assert.ok(fake.gains[0].value > 0);
  const waterHighGain = fake.gains[3].value;
  assert.ok(waterHighGain > 0);

  // Drained cistern drops water ambience volume
  amb.update({
    playerPos: { x: 0, y: 0, z: -86 },
    zone: 'zone2',
    campfires: [],
    braziers: [],
    zone2WaterLow: true,
    bossPhase: 0,
    enclosure: 0.6,
    dt: 0.016,
    muted: false,
    paused: false,
  });
  assert.ok(fake.gains[3].value < waterHighGain);

  // Pause & mute zero all pooled gains
  amb.setPaused(true);
  for (let i = 0; i < 4; i++) {
    assert.equal(fake.gains[i].value, 0);
  }

  amb.dispose();
  assert.equal(fake.getStats().stoppedSources, 4);
});
