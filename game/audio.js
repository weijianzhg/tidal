import {lightningAt} from './flash.js';

// Circularly overlap the exhaust pulses of a four-cylinder marine diesel.
// Each cylinder has a slightly different pressure and the shaft speed wanders.
function dieselLoop(context) {
  const rate = context.sampleRate, duration = 8;
  const buffer = context.createBuffer(1, rate * duration, rate);
  const data = buffer.getChannelData(0);
  const firing = [1, .87, .96, .81];
  for(let stroke = 0; stroke < duration * 42; stroke++) {
    const phase = Math.PI * 2 * stroke / (duration * 42);
    const jitter = .065 * Math.sin(phase*7) + .022 * Math.sin(phase*17) + .035 * Math.random();
    const start = Math.round((stroke + jitter) * rate / 42);
    const pressure = firing[stroke%4] * (.84 + .28 * Math.random());
    const resonance = (82 + 7 * Math.random()) * 2 * Math.PI / rate;
    let envelope = pressure;
    const decay = Math.exp(-74/rate);
    for(let i = 0; i < .07 * rate; i++) {
      const p = resonance * i;
      const burst = .77 * Math.sin(p) + envelope * (.47 * Math.sin(p * 2.13)
        + .32 * Math.sin(p * 3.38) + .64 * (Math.random() - .5));
      data[(start+i)%data.length] += burst * envelope;
      envelope *= decay;
    }
  }
  return buffer;
}

