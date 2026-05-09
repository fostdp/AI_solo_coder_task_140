const INSTRUMENTS = {
  piano: {
    name: '钢琴',
    type: 'triangle',
    attack: 0.005,
    decay: 0.3,
    sustain: 0.2,
    release: 0.5,
    volume: 0.35,
    harmonics: [1, 0.5, 0.25, 0.125]
  },
  violin: {
    name: '小提琴',
    type: 'sawtooth',
    attack: 0.05,
    decay: 0.1,
    sustain: 0.4,
    release: 0.3,
    volume: 0.25,
    harmonics: [1, 0.8, 0.6, 0.4, 0.2],
    vibrato: true,
    vibratoRate: 5,
    vibratoDepth: 0.02
  },
  trumpet: {
    name: '小号',
    type: 'square',
    attack: 0.02,
    decay: 0.15,
    sustain: 0.35,
    release: 0.2,
    volume: 0.3,
    harmonics: [1, 0.9, 0.7, 0.5],
    filter: true,
    filterFreq: 2000,
    filterQ: 1
  },
  flute: {
    name: '长笛',
    type: 'sine',
    attack: 0.08,
    decay: 0.2,
    sustain: 0.3,
    release: 0.4,
    volume: 0.28,
    harmonics: [1, 0.4, 0.2],
    breathNoise: true
  },
  organ: {
    name: '管风琴',
    type: 'sawtooth',
    attack: 0.01,
    decay: 0.05,
    sustain: 0.5,
    release: 0.8,
    volume: 0.3,
    harmonics: [1, 1, 1, 0.8, 0.6, 0.4]
  },
  bass: {
    name: '贝斯',
    type: 'sine',
    attack: 0.01,
    decay: 0.2,
    sustain: 0.3,
    release: 0.6,
    volume: 0.4,
    harmonics: [1, 0.3, 0.1]
  }
};

class AudioSynthesizer {
  constructor() {
    this.audioContext = null;
    this.isPlaying = false;
    this.isPaused = false;
    this.currentSong = null;
    this.tempoMultiplier = 1;
    this.startTime = 0;
    this.pausedAt = 0;
    this.totalBeats = 0;
    this.noteStartTimes = [];
    this.animationFrame = null;
    this.currentInstrument = 'piano';
    this.masterGain = null;
    this.onPositionUpdate = null;
    this.onSongEnd = null;
  }

  static getInstruments() {
    return Object.keys(INSTRUMENTS).map(key => ({
      id: key,
      name: INSTRUMENTS[key].name
    }));
  }

  setInstrument(instrumentId) {
    if (INSTRUMENTS[instrumentId]) {
      this.currentInstrument = instrumentId;
    }
  }

  getInstrument() {
    return this.currentInstrument;
  }

  init() {
    if (!this.audioContext) {
      this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
      this.masterGain = this.audioContext.createGain();
      this.masterGain.gain.value = 0.8;
      this.masterGain.connect(this.audioContext.destination);
    }
    if (this.audioContext.state === 'suspended') {
      this.audioContext.resume();
    }
  }

