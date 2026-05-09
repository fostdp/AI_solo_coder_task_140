const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const STATS_FILE = path.join(__dirname, 'stats.json');
const CUSTOM_SONGS_FILE = path.join(__dirname, 'custom-songs.json');

function loadStats() {
  if (fs.existsSync(STATS_FILE)) {
    try {
      return JSON.parse(fs.readFileSync(STATS_FILE, 'utf8'));
    } catch (e) {
      return { songs: {} };
    }
  }
  return { songs: {} };
}

function saveStats(stats) {
  fs.writeFileSync(STATS_FILE, JSON.stringify(stats, null, 2));
}

function loadCustomSongs() {
  if (fs.existsSync(CUSTOM_SONGS_FILE)) {
    try {
      return JSON.parse(fs.readFileSync(CUSTOM_SONGS_FILE, 'utf8'));
    } catch (e) {
      return [];
    }
  }
  return [];
}

function saveCustomSongs(songs) {
  fs.writeFileSync(CUSTOM_SONGS_FILE, JSON.stringify(songs, null, 2));
}

const builtInSongs = require('./songs');

function getAllSongs() {
  const customSongs = loadCustomSongs();
  return [...builtInSongs, ...customSongs];
}

function findSongById(id) {
  const allSongs = getAllSongs();
  return allSongs.find(s => s.id === id);
}

app.get('/api/songs', (req, res) => {
  const allSongs = getAllSongs();
  const songList = allSongs.map(song => ({
    id: song.id,
    name: song.name,
    tempo: song.tempo,
    isCustom: song.isCustom || false,
    instrument: song.instrument || 'piano'
  }));
  res.json(songList);
});

app.get('/api/songs/:id', (req, res) => {
  const song = findSongById(req.params.id);
  if (song) {
    res.json(song);
  } else {
    res.status(404).json({ error: 'Song not found' });
  }
});

app.post('/api/songs', (req, res) => {
  const { name, tempo, key, notes, instrument } = req.body;
  
  if (!name || !notes || notes.length === 0) {
    return res.status(400).json({ error: 'Name and notes are required' });
  }

  const customSongs = loadCustomSongs();
  const newId = `custom-${Date.now()}`;
  
  const newSong = {
    id: newId,
    name: name || '未命名曲目',
    tempo: tempo || 120,
    key: key || 'C',
    instrument: instrument || 'piano',
    isCustom: true,
    createdAt: new Date().toISOString(),
    notes: notes
  };

  customSongs.push(newSong);
  saveCustomSongs(customSongs);
  
  res.json({ success: true, song: newSong });
});

app.put('/api/songs/:id', (req, res) => {
  const songId = req.params.id;
  
  if (!songId.startsWith('custom-')) {
    return res.status(403).json({ error: 'Cannot modify built-in songs' });
  }

  const customSongs = loadCustomSongs();
  const songIndex = customSongs.findIndex(s => s.id === songId);
  
  if (songIndex === -1) {
    return res.status(404).json({ error: 'Custom song not found' });
  }

  const { name, tempo, key, notes, instrument } = req.body;
  
  customSongs[songIndex] = {
    ...customSongs[songIndex],
    name: name || customSongs[songIndex].name,
    tempo: tempo || customSongs[songIndex].tempo,
    key: key || customSongs[songIndex].key,
    instrument: instrument || customSongs[songIndex].instrument || 'piano',
    notes: notes || customSongs[songIndex].notes,
    updatedAt: new Date().toISOString()
  };

  saveCustomSongs(customSongs);
  
  res.json({ success: true, song: customSongs[songIndex] });
});

app.delete('/api/songs/:id', (req, res) => {
  const songId = req.params.id;
  
  if (!songId.startsWith('custom-')) {
    return res.status(403).json({ error: 'Cannot delete built-in songs' });
  }

  let customSongs = loadCustomSongs();
  const initialLength = customSongs.length;
  customSongs = customSongs.filter(s => s.id !== songId);
  
  if (customSongs.length === initialLength) {
    return res.status(404).json({ error: 'Custom song not found' });
  }

  saveCustomSongs(customSongs);
  
  res.json({ success: true });
});

app.post('/api/songs/:id/play', (req, res) => {
  const songId = req.params.id;
  const song = findSongById(songId);
  
  if (!song) {
    return res.status(404).json({ error: 'Song not found' });
  }
  
  const stats = loadStats();
  if (!stats.songs[songId]) {
    stats.songs[songId] = { playCount: 0, likes: 0 };
  }
  stats.songs[songId].playCount++;
  saveStats(stats);
  
  res.json({ success: true, playCount: stats.songs[songId].playCount });
});

app.post('/api/songs/:id/like', (req, res) => {
  const songId = req.params.id;
  const song = findSongById(songId);
  
  if (!song) {
    return res.status(404).json({ error: 'Song not found' });
  }
  
  const stats = loadStats();
  if (!stats.songs[songId]) {
    stats.songs[songId] = { playCount: 0, likes: 0 };
  }
  stats.songs[songId].likes++;
  saveStats(stats);
  
  res.json({ success: true, likes: stats.songs[songId].likes });
});

app.get('/api/stats', (req, res) => {
  const stats = loadStats();
  res.json(stats);
});

app.get('/api/stats/:id', (req, res) => {
  const songId = req.params.id;
  const stats = loadStats();
  const songStats = stats.songs[songId] || { playCount: 0, likes: 0 };
  res.json(songStats);
});

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
