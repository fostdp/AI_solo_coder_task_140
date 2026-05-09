class SheetMusicVisualizer {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas.getContext('2d');
    this.notes = [];
    this.currentNoteIndex = -1;
    this.selectedNoteIndex = -1;
    this.isEditMode = false;
    this.baseStaffY = 80;
    this.baseLineSpacing = 18;
    this.baseNoteWidth = 35;
    this.baseNoteSpacing = 10;
    this.baseStartX = 50;
    this.maxNotesPerLine = 20;
    this.scale = 1;
    this.resizeObserver = null;
    this.onNoteClick = null;
    this.onNoteDoubleClick = null;
    this.onCanvasClick = null;
    this.hoverNoteIndex = -1;
    this.hoverPosition = null;
    this.selectedDuration = 1;
    this.selectedOctave = 4;

    this.setupResponsiveCanvas();
    this.setupEventListeners();
  }

  setupResponsiveCanvas() {
    this.resizeCanvas();
    window.addEventListener('resize', () => this.resizeCanvas());

    if (window.ResizeObserver) {
      this.resizeObserver = new ResizeObserver(() => {
        this.resizeCanvas();
      });
      this.resizeObserver.observe(this.canvas.parentElement);
    }
  }

  setupEventListeners() {
    this.canvas.addEventListener('click', (e) => this.handleClick(e));
    this.canvas.addEventListener('dblclick', (e) => this.handleDoubleClick(e));
    this.canvas.addEventListener('mousemove', (e) => this.handleMouseMove(e));
    this.canvas.addEventListener('mouseleave', () => {
      this.hoverNoteIndex = -1;
      this.hoverPosition = null;
      this.draw();
    });
  }

  resizeCanvas() {
    const container = this.canvas.parentElement;
    const containerWidth = container.clientWidth;
    const containerHeight = container.clientHeight;

    const dpr = window.devicePixelRatio || 1;
    
    const baseWidth = Math.min(containerWidth - 40, 1200);
    const baseHeight = Math.max(containerHeight - 40, 350);

    this.canvas.width = baseWidth * dpr;
    this.canvas.height = baseHeight * dpr;
    
    this.canvas.style.width = `${baseWidth}px`;
    this.canvas.style.height = `${baseHeight}px`;

    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const minWidth = 320;
    const maxWidth = 1200;
    const normalizedWidth = Math.max(minWidth, Math.min(baseWidth, maxWidth));
    this.scale = 0.7 + (normalizedWidth - minWidth) / (maxWidth - minWidth) * 0.8;

    this.lineSpacing = this.baseLineSpacing * this.scale;
    this.noteWidth = this.baseNoteWidth * this.scale;
    this.noteSpacing = this.baseNoteSpacing * this.scale;
    this.startX = this.baseStartX * this.scale;
    this.staffY = this.baseStaffY * this.scale;

    this.maxNotesPerLine = Math.floor((baseWidth - this.startX - 40) / (this.noteWidth + this.noteSpacing));
    this.maxNotesPerLine = Math.max(8, Math.min(24, this.maxNotesPerLine));

    this.draw();
  }

  setEditMode(enabled) {
    this.isEditMode = enabled;
    this.selectedNoteIndex = -1;
    this.canvas.style.cursor = enabled ? 'crosshair' : 'default';
    this.draw();
  }

  setSelectedDuration(duration) {
    this.selectedDuration = duration;
  }

  setSelectedOctave(octave) {
    this.selectedOctave = octave;
  }

  setNotes(notes) {
    this.notes = notes ? [...notes] : [];
    this.currentNoteIndex = -1;
    this.selectedNoteIndex = -1;
    this.draw();
  }

  getNotes() {
    return [...this.notes];
  }

  addNote(note) {
    this.notes.push({ ...note });
    this.selectedNoteIndex = this.notes.length - 1;
    this.draw();
  }

  removeNote(index) {
    if (index >= 0 && index < this.notes.length) {
      this.notes.splice(index, 1);
      if (this.selectedNoteIndex >= this.notes.length) {
        this.selectedNoteIndex = this.notes.length - 1;
      }
      this.draw();
    }
  }

  updateNote(index, note) {
    if (index >= 0 && index < this.notes.length) {
      this.notes[index] = { ...this.notes[index], ...note };
      this.draw();
    }
  }

  clearNotes() {
    this.notes = [];
    this.currentNoteIndex = -1;
    this.selectedNoteIndex = -1;
    this.draw();
  }

  yPositionToNote(y) {
    const noteMap = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
    const baseLine = this.staffY + 4 * this.lineSpacing;
    const halfLineSpacing = this.lineSpacing / 2;
    
    const relativeY = baseLine - y;
    const noteIndex = Math.round(relativeY / halfLineSpacing);
    
    const baseOctave = 4;
    const octaveOffset = Math.floor(noteIndex / 7);
    const noteInOctave = ((noteIndex % 7) + 7) % 7;
    const noteName = noteMap[noteInOctave];
    const octave = baseOctave + octaveOffset;
    
    return `${noteName}${Math.max(2, Math.min(6, octave))}`;
  }

  xPositionToNoteIndex(x) {
    const availableWidth = this.canvas.width / (window.devicePixelRatio || 1) - this.startX - 40;
    const noteAndSpacing = this.noteWidth + this.noteSpacing;
    const relativeX = x - this.startX - 50 * this.scale;
    
    if (relativeX < 0) return 0;
    
    const index = Math.round(relativeX / noteAndSpacing);
    return Math.min(index, this.notes.length);
  }

  getCanvasCoords(e) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / rect.width / (window.devicePixelRatio || 1);
    const scaleY = this.canvas.height / rect.height / (window.devicePixelRatio || 1);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  }

  handleClick(e) {
    const coords = this.getCanvasCoords(e);
    
    if (this.isEditMode) {
      const noteAtPosition = this.findNoteAtPosition(coords.x, coords.y);
      
      if (noteAtPosition !== -1) {
        this.selectedNoteIndex = noteAtPosition;
        if (this.onNoteClick) {
          this.onNoteClick(noteAtPosition, this.notes[noteAtPosition]);
        }
      } else {
        const pitch = this.yPositionToNote(coords.y);
        const insertIndex = this.xPositionToNoteIndex(coords.x);
        const newNote = { pitch: pitch, duration: this.selectedDuration };
        
        if (insertIndex >= this.notes.length) {
          this.notes.push(newNote);
          this.selectedNoteIndex = this.notes.length - 1;
        } else {
          this.notes.splice(insertIndex, 0, newNote);
          this.selectedNoteIndex = insertIndex;
        }
        
        if (this.onCanvasClick) {
          this.onCanvasClick(this.selectedNoteIndex, newNote);
        }
      }
      
      this.draw();
    }
  }

  handleDoubleClick(e) {
    const coords = this.getCanvasCoords(e);
    const noteIndex = this.findNoteAtPosition(coords.x, coords.y);
    
    if (noteIndex !== -1 && this.onNoteDoubleClick) {
      this.onNoteDoubleClick(noteIndex, this.notes[noteIndex]);
    }
  }

  handleMouseMove(e) {
    if (!this.isEditMode) return;
    
    const coords = this.getCanvasCoords(e);
    const noteIndex = this.findNoteAtPosition(coords.x, coords.y);
    
    if (noteIndex !== -1) {
      this.hoverNoteIndex = noteIndex;
      this.hoverPosition = null;
    } else {
      this.hoverNoteIndex = -1;
      this.hoverPosition = {
        x: this.getHoverX(coords.x),
        y: this.getHoverY(coords.y),
        pitch: this.yPositionToNote(coords.y)
      };
    }
    
    this.draw();
  }

  getHoverX(x) {
    const noteAndSpacing = this.noteWidth + this.noteSpacing;
    const relativeX = x - this.startX - 50 * this.scale;
    const index = Math.round(Math.max(0, relativeX) / noteAndSpacing);
    return this.startX + 50 * this.scale + index * noteAndSpacing + this.noteWidth / 2;
  }

  getHoverY(y) {
    const halfLineSpacing = this.lineSpacing / 2;
    const baseLine = this.staffY + 4 * this.lineSpacing;
    const relativeY = baseLine - y;
    const noteIndex = Math.round(relativeY / halfLineSpacing);
    return baseLine - noteIndex * halfLineSpacing;
  }

  findNoteAtPosition(x, y) {
    const notesPerLine = this.maxNotesPerLine;
    const lineSpacing = Math.max(120, 150 * this.scale);
    const noteHeadRadius = Math.max(6, 8 * this.scale);

    for (let line = 0; line < 2; line++) {
      const staffY = this.staffY + line * lineSpacing;
      const startNote = line * notesPerLine;
      const endNote = Math.min(startNote + notesPerLine, this.notes.length);

      let currentX = this.startX + Math.max(40, 50 * this.scale);
      
      for (let i = startNote; i < endNote; i++) {
        const note = this.notes[i];
        const noteY = this.noteToYPosition(note.pitch);
        const noteCenterX = currentX;

        const distance = Math.sqrt(
          Math.pow(x - noteCenterX, 2) + 
          Math.pow(y - noteY, 2)
        );

        if (distance < noteHeadRadius + 10 * this.scale) {
          return i;
        }

        const noteWidth = Math.max(this.noteWidth, note.duration * 18 * this.scale);
        currentX += noteWidth + this.noteSpacing;
      }
    }

    return -1;
  }

  noteToYPosition(note) {
    const noteMap = {
      'C': 0,
      'D': 1,
      'E': 2,
      'F': 3,
      'G': 4,
      'A': 5,
      'B': 6
    };

    const match = note.match(/^([A-G])(\d)$/);
    if (!match) return this.staffY + 2 * this.lineSpacing;

    const noteName = match[1];
    const octave = parseInt(match[2]);

    const middleC = 4;
    const baseLine = this.staffY + 4 * this.lineSpacing;
    const semitonesFromMiddleC = (octave - middleC) * 7 + noteMap[noteName];

    return baseLine - semitonesFromMiddleC * (this.lineSpacing / 2);
  }

  getNoteDurationType(duration) {
    if (duration >= 4) return 'whole';
    if (duration >= 2) return 'half';
    if (duration >= 1) return 'quarter';
    if (duration >= 0.5) return 'eighth';
    return 'sixteenth';
  }

  drawStaff(startX, endX, staffY) {
    const ctx = this.ctx;
    ctx.strokeStyle = '#333';
    ctx.lineWidth = Math.max(1, this.scale * 0.8);

    for (let i = 0; i < 5; i++) {
      const y = staffY + i * this.lineSpacing;
      ctx.beginPath();
      ctx.moveTo(startX, y);
      ctx.lineTo(endX, y);
      ctx.stroke();
    }

    ctx.strokeStyle = '#333';
    ctx.lineWidth = Math.max(1.5, this.scale * 1.5);
    ctx.beginPath();
    ctx.moveTo(startX, staffY);
    ctx.lineTo(startX, staffY + 4 * this.lineSpacing);
    ctx.stroke();
  }

  drawClef(staffY) {
    const ctx = this.ctx;
    const fontSize = Math.max(48, 72 * this.scale);
    ctx.font = `bold ${fontSize}px Georgia`;
    ctx.fillStyle = '#333';
    ctx.textBaseline = 'middle';
    const clefX = Math.max(10, 15 * this.scale);
    ctx.fillText('G', clefX, staffY + 2 * this.lineSpacing);
  }

  drawNote(x, y, duration, isHighlighted, isSelected, isHovered) {
    const ctx = this.ctx;
    const noteHeadRadius = Math.max(6, 8 * this.scale);
    const stemHeight = Math.max(35, 45 * this.scale);
    const durationType = this.getNoteDurationType(duration);

    let fillColor = '#333';
    let strokeColor = '#333';
    
    if (isHighlighted) {
      fillColor = '#e74c3c';
      strokeColor = '#c0392b';
    } else if (isSelected) {
      fillColor = '#3498db';
      strokeColor = '#2980b9';
    } else if (isHovered) {
      fillColor = '#27ae60';
      strokeColor = '#229954';
    }

    const isFilled = durationType !== 'whole';
    const hasStem = durationType !== 'whole';
    const hasFlag = durationType === 'eighth' || durationType === 'sixteenth';

    if (isSelected || isHovered) {
      ctx.beginPath();
      ctx.arc(x, y, noteHeadRadius + 8 * this.scale, 0, Math.PI * 2);
      ctx.fillStyle = isSelected ? 'rgba(52, 152, 219, 0.2)' : 'rgba(39, 174, 96, 0.2)';
      ctx.fill();
    }

    ctx.beginPath();
    ctx.ellipse(x, y, noteHeadRadius, noteHeadRadius * 0.7, Math.PI / 6, 0, Math.PI * 2);
    ctx.fillStyle = isFilled ? fillColor : '#fff';
    ctx.fill();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = Math.max(1.5, 2 * this.scale);
    ctx.stroke();

    if (hasStem) {
      const stemUp = y <= this.staffY + 2 * this.lineSpacing;
      const stemStartX = x + (stemUp ? noteHeadRadius * 0.8 : -noteHeadRadius * 0.8);
      const stemEndY = stemUp ? y - stemHeight : y + stemHeight;
      
      ctx.beginPath();
      ctx.moveTo(stemStartX, y);
      ctx.lineTo(stemStartX, stemEndY);
      ctx.strokeStyle = fillColor;
      ctx.lineWidth = Math.max(1.5, 2 * this.scale);
      ctx.stroke();

      if (hasFlag) {
        const flagY = stemUp ? stemEndY : stemEndY;
        const flagX = stemStartX;
        const flagSize = Math.max(8, 12 * this.scale);
        ctx.beginPath();
        
        if (stemUp) {
          ctx.moveTo(flagX, flagY);
          ctx.quadraticCurveTo(flagX + flagSize, flagY + flagSize * 0.7, flagX + flagSize * 0.2, flagY + flagSize * 1.7);
          ctx.quadraticCurveTo(flagX + flagSize * 0.8, flagY + flagSize * 1.8, flagX, flagY + flagSize * 2.5);
        } else {
          ctx.moveTo(flagX, flagY);
          ctx.quadraticCurveTo(flagX - flagSize, flagY - flagSize * 0.7, flagX - flagSize * 0.2, flagY - flagSize * 1.7);
          ctx.quadraticCurveTo(flagX - flagSize * 0.8, flagY - flagSize * 1.8, flagX, flagY - flagSize * 2.5);
        }
        ctx.strokeStyle = fillColor;
        ctx.lineWidth = Math.max(1.5, 2 * this.scale);
        ctx.stroke();
      }
    }

    if (isHighlighted) {
      ctx.beginPath();
      ctx.arc(x, y, noteHeadRadius + Math.max(4, 5 * this.scale), 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(231, 76, 60, 0.4)';
      ctx.lineWidth = Math.max(2, 3 * this.scale);
      ctx.stroke();
    }

    return { x, y, width: this.noteWidth };
  }

  drawCursor(x, y) {
    const ctx = this.ctx;
    ctx.strokeStyle = '#e74c3c';
    ctx.lineWidth = Math.max(2, 3 * this.scale);
    ctx.beginPath();
    const cursorTop = this.staffY - Math.max(15, 20 * this.scale);
    const cursorBottom = this.staffY + 4 * this.lineSpacing + Math.max(15, 20 * this.scale);
    ctx.moveTo(x, cursorTop);
    ctx.lineTo(x, cursorBottom);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x, cursorTop - Math.max(3, 5 * this.scale), Math.max(3, 5 * this.scale), 0, Math.PI * 2);
    ctx.fillStyle = '#e74c3c';
    ctx.fill();
  }

  drawHoverNote() {
    if (!this.isEditMode || !this.hoverPosition) return;

    const ctx = this.ctx;
    const noteHeadRadius = Math.max(6, 8 * this.scale);

    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.ellipse(
      this.hoverPosition.x, 
      this.hoverPosition.y, 
      noteHeadRadius, 
      noteHeadRadius * 0.7, 
      Math.PI / 6, 
      0, 
      Math.PI * 2
    );
    ctx.fillStyle = '#27ae60';
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.font = `bold ${Math.max(10, 14 * this.scale)}px Arial`;
    ctx.fillStyle = '#27ae60';
    ctx.textAlign = 'center';
    ctx.fillText(this.hoverPosition.pitch, this.hoverPosition.x, this.hoverPosition.y - 20 * this.scale);
  }

  draw() {
    const ctx = this.ctx;
    const width = this.canvas.width / (window.devicePixelRatio || 1);
    const height = this.canvas.height / (window.devicePixelRatio || 1);

    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, width, height);

    if (this.notes.length === 0 && !this.isEditMode) {
      ctx.fillStyle = '#999';
      const fontSize = Math.max(14, 20 * this.scale);
      ctx.font = `${fontSize}px Arial`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('请选择一首曲目来查看乐谱', width / 2, height / 2);
      return;
    }

    if (this.notes.length === 0 && this.isEditMode) {
      ctx.fillStyle = '#27ae60';
      const fontSize = Math.max(14, 20 * this.scale);
      ctx.font = `${fontSize}px Arial`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('点击五线谱开始作曲', width / 2, height / 2);
    }

    const notesPerLine = this.maxNotesPerLine;
    const lineCount = Math.ceil(this.notes.length / notesPerLine);
    const lineSpacing = Math.max(120, 150 * this.scale);

    for (let line = 0; line < Math.max(lineCount, 2) && line < 2; line++) {
      const staffY = this.staffY + line * lineSpacing;
      const startX = this.startX;
      const endX = width - Math.max(30, 40 * this.scale);

      if (staffY + 5 * this.lineSpacing > height) break;

      this.drawStaff(startX, endX, staffY);

      if (line === 0) {
        this.drawClef(staffY);
      }

      const startNote = line * notesPerLine;
      const endNote = Math.min(startNote + notesPerLine, this.notes.length);

      let currentX = startX + Math.max(40, 50 * this.scale);
      
      for (let i = startNote; i < endNote; i++) {
        const note = this.notes[i];
        const y = this.noteToYPosition(note.pitch);
        const isHighlighted = i === this.currentNoteIndex;
        const isSelected = i === this.selectedNoteIndex;
        const isHovered = i === this.hoverNoteIndex;

        this.drawNote(currentX, y, note.duration, isHighlighted, isSelected, isHovered);

        if (isHighlighted) {
          this.drawCursor(currentX, y);
        }

        const noteWidth = Math.max(this.noteWidth, note.duration * 18 * this.scale);
        currentX += noteWidth + this.noteSpacing;

        if (currentX > endX - this.noteWidth) break;
      }
    }

    this.drawHoverNote();

    if (this.isEditMode) {
      ctx.fillStyle = '#27ae60';
      ctx.font = `${Math.max(10, 12 * this.scale)}px Arial`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('编辑模式 - 点击添加音符，选中后按Delete删除', 10, 10);
    }
  }

  setCurrentNote(index) {
    this.currentNoteIndex = index;
    this.draw();
  }

  setSelectedNote(index) {
    this.selectedNoteIndex = index;
    this.draw();
  }

  clear() {
    this.notes = [];
    this.currentNoteIndex = -1;
    this.selectedNoteIndex = -1;
    this.draw();
  }
}

window.SheetMusicVisualizer = SheetMusicVisualizer;