  noteToFrequency(note) {
    const noteMap = {
      'C': 0, 'C#': 1, 'Db': 1,
      'D': 2, 'D#': 3, 'Eb': 3,
      'E': 4,
      'F': 5, 'F#': 6, 'Gb': 6,
      'G': 7, 'G#': 8, 'Ab': 8,
      'A': 9, 'A#': 10, 'Bb': 10,
      'B': 11
    };

    const match = note.match(/^([A-G][#b]?)(\d)$/);
    if (!match) return 440;

    const noteName = match[1];
    const octave = parseInt(match[2]);
    const semitone = noteMap[noteName];

    const A4 = 440;
    const A4Octave = 4;
    const A4Semitone = 9;
    const semitonesFromA4 = (octave - A4Octave) * 12 + (semitone - A4Semitone);

    return A4 * Math.pow(2, semitonesFromA4 / 12);
  }

  createInstrumentVoice(frequency, startTime, duration, instrumentId = this.currentInstrument) {
    const instrument = INSTRUMENTS[instrumentId] || INSTRUMENTS.piano;
    const ctx = this.audioContext;
    const voices = [];

    instrument.harmonics.forEach((level, index) => {
      if (level <= 0) return;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = instrument.type;
      osc.frequency.value = frequency * (index + 1);

      const attack = instrument.attack;
      const decay = instrument.decay;
      const sustain = instrument.sustain * level * instrument.volume;
      const release = instrument.release;

      gain.gain.setValueAtTime(0, startTime);
      gain.gain.linearRampToValueAtTime(sustain * instrument.volume, startTime + attack);
      
      if (decay > 0) {
        gain.gain.linearRampToValueAtTime(sustain * 0.7 * instrument.volume, startTime + attack + decay);
      }

      const endTime = startTime + duration;
      gain.gain.setValueAtTime(gain.gain.value, endTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, endTime + release);

      osc.connect(gain);
      gain.connect(this.masterGain);

      osc.start(startTime);
      osc.stop(endTime + release + 0.1);

      if (instrument.vibrato) {
        const vibratoOsc = ctx.createOscillator();
        const vibratoGain = ctx.createGain();
        vibratoOsc.type = 'sine';
        vibratoOsc.frequency.value = instrument.vibratoRate;
        vibratoGain.gain.value = frequency * instrument.vibratoDepth;
        vibratoOsc.connect(vibratoGain);
        vibratoGain.connect(osc.frequency);
        vibratoOsc.start(startTime);
        vibratoOsc.stop(endTime + release + 0.1);
      }

      voices.push({ osc, gain });
    });

    if (instrument.filter) {
      voices.forEach(voice => {
        voice.gain.disconnect();
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = instrument.filterFreq;
        filter.Q.value = instrument.filterQ;
        voice.gain.connect(filter);
        filter.connect(this.masterGain);
      });
    }

    if (instrument.breathNoise) {
      const bufferSize = ctx.sampleRate * duration;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = (Math.random() * 2 - 1) * 0.1;
      }
      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = noiseBuffer;
      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.05 * instrument.volume, startTime);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'highpass';
      noiseFilter.frequency.value = frequency * 2;
      noiseSource.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(this.masterGain);
      noiseSource.start(startTime);
    }

    return voices;
  }

  playNote(frequency, duration, instrumentId) {
    this.init();
    const now = this.audioContext.currentTime;
    return this.createInstrumentVoice(frequency, now, duration, instrumentId);
  }

  playNoteByPitch(pitch, duration, instrumentId) {
    const frequency = this.noteToFrequency(pitch);
    return this.playNote(frequency, duration, instrumentId);
  }

  setTempoMultiplier(multiplier) {
    this.tempoMultiplier = multiplier;
  }

  getBeatDuration() {
    if (!this.currentSong) return 0.5;
    return 60 / (this.currentSong.tempo * this.tempoMultiplier);
  }

  calculateNoteStartTimes() {
    this.noteStartTimes = [];
    this.totalBeats = 0;
    let elapsedBeats = 0;

    for (let i = 0; i < this.currentSong.notes.length; i++) {
      this.noteStartTimes.push(elapsedBeats);
      elapsedBeats += this.currentSong.notes[i].duration;
    }
    this.totalBeats = elapsedBeats;
  }

  playSong(song) {
    this.init();
    this.currentSong = song;
    this.calculateNoteStartTimes();
    this.isPlaying = true;
    this.isPaused = false;
    this.pausedAt = 0;
    this.startTime = this.audioContext.currentTime;

    this.scheduleAllNotes();
    this.startAnimationLoop();
  }

  scheduleAllNotes() {
    const beatDuration = this.getBeatDuration();
    const now = this.audioContext.currentTime;
    const offset = this.pausedAt;
    const instrument = this.currentSong.instrument || this.currentInstrument;

    for (let i = 0; i < this.currentSong.notes.length; i++) {
      const note = this.currentSong.notes[i];
      const noteStartTime = this.noteStartTimes[i] * beatDuration;
      
      if (noteStartTime >= offset) {
        const scheduleTime = now + (noteStartTime - offset);
        const noteDuration = note.duration * beatDuration;
        const frequency = this.noteToFrequency(note.pitch);
        this.createInstrumentVoice(frequency, scheduleTime, noteDuration * 0.9, instrument);
      }
    }
  }

  getCurrentNoteIndex() {
    if (!this.isPlaying || !this.currentSong) return -1;

    const beatDuration = this.getBeatDuration();
    const currentTime = this.audioContext.currentTime;
    const elapsedTime = currentTime - this.startTime + this.pausedAt;
    const elapsedBeats = elapsedTime / beatDuration;

    for (let i = this.noteStartTimes.length - 1; i >= 0; i--) {
      if (elapsedBeats >= this.noteStartTimes[i]) {
        return i;
      }
    }
    return -1;
  }

  startAnimationLoop() {
    if (this.animationFrame) {
      cancelAnimationFrame(this.animationFrame);
    }

    const loop = () => {
      if (!this.isPlaying || this.isPaused) return;

      const beatDuration = this.getBeatDuration();
      const currentTime = this.audioContext.currentTime;
      const elapsedTime = currentTime - this.startTime + this.pausedAt;
      const totalDuration = this.totalBeats * beatDuration;

      if (elapsedTime >= totalDuration) {
        this.isPlaying = false;
        if (this.onSongEnd) {
          this.onSongEnd();
        }
        return;
      }

      const currentIndex = this.getCurrentNoteIndex();
      
      if (this.onPositionUpdate) {
        this.onPositionUpdate(currentIndex, elapsedTime);
      }

      this.animationFrame = requestAnimationFrame(loop);
    };

    this.animationFrame = requestAnimationFrame(loop);
  }

  pause() {
    if (!this.isPlaying || this.isPaused) return;

    const currentTime = this.audioContext.currentTime;
    this.pausedAt += currentTime - this.startTime;
    this.isPaused = true;

    if (this.animationFrame) {
      cancelAnimationFrame(this.animationFrame);
      this.animationFrame = null;
    }
  }

  resume() {
    if (!this.isPlaying || !this.isPaused) return;

    this.isPaused = false;
    this.startTime = this.audioContext.currentTime;

    this.scheduleAllNotes();
    this.startAnimationLoop();
  }

  stop() {
    this.isPlaying = false;
    this.isPaused = false;
    this.pausedAt = 0;
    this.startTime = 0;

    if (this.animationFrame) {
      cancelAnimationFrame(this.animationFrame);
      this.animationFrame = null;
    }
  }

  getIsPlaying() {
    return this.isPlaying && !this.isPaused;
  }

  getIsPaused() {
    return this.isPaused;
  }
}

window.AudioSynthesizer = AudioSynthesizer;
window.INSTRUMENTS = INSTRUMENTS;
