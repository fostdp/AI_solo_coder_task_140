class MidiExporter {
  constructor() {
    this.pitchToMidiNote = this.buildPitchMap();
  }

  buildPitchMap() {
    const notes = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const map = {};
    
    for (let octave = 0; octave <= 9; octave++) {
      notes.forEach((note, index) => {
        const midiNote = octave * 12 + index + 12;
        map[note + octave] = midiNote;
      });
    }
    
    return map;
  }

  pitchToMidi(pitch) {
    return this.pitchToMidiNote[pitch] || 60;
  }

  instrumentToMidiProgram(instrument) {
    const programMap = {
      piano: 0,
      violin: 40,
      trumpet: 56,
      flute: 73,
      organ: 16,
      bass: 33
    };
    return programMap[instrument] || 0;
  }

  writeString(str) {
    return Array.from(str).map(c => c.charCodeAt(0));
  }

  writeNumber(number, bytes) {
    const result = [];
    for (let i = bytes - 1; i >= 0; i--) {
      result.push((number >> (i * 8)) & 0xFF);
    }
    return result;
  }

  writeVariableLength(value) {
    const result = [];
    let buffer = value & 0x7F;
    
    while ((value >>= 7) > 0) {
      buffer <<= 8;
      buffer |= ((value & 0x7F) | 0x80);
    }
    
    while (true) {
      result.push(buffer & 0xFF);
      if (buffer & 0x80) {
        buffer >>= 8;
      } else {
        break;
      }
    }
    
    return result;
  }

  songToMidiEvents(song) {
    const events = [];
    const beatDuration = 60 / song.tempo;
    const ticksPerBeat = 480;
    const ticksPerSecond = ticksPerBeat / beatDuration;
    
    let elapsedTicks = 0;
    let lastEventTicks = 0;
    
    const instrument = song.instrument || 'piano';
    const program = this.instrumentToMidiProgram(instrument);
    
    events.push({
      delta: 0,
      type: 'programChange',
      channel: 0,
      program: program
    });
    
    for (const note of song.notes) {
      const midiNote = this.pitchToMidi(note.pitch);
      const noteDurationTicks = Math.round(note.duration * ticksPerBeat);
      
      const deltaTime = elapsedTicks - lastEventTicks;
      lastEventTicks = elapsedTicks;
      
      events.push({
        delta: deltaTime,
        type: 'noteOn',
        channel: 0,
        note: midiNote,
        velocity: 80
      });
      
      events.push({
        delta: noteDurationTicks,
        type: 'noteOff',
        channel: 0,
        note: midiNote,
        velocity: 64
      });
      
      elapsedTicks += noteDurationTicks;
      lastEventTicks += noteDurationTicks;
    }
    
    events.push({
      delta: 0,
      type: 'meta',
      metaType: 0x2F,
      data: []
    });
    
    return events;
  }

  eventToBytes(event) {
    const bytes = [];
    
    bytes.push(...this.writeVariableLength(event.delta));
    
    switch (event.type) {
      case 'noteOn':
        bytes.push(0x90 | event.channel);
        bytes.push(event.note);
        bytes.push(event.velocity);
        break;
        
      case 'noteOff':
        bytes.push(0x80 | event.channel);
        bytes.push(event.note);
        bytes.push(event.velocity);
        break;
        
      case 'programChange':
        bytes.push(0xC0 | event.channel);
        bytes.push(event.program);
        break;
        
      case 'meta':
        bytes.push(0xFF);
        bytes.push(event.metaType);
        bytes.push(...this.writeVariableLength(event.data.length));
        bytes.push(...event.data);
        break;
    }
    
    return bytes;
  }

  buildHeaderChunk(trackCount = 1) {
    const chunkType = this.writeString('MThd');
    const length = this.writeNumber(6, 4);
    const format = this.writeNumber(0, 2);
    const numTracks = this.writeNumber(trackCount, 2);
    const division = this.writeNumber(480, 2);
    
    return [...chunkType, ...length, ...format, ...numTracks, ...division];
  }

  buildTrackChunk(events) {
    const chunkType = this.writeString('MTrk');
    const eventBytes = [];
    
    for (const event of events) {
      eventBytes.push(...this.eventToBytes(event));
    }
    
    const length = this.writeNumber(eventBytes.length, 4);
    
    return [...chunkType, ...length, ...eventBytes];
  }

  songToMidi(song) {
    const events = this.songToMidiEvents(song);
    const header = this.buildHeaderChunk(1);
    const track = this.buildTrackChunk(events);
    
    return [...header, ...track];
  }

  downloadMidi(song, filename = 'song.mid') {
    const midiBytes = this.songToMidi(song);
    const byteArray = new Uint8Array(midiBytes);
    const blob = new Blob([byteArray], { type: 'audio/midi' });
    
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }
}

window.MidiExporter = MidiExporter;