// Bake short sounds once. Their attacks and tails stay smooth at low frame rates.
function wildlifeSounds(audio, master, air, drops, active) {
  const rate = audio.sampleRate;
  function make(seconds, sample) {
    const buffer = audio.createBuffer(1, Math.ceil(rate * seconds), rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = sample(i / rate, i);
    return buffer;
  }
  const { sin, exp, PI } = Math;
  let phase = 0;
  const gull = make(.62, (t, i) => {
    // A quick rise into a rough, falling cry, with a little air in the voice.
    const pitch = 664 + 435 * (1 - exp(-28*t)) - 910*t*t + 17*sin(59*t) + 23*air[i];
    phase += 2*PI*pitch / rate;
    const voice = sin(phase) + .47*sin(2*phase) + .18*sin(3*phase) + .1*drops[i];
    return voice * sin(PI*t/.62) * (.76 + .12*sin(109*t) + .12*sin(173*t));
  });

  // Separate the air jet from the low, heavy slap and the falling spray.
  function band(hz) {
    let y = 0;
    const k = 1 - exp(-2*PI*hz/rate);
    return x => y += k * (x - y);
  }
  const chest = band(245), breath = band(1340), hiss = band(3550);
  const blow = make(.8, (t, i) => {
    const jet = breath(air[i]) - chest(air[i]);
    return (jet + .37*hiss(air[i])) * (1 - exp(-48*t)) * (1 - t/.8)**1.65;
  });
  const bass = band(140), rumble = band(29), splash = band(1930);
  const landing = make(2.2, (t, i) => {
    const slap = 2.6 * (bass(air[i]) - rumble(air[i])) * (1 - exp(-84*t)) * exp(-6*t);
    const spray = splash(drops[i] + .38*air[i]) * (1 - exp(-14*t)) * exp(-2.1*t);
    return (slap + spray) * (1 - t/2.2);
  });

  let lastFlock = -1, lastWhale = -1;
  function play(buffer, volume, pan, speed) {
    const src = audio.createBufferSource(), mix = audio.createGain(), stereo = audio.createStereoPanner();
    src.buffer = buffer;
    src.playbackRate.value = speed;
    mix.gain.value = volume;
    stereo.pan.value = pan;
    src.connect(mix).connect(stereo).connect(master);
    active.add(src);
    src.onended = () => active.delete(src);
    src.start();
  }
  // Allow one slow frame to cross a cue, but never replay missed encounters.
  const crossed = (last, age, cue) => last < cue && age >= cue && age - cue < .36;
  return ({ gulls = -1, whale = -1, distance = 0, breach = false, visible = 1 }) => {
    const near = 1 / (1 + (distance / 87)**2);
    if (crossed(lastFlock, gulls, 1.8)) play(gull, .022, -.29, .95 + Math.random()*.09);
    if (crossed(lastFlock, gulls, 5.6)) play(gull, .017, .38, 1.09 + Math.random()*.1);
    if (visible && crossed(lastWhale, whale, 1.55)) play(blow, .47*near, 0, 1);
    if (breach && crossed(lastWhale, whale, 5.35)) play(landing, .73*near, 0, 1);
    if (visible && crossed(lastWhale, whale, 9.95)) play(landing, .32*near, 0, 1.38);
    lastFlock = gulls;
    lastWhale = whale;
  };
}

export function createAmbience() {
  let audio, master, motor, winch, howl, thunder, wildlife, enabled = false, muteTimer, slap = 0, lastTime = 0;
  const channels = [];
  const active = new Set();

  function prepare() {
    audio = new AudioContext();
    master = audio.createGain();
    master.gain.value = 0;
    master.connect(audio.destination);

    const rate = audio.sampleRate;
    const noise = audio.createBuffer(1, 8 * rate, rate);
    const spray = audio.createBuffer(1, 8 * rate, rate);
    const shower = audio.createBuffer(1, 8 * rate, rate);
    const rain = shower.getChannelData(0);
    const air = noise.getChannelData(0), drops = spray.getChannelData(0);
    // Overlapping short grains give close splashes an uneven, bubbly attack.
    const decay = Math.exp(-1 / (rate * .032));
    const decayRain = Math.exp(-1 / (rate * .003));
    let fizz = 0, tapping = 0;
    for (let i = 0; i < air.length; ++i) {
      air[i] = 2 * Math.random() - 1;
      fizz *= decay;
      if (Math.random() < 27 / rate) fizz += Math.random();
      drops[i] = air[i] * Math.min(1.5, fizz);
      // Dispersed impacts on the deck over continuous rain on open water.
      tapping *= decayRain;
      if (Math.random() < 230 / rate) tapping += Math.random() ** 2;
      rain[i] = (2 * Math.random() - 1) * Math.min(1.4, .26 + tapping);
    }

    function layer(buffer, pan, low, high) {
      const source = audio.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.playbackRate.value = .84 + Math.random() * .16;
      const bass = audio.createBiquadFilter(), treble = audio.createBiquadFilter();
      bass.type = 'highpass';
      bass.frequency.value = low;
      treble.frequency.value = high;
      bass.Q.value = treble.Q.value = -3;
      const mix = audio.createGain(), stereo = audio.createStereoPanner();
      mix.gain.value = 0;
      stereo.pan.value = pan;
      source.connect(bass).connect(treble).connect(mix).connect(stereo).connect(master);
      source.start(0, Math.random() * buffer.duration);
      return { level: mix.gain, cutoff: treble.frequency, speed: source.playbackRate };
    }
    wildlife = wildlifeSounds(audio, master, air, drops, active);
    motor = layer(dieselLoop(audio), 0, 35, 330);
    motor.speed.value = .59;
    winch=layer(noise,.18,465,1310);
    howl=layer(noise,-.25,335,720);
    thunder=layer(noise,.21,34,148);
    for (const side of [-1, 1]) {
      channels.push({
        side,
        deep: layer(noise, side * .32, 49, 255),
        wash: layer(noise, side * .64, 160, 910),
        foam: layer(spray, side * .85, 480, 3400),
        patter: layer(shower, side * .83, 470, 4200),
        churn: layer(noise, side * .24, 66, 410),
      });
    }
  }

  async function setEnabled(on) {
    if (on && !audio) prepare();
    if (!audio) return;
    clearTimeout(muteTimer);
    enabled = on;
    master.gain.setTargetAtTime(on ? .85 : 0, audio.currentTime, on ? .25 : .04);
    if (on) await audio.resume();
    else muteTimer = setTimeout(() => {
      // Avoid resuming a stale cry or splash when the listener unmutes.
      for (const src of active) src.stop();
      active.clear();
      audio.suspend();
    }, 400);
  }

  function update(time, waves, height, speed = 0, rain = 0, ambient = {}) {
    if (!enabled) return;
    wildlife(ambient);
    slap = Math.max(ambient.impact || 0, slap * Math.exp(-7 * Math.abs(time - lastTime)));
    lastTime = time;
    const now = audio.currentTime, { sin } = Math;
    const gale=Math.min(1,Math.max(0,(waves-1.62)/.36));
    const surge=Math.max(0,(waves-1.98)/.42);
    howl.level.setTargetAtTime(gale*(.06+.103*surge),now,.28);
    howl.cutoff.setTargetAtTime(570+320*surge+62*sin(1.6*time),now,.19);
    // Delay the low rumble in simulation time so it pauses with the trip.
    const rumble=gale*lightningAt(time-1.8,rain);
    thunder.level.setTargetAtTime(3.25*rumble,now,rumble>.04?.045:.86);
    thunder.cutoff.setTargetAtTime(102+630*rumble,now,.14);
    const thrust = Math.min(1, Math.abs(speed) / 12.6);
    const load = Math.pow(thrust,.76);
    const revs = .59 + 1.36 * load + .008 * sin(time*3.17) + .006 * sin(time*5.52);
    motor.speed.setTargetAtTime(revs, now, .16);
    motor.level.setTargetAtTime(ambient.engineOff ? 0 : .047 + .089 * load, now, .12);
    motor.cutoff.setTargetAtTime(330 + 440 * load, now, .21);
    winch.level.setTargetAtTime(ambient.trawl?.active ? .057+.016*sin(time*27) : 0,now,.15);
    winch.cutoff.setTargetAtTime(1100+335*sin(time*4.1),now,.06);
    for (const { side, deep, wash, foam, patter, churn } of channels) {
      const t = time + side * .57;
      const rise = .5 + .27 * sin(.89*t) + .14 * sin(1.42*t) + .09 * sin(2.09*t);
      const crest = Math.min(1.3, Math.max(0, rise + .45 * height)) ** 2;
      const wind = .45 + .55 * waves;
      deep.level.setTargetAtTime((.32 + .18 * rise) * wind, now, .28);
      wash.level.setTargetAtTime((.055 + .11 * crest) * wind, now, .14);
      wash.cutoff.setTargetAtTime(690 + 1370 * crest, now, .18);
      foam.level.setTargetAtTime((.012 + .09 * crest) * wind + .047 * thrust + .087 * slap, now, slap > .1 ? .04 : .1);
      churn.level.setTargetAtTime(.25 * load * (.83 + .17 * rise) + .29 * slap, now, slap > .1 ? .022 : .24);
      patter.level.setTargetAtTime(.15 * rain * (.85 + .15 * rise), now, .25);
    }
  }

  return { setEnabled, update };
}
