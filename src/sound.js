export function createAudio() {
  let context, master, engine, engineGain, filter;
  let muted = false;
  let beat = 0;
  let nextBeat = 0;
  const notes = [52, null, 55, 59, 57, null, 55, null, 50, null, 55, 57, 59, 57, 55, null];
  function tone(note, duration, volume, time = context.currentTime, type = 'sine') {
    const voice = context.createOscillator();
    const envelope = context.createGain();
    voice.type = type;
    voice.frequency.value = 440 * 2 ** ((note - 69) / 12);
    envelope.gain.setValueAtTime(.001, time);
    envelope.gain.exponentialRampToValueAtTime(volume, time + .024);
    envelope.gain.exponentialRampToValueAtTime(.001, time + duration);
    voice.connect(envelope).connect(master);
    voice.start(time); voice.stop(time + duration + .015);
  }
  return {
    start() {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      if (!context) {
        context = new Audio();
        master = context.createGain(); master.gain.value = muted ? 0 : .48; master.connect(context.destination);
        engine = context.createOscillator(); engine.type = 'sawtooth';
        filter = context.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 140;
        engineGain = context.createGain(); engineGain.gain.value = 0;
        engine.connect(filter).connect(engineGain).connect(master); engine.start();
      }
      if (context.state === 'suspended') context.resume().catch(() => {});
    },
    mute(value) {
      muted = value;
      if (master) master.gain.setTargetAtTime(value ? 0 : .48, context.currentTime, .03);
    },
    cue(kind) {
      if (!context || muted) return;
      const now = context.currentTime;
      if (kind === 'success') {
        [67, 71, 74].forEach((note, i) => tone(note,.30,.13,now + i * .085,'triangle'));
      } else if (kind === 'collision') {
        tone(27,.18,.16,now,'triangle');
      } else if (kind === 'pursuit') {
        tone(52,.40,.16,now,'triangle'); tone(49,.47,.19,now + .13,'sawtooth');
      } else {
        tone(65,.12,.08,now,'triangle');
      }
    },
    update(active, driving, speed, night) {
      if (!context) return;
      const now = context.currentTime;
      engine.frequency.setTargetAtTime(35 + Math.abs(speed) * 4.1, now, .08);
      filter.frequency.setTargetAtTime(95 + Math.abs(speed) * 11, now, .1);
      engineGain.gain.setTargetAtTime(active && driving ? .038 + Math.abs(speed) * .002 : 0, now, .08);
      if (!active || muted) { nextBeat = now + .15; return; }
      if (now + .08 < nextBeat) return;
      const when = Math.max(nextBeat, now);
      const note = notes[beat % notes.length];
      if (note !== null) tone(note + (night ? -5 : 12),.42,.034,when,'triangle');
      if (beat % 4 === 0) tone((beat % 16 < 8 ? 40 : 38) - (night ? 5 : 0),.70,.042,when);
      nextBeat = when + (night ? .23 : .29);
      beat++;
    },
  };
}
