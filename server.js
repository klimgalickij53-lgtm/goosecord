const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const fs = require('fs');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static('public'));

const HISTORY_FILE = 'messages.json';
let history = { general: [], games: [], goose: [] };
let channels = ['general', 'games', 'goose'];
const onlineUsers = {};

if (fs.existsSync(HISTORY_FILE)) {
  try {
    history = JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf8'));
    channels = Object.keys(history);
  } catch (e) {}
}

function saveHistory() {
  fs.writeFileSync(HISTORY_FILE, JSON.stringify(history, null, 2));
}

io.on('connection', (socket) => {
  socket.on('registerUser', (username) => {
    onlineUsers[socket.id] = username;
    io.emit('updateUsers', Object.values(onlineUsers));
    socket.emit('updateChannels', channels);
  });

  socket.on('createChannel', (name) => {
    const clean = name.trim().toLowerCase().replace(/\s+/g, '-');
    if (clean && !history[clean]) {
      history[clean] = [];
      channels.push(clean);
      saveHistory();
      io.emit('updateChannels', channels);
    }
  });

  socket.on('joinChannel', (channel) => {
    socket.rooms.forEach((room) => {
      if (room !== socket.id && room !== 'voice-room') socket.leave(room);
    });
    socket.join(channel);
    socket.emit('loadHistory', history[channel] || []);
  });

  socket.on('chatMessage', ({ channel, user, text }) => {
    const msg = {
      user,
      text,
      time: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
    };
    if (!history[channel]) history[channel] = [];
    history[channel].push(msg);
    if (history[channel].length > 100) history[channel].shift();
    saveHistory();
    io.to(channel).emit('message', msg);
  });

  // Сигналы для голосового канала
  socket.on('joinVoice', (peerId) => {
    socket.join('voice-room');
    socket.to('voice-room').emit('userJoinedVoice', { peerId, user: onlineUsers[socket.id] });
  });

  socket.on('leaveVoice', () => {
    socket.leave('voice-room');
  });

  socket.on('disconnect', () => {
    delete onlineUsers[socket.id];
    io.emit('updateUsers', Object.values(onlineUsers));
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`🪿 GooseCord запущен на порту ${PORT}`);
});

