const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

// خريطة: socket.id -> { username }
const users = new Map();

// مفتاح المحادثة بيتكون من ترتيب الاسمين أبجدياً عشان يكون نفس المفتاح لأي طرف
function getRoomId(userA, userB) {
  return [userA, userB].sort().join('::');
}
const conversations = new Map(); // roomId -> [ {sender, text, time} ]

function getUserList() {
  return Array.from(users.values()).map(u => u.username);
}

io.on('connection', (socket) => {

  socket.on('join', (username) => {
    const nameTaken = Array.from(users.values()).some(u => u.username === username);
    if (nameTaken) {
      socket.emit('join-error', 'الاسم ده مستخدم بالفعل، اختار اسم تاني');
      return;
    }

    users.set(socket.id, { username });
    socket.username = username;

    socket.emit('join-success', username);
    io.emit('user-list', getUserList());
  });

  // فتح محادثة مع شخص معين - بنبعتله الرسايل القديمة لو موجودة
  socket.on('open-chat', (otherUser) => {
    if (!socket.username) return;
    const roomId = getRoomId(socket.username, otherUser);
    const history = conversations.get(roomId) || [];
    socket.emit('chat-history', { withUser: otherUser, messages: history });
  });

  // إرسال رسالة لشخص معين
  socket.on('private-message', ({ to, text }) => {
    if (!socket.username || !text.trim()) return;

    const roomId = getRoomId(socket.username, to);
    const message = {
      sender: socket.username,
      text: text.trim(),
      time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })
    };

    if (!conversations.has(roomId)) conversations.set(roomId, []);
    conversations.get(roomId).push(message);

    for (const [id, user] of users.entries()) {
      if (user.username === to) {
        io.to(id).emit('private-message', { from: socket.username, ...message });
      }
    }
    socket.emit('message-sent', { to, ...message });
  });

  socket.on('typing', (to) => {
    for (const [id, user] of users.entries()) {
      if (user.username === to) {
        io.to(id).emit('typing', socket.username);
      }
    }
  });

  socket.on('stop-typing', (to) => {
    for (const [id, user] of users.entries()) {
      if (user.username === to) {
        io.to(id).emit('stop-typing', socket.username);
      }
    }
  });

  socket.on('disconnect', () => {
    users.delete(socket.id);
    io.emit('user-list', getUserList());
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`السيرفر شغال على http://localhost:${PORT}`);
});
