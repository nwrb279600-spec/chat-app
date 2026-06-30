const socket = io();

// عناصر شاشة الدخول
const loginScreen = document.getElementById('login-screen');
const usernameInput = document.getElementById('username-input');
const joinBtn = document.getElementById('join-btn');
const loginError = document.getElementById('login-error');

// عناصر التطبيق
const appScreen = document.getElementById('app-screen');
const myNameEl = document.getElementById('my-name');
const userListEl = document.getElementById('user-list');
const noChatEl = document.getElementById('no-chat');
const activeChatEl = document.getElementById('active-chat');
const chatWithNameEl = document.getElementById('chat-with-name');
const messagesEl = document.getElementById('messages');
const typingIndicator = document.getElementById('typing-indicator');
const messageForm = document.getElementById('message-form');
const messageInput = document.getElementById('message-input');

let myUsername = '';
let currentChatWith = null; // مع مين فاتح محادثة دلوقتي
let typingTimeout;

// تخزين الرسايل اللي وصلت لمحادثات مش مفتوحة دلوقتي (عشان لو حد فتحها بعدين)
const localCache = {};

// ===== الدخول =====
function joinChat() {
  const name = usernameInput.value.trim();
  if (!name) return;
  socket.emit('join', name);
}

joinBtn.addEventListener('click', joinChat);
usernameInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') joinChat();
});

socket.on('join-error', (msg) => {
  loginError.textContent = msg;
  loginError.classList.remove('hidden');
});

socket.on('join-success', (username) => {
  myUsername = username;
  loginScreen.classList.add('hidden');
  appScreen.classList.remove('hidden');
  myNameEl.textContent = `أنت: ${username}`;
});

// ===== قائمة المستخدمين =====
socket.on('user-list', (users) => {
  const others = users.filter(u => u !== myUsername);
  userListEl.innerHTML = '';

  if (others.length === 0) {
    userListEl.innerHTML = '<li class="empty-list">مفيش حد متصل دلوقتي</li>';
    return;
  }

  others.forEach(name => {
    const li = document.createElement('li');
    li.dataset.username = name;
    if (name === currentChatWith) li.classList.add('active');
    li.innerHTML = `
      <div class="user-avatar">${name.charAt(0).toUpperCase()}</div>
      <span class="user-name-text"></span>
    `;
    li.querySelector('.user-name-text').textContent = name;
    li.addEventListener('click', () => openChat(name));
    userListEl.appendChild(li);
  });
});

// ===== فتح محادثة =====
function openChat(withUser) {
  currentChatWith = withUser;

  // تحديث شكل القائمة (active state)
  document.querySelectorAll('.user-list li').forEach(li => {
    li.classList.toggle('active', li.dataset.username === withUser);
  });

  noChatEl.classList.add('hidden');
  activeChatEl.classList.remove('hidden');
  chatWithNameEl.textContent = withUser;
  typingIndicator.classList.add('hidden');

  socket.emit('open-chat', withUser);
  messageInput.focus();
}

socket.on('chat-history', ({ withUser, messages }) => {
  if (withUser !== currentChatWith) return;
  messagesEl.innerHTML = '';
  messages.forEach(msg => {
    appendMessage(msg, msg.sender === myUsername);
  });
});

// ===== إرسال رسالة =====
messageForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = messageInput.value.trim();
  if (!text || !currentChatWith) return;

  socket.emit('private-message', { to: currentChatWith, text });
  socket.emit('stop-typing', currentChatWith);
  messageInput.value = '';
});

socket.on('message-sent', (msg) => {
  if (msg.to === currentChatWith) {
    appendMessage(msg, true);
  }
});

// ===== استقبال رسالة =====
socket.on('private-message', (msg) => {
  if (msg.from === currentChatWith) {
    appendMessage(msg, false);
  }
  // لو مش فاتح المحادثة دي دلوقتي، ممكن تضيف هنا تنبيه/نقطة حمرا على اليوزر
});

// ===== مؤشر الكتابة =====
messageInput.addEventListener('input', () => {
  if (!currentChatWith) return;
  socket.emit('typing', currentChatWith);
  clearTimeout(typingTimeout);
  typingTimeout = setTimeout(() => {
    socket.emit('stop-typing', currentChatWith);
  }, 1000);
});

socket.on('typing', (fromUser) => {
  if (fromUser !== currentChatWith) return;
  typingIndicator.textContent = `${fromUser} بيكتب الآن...`;
  typingIndicator.classList.remove('hidden');
});

socket.on('stop-typing', (fromUser) => {
  if (fromUser !== currentChatWith) return;
  typingIndicator.classList.add('hidden');
});

// ===== عرض رسالة =====
function appendMessage(message, isMine) {
  const div = document.createElement('div');
  div.classList.add('message', isMine ? 'mine' : 'theirs');
  div.innerHTML = `
    <div class="text"></div>
    <div class="meta">${message.time}</div>
  `;
  div.querySelector('.text').textContent = message.text; // textContent لمنع XSS
  messagesEl.appendChild(div);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}
