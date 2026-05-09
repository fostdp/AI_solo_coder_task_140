class MusicPlayerApp {
  constructor() {
    this.audioSynthesizer = new AudioSynthesizer();
    this.visualizer = new SheetMusicVisualizer('sheetMusicCanvas');
    this.midiExporter = new MidiExporter();
    this.currentSong = null;
    this.songs = [];
    this.currentStats = { playCount: 0, likes: 0 };
    this.wasPlayingBeforeHidden = false;
    this.isEditMode = false;
    this.unsavedChanges = false;
    this.selectedNoteIndex = -1;

    this.initElements();
    this.initEventListeners();
    this.loadSongs();
  }

  initElements() {
    this.songListEl = document.getElementById('songList');
    this.currentSongNameEl = document.getElementById('currentSongName');
    this.statsDisplayEl = document.getElementById('statsDisplay');
    this.playBtn = document.getElementById('playBtn');
    this.pauseBtn = document.getElementById('pauseBtn');
    this.stopBtn = document.getElementById('stopBtn');
    this.likeBtn = document.getElementById('likeBtn');
    this.tempoSlider = document.getElementById('tempoSlider');
    this.tempoValue = document.getElementById('tempoValue');
    
    this.newSongBtn = document.getElementById('newSongBtn');
    this.editModeBtn = document.getElementById('editModeBtn');
    this.exportMidiBtn = document.getElementById('exportMidiBtn');
    this.saveSongBtn = document.getElementById('saveSongBtn');
    this.deleteNoteBtn = document.getElementById('deleteNoteBtn');
    this.clearAllBtn = document.getElementById('clearAllBtn');
    this.previewNoteBtn = document.getElementById('previewNoteBtn');
    this.durationBtns = document.querySelectorAll('.duration-btn');
    this.instrumentSelect = document.getElementById('instrumentSelect');
    this.songTempoInput = document.getElementById('songTempoInput');
    this.noteControls = document.getElementById('noteControls');
    
    this.saveModal = document.getElementById('saveModal');
    this.songNameInput = document.getElementById('songNameInput');
    this.confirmSaveBtn = document.getElementById('confirmSaveBtn');
    this.cancelSaveBtn = document.getElementById('cancelSaveBtn');
  }

  initEventListeners() {
    this.playBtn.addEventListener('click', () => this.handlePlay());
    this.pauseBtn.addEventListener('click', () => this.handlePause());
    this.stopBtn.addEventListener('click', () => this.handleStop());
    this.likeBtn.addEventListener('click', () => this.handleLike());
    
    this.tempoSlider.addEventListener('input', (e) => {
      const value = e.target.value;
      this.tempoValue.textContent = value;
      const multiplier = value / 100;
      this.audioSynthesizer.setTempoMultiplier(multiplier);
    });

    this.audioSynthesizer.onPositionUpdate = (index, elapsedTime) => {
      this.visualizer.setCurrentNote(index);
    };

    this.audioSynthesizer.onSongEnd = () => {
      this.handleSongEnd();
    };

    document.addEventListener('visibilitychange', () => {
      this.handleVisibilityChange();
    });

    window.addEventListener('beforeunload', () => {
      this.audioSynthesizer.stop();
    });

    this.newSongBtn.addEventListener('click', () => this.handleNewSong());
    this.editModeBtn.addEventListener('click', () => this.toggleEditMode());
    this.exportMidiBtn.addEventListener('click', () => this.exportMidi());
    this.saveSongBtn.addEventListener('click', () => this.showSaveModal());
    this.deleteNoteBtn.addEventListener('click', () => this.deleteSelectedNote());
    this.clearAllBtn.addEventListener('click', () => this.clearAllNotes());
    this.previewNoteBtn.addEventListener('click', () => this.previewAllNotes());
    
    this.durationBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        this.durationBtns.forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');
        const duration = parseFloat(e.target.dataset.duration);
        this.visualizer.setSelectedDuration(duration);
      });
    });

    this.instrumentSelect.addEventListener('change', (e) => {
      this.handleInstrumentChange(e.target.value);
    });

    this.songTempoInput.addEventListener('change', (e) => {
      if (this.currentSong && this.currentSong.isCustom) {
        const tempo = parseInt(e.target.value) || 120;
        this.currentSong.tempo = Math.max(40, Math.min(240, tempo));
        this.unsavedChanges = true;
        this.updateSaveButtonState();
      }
    });

    this.confirmSaveBtn.addEventListener('click', () => this.saveSong());
    this.cancelSaveBtn.addEventListener('click', () => this.hideSaveModal());

    document.addEventListener('keydown', (e) => this.handleKeyDown(e));

    this.visualizer.onNoteClick = (index, note) => this.handleNoteClick(index, note);
    this.visualizer.onCanvasClick = (index, note) => this.handleCanvasClick(index, note);
    this.visualizer.onNoteDoubleClick = (index, note) => this.handleNoteDoubleClick(index, note);
  }

  handleKeyDown(e) {
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (this.isEditMode && this.selectedNoteIndex >= 0) {
        this.deleteSelectedNote();
      }
    }
    if (e.key === 'Escape') {
      if (!this.saveModal.classList.contains('hidden')) {
        this.hideSaveModal();
      }
      if (this.isEditMode) {
        this.toggleEditMode();
      }
    }
  }

  handleVisibilityChange() {
    if (document.hidden) {
      this.wasPlayingBeforeHidden = this.audioSynthesizer.getIsPlaying();
      if (this.wasPlayingBeforeHidden) {
        this.audioSynthesizer.pause();
        this.updateButtonStates(false, true);
      }
    } else {
      if (this.wasPlayingBeforeHidden && this.audioSynthesizer.getIsPaused()) {
        this.audioSynthesizer.resume();
        this.updateButtonStates(true);
      }
      this.wasPlayingBeforeHidden = false;
    }
  }

  async loadSongs() {
    try {
      const response = await fetch('/api/songs');
      this.songs = await response.json();
      this.renderSongList();
    } catch (error) {
      console.error('Failed to load songs:', error);
    }
  }

  renderSongList() {
    this.songListEl.innerHTML = '';
    
    this.songs.forEach(song => {
      const songItem = document.createElement('div');
      songItem.className = 'song-item' + (song.isCustom ? ' custom' : '');
      songItem.dataset.id = song.id;
      
      let deleteButton = '';
      if (song.isCustom) {
        deleteButton = `<button class="delete-btn" title="删除">🗑️</button>`;
      }
      
      songItem.innerHTML = `
        <h3>${song.name}${song.isCustom ? ' ⭐' : ''}</h3>
        <span class="tempo">速度: ${song.tempo} BPM</span>
        ${deleteButton}
      `;
      
      songItem.addEventListener('click', (e) => {
        if (e.target.classList.contains('delete-btn')) {
          e.stopPropagation();
          this.deleteCustomSong(song.id, songItem);
        } else {
          this.selectSong(song.id);
        }
      });
      
      this.songListEl.appendChild(songItem);
    });
  }

  async selectSong(songId) {
    try {
      if (this.unsavedChanges) {
        if (!confirm('您有未保存的更改，确定要切换曲目吗？')) {
          return;
        }
      }

      if (this.audioSynthesizer.getIsPlaying() || this.audioSynthesizer.getIsPaused()) {
        this.audioSynthesizer.stop();
        this.visualizer.setCurrentNote(-1);
      }

      const response = await fetch(`/api/songs/${songId}`);
      this.currentSong = await response.json();
      
      this.renderSongList();
      const activeItem = this.songListEl.querySelector(`[data-id="${songId}"]`);
      if (activeItem) {
        activeItem.classList.add('active');
      }

      this.currentSongNameEl.textContent = this.currentSong.name;
      this.visualizer.setNotes(this.currentSong.notes);
      
      if (this.currentSong.instrument) {
        this.instrumentSelect.value = this.currentSong.instrument;
        this.audioSynthesizer.setInstrument(this.currentSong.instrument);
      } else {
        this.instrumentSelect.value = 'piano';
        this.audioSynthesizer.setInstrument('piano');
      }

      if (this.currentSong.isCustom) {
        this.songTempoInput.value = this.currentSong.tempo;
      }
      
      this.enableControls();
      this.updateButtonStates(false);
      this.updateEditModeControls();
      
      this.unsavedChanges = false;
      this.selectedNoteIndex = -1;
      
      await this.loadSongStats(songId);
    } catch (error) {
      console.error('Failed to select song:', error);
    }
  }

  async loadSongStats(songId) {
    try {
      const response = await fetch(`/api/stats/${songId}`);
      this.currentStats = await response.json();
      this.renderStats();
    } catch (error) {
      console.error('Failed to load song stats:', error);
      this.currentStats = { playCount: 0, likes: 0 };
      this.renderStats();
    }
  }

  renderStats() {
    this.statsDisplayEl.innerHTML = `
      <span>▶ 播放: ${this.currentStats.playCount} 次</span>
      <span>❤ 喜欢: ${this.currentStats.likes}</span>
    `;
  }

  async handlePlay() {
    if (!this.currentSong && !this.isEditMode) return;
    
    if (this.isEditMode) {
      const notes = this.visualizer.getNotes();
      if (notes.length === 0) {
        alert('请先添加一些音符！');
        return;
      }
      
      if (!this.currentSong || this.currentSong.isCustom) {
        const songToPlay = {
          id: 'preview',
          name: '预览',
          tempo: parseInt(this.songTempoInput.value) || 120,
          notes: notes,
          instrument: this.instrumentSelect.value
        };
        
        if (this.audioSynthesizer.getIsPaused()) {
          this.audioSynthesizer.resume();
          this.updateButtonStates(true);
          return;
        }
        
        this.audioSynthesizer.playSong(songToPlay);
        this.updateButtonStates(true);
        return;
      }
    }

    if (this.audioSynthesizer.getIsPaused()) {
      this.audioSynthesizer.resume();
      this.updateButtonStates(true);
      return;
    }

    if (this.audioSynthesizer.getIsPlaying()) {
      return;
    }

    if (this.currentSong) {
      try {
        await fetch(`/api/songs/${this.currentSong.id}/play`, { method: 'POST' });
        this.currentStats.playCount++;
        this.renderStats();
      } catch (error) {
        console.error('Failed to record play:', error);
      }

      this.audioSynthesizer.playSong(this.currentSong);
      this.updateButtonStates(true);
    }
  }

  handlePause() {
    if (!this.audioSynthesizer.getIsPlaying()) return;
    
    this.audioSynthesizer.pause();
    this.updateButtonStates(false, true);
  }

  handleStop() {
    this.audioSynthesizer.stop();
    this.visualizer.setCurrentNote(-1);
    this.updateButtonStates(false);
  }

  async handleLike() {
    if (!this.currentSong) return;

    try {
      await fetch(`/api/songs/${this.currentSong.id}/like`, { method: 'POST' });
      this.currentStats.likes++;
      this.renderStats();
      
      this.likeBtn.classList.add('liked');
      setTimeout(() => {
        this.likeBtn.classList.remove('liked');
      }, 500);
    } catch (error) {
      console.error('Failed to record like:', error);
    }
  }

  handleSongEnd() {
    this.visualizer.setCurrentNote(-1);
    this.updateButtonStates(false);
  }

  handleInstrumentChange(instrumentId) {
    this.audioSynthesizer.setInstrument(instrumentId);
    
    if (this.currentSong && this.currentSong.isCustom) {
      this.currentSong.instrument = instrumentId;
      this.unsavedChanges = true;
      this.updateSaveButtonState();
    }
  }

  updateButtonStates(isPlaying, isPaused = false) {
    if (isPlaying && !isPaused) {
      this.playBtn.disabled = true;
      this.pauseBtn.disabled = false;
      this.stopBtn.disabled = false;
    } else if (isPaused) {
      this.playBtn.disabled = false;
      this.pauseBtn.disabled = true;
      this.stopBtn.disabled = false;
    } else {
      this.playBtn.disabled = false;
      this.pauseBtn.disabled = true;
      this.stopBtn.disabled = true;
    }
  }

  enableControls() {
    this.playBtn.disabled = false;
    this.pauseBtn.disabled = true;
    this.stopBtn.disabled = true;
    this.likeBtn.disabled = false;
    this.instrumentSelect.disabled = false;
    this.exportMidiBtn.disabled = false;
    this.editModeBtn.disabled = false;
    
    if (this.currentSong && this.currentSong.isCustom) {
      this.saveSongBtn.disabled = false;
      this.songTempoInput.disabled = false;
    } else {
      this.saveSongBtn.disabled = true;
      this.songTempoInput.disabled = true;
    }
  }

  handleNewSong() {
    if (this.unsavedChanges) {
      if (!confirm('您有未保存的更改，确定要新建曲目吗？')) {
        return;
      }
    }

    if (this.audioSynthesizer.getIsPlaying() || this.audioSynthesizer.getIsPaused()) {
      this.audioSynthesizer.stop();
      this.visualizer.setCurrentNote(-1);
    }

    this.currentSong = {
      id: null,
      name: '未命名曲目',
      tempo: 120,
      notes: [],
      instrument: 'piano',
      isCustom: true
    };

    this.currentSongNameEl.textContent = '未命名曲目';
    this.visualizer.clearNotes();
    this.visualizer.setNotes([]);
    this.visualizer.setEditMode(true);
    this.isEditMode = true;
    this.unsavedChanges = true;
    this.selectedNoteIndex = -1;

    this.renderSongList();
    
    this.playBtn.disabled = false;
    this.pauseBtn.disabled = true;
    this.stopBtn.disabled = true;
    this.likeBtn.disabled = true;
    this.instrumentSelect.disabled = false;
    this.editModeBtn.disabled = false;
    this.saveSongBtn.disabled = false;
    this.exportMidiBtn.disabled = false;
    this.songTempoInput.disabled = false;
    this.songTempoInput.value = 120;
    
    this.updateEditModeControls();
    this.updateButtonStates(false);
    this.updateSaveButtonState();
  }

  toggleEditMode() {
    if (!this.currentSong && !this.isEditMode) {
      this.handleNewSong();
      return;
    }

    this.isEditMode = !this.isEditMode;
    this.visualizer.setEditMode(this.isEditMode);
    this.editModeBtn.classList.toggle('active', this.isEditMode);
    
    if (this.isEditMode && this.currentSong) {
      this.visualizer.setNotes([...this.currentSong.notes]);
    }
    
    this.updateEditModeControls();
    
    if (this.audioSynthesizer.getIsPlaying() || this.audioSynthesizer.getIsPaused()) {
      this.handleStop();
    }
  }

  updateEditModeControls() {
    this.noteControls.style.display = this.isEditMode ? 'flex' : 'none';
    this.deleteNoteBtn.disabled = this.selectedNoteIndex < 0;
    this.clearAllBtn.disabled = !this.isEditMode || (this.visualizer.getNotes().length === 0);
  }

  updateSaveButtonState() {
    if (this.saveSongBtn && !this.saveSongBtn.disabled) {
      const hasChanges = this.unsavedChanges || 
        (this.currentSong && 
         this.currentSong.isCustom && 
         JSON.stringify(this.currentSong.notes) !== JSON.stringify(this.visualizer.getNotes()));
      
      if (hasChanges) {
        this.saveSongBtn.style.border = '2px solid #e74c3c';
      } else {
        this.saveSongBtn.style.border = 'none';
      }
    }
  }

  handleNoteClick(index, note) {
    if (!this.isEditMode) return;
    
    this.selectedNoteIndex = index;
    this.visualizer.setSelectedNote(index);
    this.deleteNoteBtn.disabled = false;
    
    this.audioSynthesizer.init();
    this.audioSynthesizer.playNoteByPitch(note.pitch, 0.3, this.instrumentSelect.value);
  }

  handleCanvasClick(index, note) {
    if (!this.isEditMode) return;
    
    this.selectedNoteIndex = index;
    this.unsavedChanges = true;
    this.updateSaveButtonState();
    this.updateEditModeControls();
    
    this.audioSynthesizer.init();
    this.audioSynthesizer.playNoteByPitch(note.pitch, 0.3, this.instrumentSelect.value);
  }

  handleNoteDoubleClick(index, note) {
    if (!this.isEditMode) return;
    
    const durations = [0.25, 0.5, 1, 2, 4];
    const currentIndex = durations.indexOf(note.duration);
    const nextDuration = durations[(currentIndex + 1) % durations.length];
    
    this.visualizer.updateNote(index, { duration: nextDuration });
    this.unsavedChanges = true;
    this.updateSaveButtonState();
    
    this.audioSynthesizer.init();
    this.audioSynthesizer.playNoteByPitch(note.pitch, 0.3, this.instrumentSelect.value);
  }

  deleteSelectedNote() {
    if (this.selectedNoteIndex < 0) return;
    
    this.visualizer.removeNote(this.selectedNoteIndex);
    this.selectedNoteIndex = -1;
    this.deleteNoteBtn.disabled = true;
    this.unsavedChanges = true;
    this.updateSaveButtonState();
    this.updateEditModeControls();
  }

  clearAllNotes() {
    if (!confirm('确定要清空所有音符吗？')) return;
    
    this.visualizer.clearNotes();
    this.selectedNoteIndex = -1;
    this.unsavedChanges = true;
    this.updateSaveButtonState();
    this.updateEditModeControls();
  }

  previewAllNotes() {
    const notes = this.visualizer.getNotes();
    if (notes.length === 0) {
      alert('请先添加一些音符！');
      return;
    }

    const songToPlay = {
      id: 'preview',
      name: '预览',
      tempo: parseInt(this.songTempoInput.value) || 120,
      notes: notes,
      instrument: this.instrumentSelect.value
    };

    this.audioSynthesizer.playSong(songToPlay);
    this.updateButtonStates(true);
  }

  showSaveModal() {
    if (this.currentSong && this.currentSong.id) {
      this.songNameInput.value = this.currentSong.name;
    } else {
      this.songNameInput.value = '';
    }
    this.saveModal.classList.remove('hidden');
    this.songNameInput.focus();
  }

  hideSaveModal() {
    this.saveModal.classList.add('hidden');
  }

  async saveSong() {
    const name = this.songNameInput.value.trim() || '未命名曲目';
    const notes = this.visualizer.getNotes();
    
    if (notes.length === 0) {
      alert('请先添加一些音符！');
      return;
    }

    const songData = {
      name: name,
      tempo: parseInt(this.songTempoInput.value) || 120,
      notes: notes,
      instrument: this.instrumentSelect.value
    };

    try {
      let response;
      let savedSong;

      if (this.currentSong && this.currentSong.id && this.currentSong.id.startsWith('custom-')) {
        response = await fetch(`/api/songs/${this.currentSong.id}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(songData)
        });
      } else {
        response = await fetch('/api/songs', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(songData)
        });
      }

      const result = await response.json();
      
      if (result.success) {
        savedSong = result.song;
        this.currentSong = savedSong;
        this.currentSongNameEl.textContent = savedSong.name;
        this.unsavedChanges = false;
        this.updateSaveButtonState();
        this.hideSaveModal();
        
        await this.loadSongs();
        
        setTimeout(() => {
          const activeItem = this.songListEl.querySelector(`[data-id="${savedSong.id}"]`);
          if (activeItem) {
            activeItem.classList.add('active');
          }
        }, 100);
        
        alert('曲目保存成功！');
      } else {
        alert('保存失败：' + (result.error || '未知错误'));
      }
    } catch (error) {
      console.error('Failed to save song:', error);
      alert('保存失败，请重试！');
    }
  }

  async deleteCustomSong(songId, element) {
    if (!confirm('确定要删除这个自定义曲目吗？')) return;

    try {
      const response = await fetch(`/api/songs/${songId}`, {
        method: 'DELETE'
      });

      const result = await response.json();
      
      if (result.success) {
        element.remove();
        this.songs = this.songs.filter(s => s.id !== songId);
        
        if (this.currentSong && this.currentSong.id === songId) {
          this.currentSong = null;
          this.currentSongNameEl.textContent = '请选择或新建一首曲目';
          this.visualizer.clearNotes();
          this.disableAllControls();
        }
        
        alert('曲目已删除！');
      } else {
        alert('删除失败：' + (result.error || '未知错误'));
      }
    } catch (error) {
      console.error('Failed to delete song:', error);
      alert('删除失败，请重试！');
    }
  }

  disableAllControls() {
    this.playBtn.disabled = true;
    this.pauseBtn.disabled = true;
    this.stopBtn.disabled = true;
    this.likeBtn.disabled = true;
    this.editModeBtn.disabled = true;
    this.exportMidiBtn.disabled = true;
    this.saveSongBtn.disabled = true;
    this.instrumentSelect.disabled = true;
    this.songTempoInput.disabled = true;
    this.statsDisplayEl.innerHTML = '';
  }

  exportMidi() {
    let songToExport;
    
    if (this.isEditMode) {
      songToExport = {
        id: 'export',
        name: this.currentSong ? this.currentSong.name : '导出曲目',
        tempo: parseInt(this.songTempoInput.value) || 120,
        notes: this.visualizer.getNotes(),
        instrument: this.instrumentSelect.value
      };
    } else if (this.currentSong) {
      songToExport = this.currentSong;
    } else {
      alert('请先选择或创建一首曲目！');
      return;
    }

    if (songToExport.notes.length === 0) {
      alert('曲目中没有音符，无法导出！');
      return;
    }

    try {
      const filename = `${songToExport.name.replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '_')}.mid`;
      this.midiExporter.downloadMidi(songToExport, filename);
    } catch (error) {
      console.error('Failed to export MIDI:', error);
      alert('MIDI导出失败，请重试！');
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new MusicPlayerApp();
});
