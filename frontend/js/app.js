// Application Logic
let currentChatId = null;
let chatHistory = [];
let isRecording = false;
let recognition = null;
let messageInput;
let isIncognitoMode = false;
let incognitoConversationHistory = [];

// ==========================================
// Utility Functions
// ==========================================

const showToast = (message, type = 'success') => {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    const icons = { success: 'fa-check', error: 'fa-xmark', warning: 'fa-exclamation', info: 'fa-info' };
    toast.innerHTML = `<i class="fas ${icons[type]}"></i><span>${message}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
        toast.style.animation = 'slideIn 0.3s ease reverse';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
};

const showError = (message) => {
    const errorDiv = document.getElementById('authError');
    if (errorDiv) {
        errorDiv.textContent = message;
        errorDiv.classList.add('show');
    }
};

const setButtonLoading = (btn, loading) => {
    const icon = btn.querySelector('i');
    if (loading) {
        btn.disabled = true;
        icon.className = 'fas fa-spinner loading-spinner';
    } else {
        btn.disabled = false;
        icon.className = icon.dataset.original || 'fa-sign-in-alt';
    }
};

// ==========================================
// Authentication
// ==========================================

const handleLogin = async (email, password) => {
    try {
        showError('');
        const response = await apiRequest('/auth/login', 'POST', { email, password });
        if (response.success) {
            setToken(response.data.token);
            setUser(response.data.user);
            showToast('Login successful!', 'success');
            showChatInterface();
        } else {
            showError(response.message);
        }
    } catch (error) {
        showError(error.message || 'Login failed');
    }
};

const handleRegister = async (username, email, password) => {
    try {
        showError('');
        if (password.length < 6) {
            showError('Password must be at least 6 characters');
            return;
        }
        const response = await apiRequest('/auth/register', 'POST', { username, email, password });
        if (response.success) {
            setToken(response.data.token);
            setUser(response.data.user);
            showToast('Registration successful!', 'success');
            showChatInterface();
        } else {
            showError(response.message);
        }
    } catch (error) {
        showError(error.message || 'Registration failed');
    }
};

const showChatInterface = () => {
    const user = getUser();
    document.getElementById('authContainer').classList.add('hidden');
    document.getElementById('chatContainer').classList.remove('hidden');
    if (user) {
        document.getElementById('userName').textContent = user.username || user.email;
        document.getElementById('userEmail').textContent = user.email;
        document.getElementById('userAvatar').textContent = (user.username || user.email).charAt(0).toUpperCase();
    }
    loadChats();
    showWelcomeMessage();
};

const showAuthInterface = () => {
    document.getElementById('authContainer').classList.remove('hidden');
    document.getElementById('chatContainer').classList.add('hidden');
};

const checkAuth = () => {
    if (getToken() && getUser()) {
        showChatInterface();
    } else {
        showAuthInterface();
    }
};

const handleLogout = () => {
    removeToken();
    showAuthInterface();
    showToast('Logged out successfully', 'success');
};

// ==========================================
// Chat History
// ==========================================

const loadChats = async () => {
    try {
        const response = await apiRequest('/chat', 'GET');
        if (response.success) {
            chatHistory = response.data.chats;
            renderChatHistory();
        }
    } catch (error) {
        console.error('Load chats error:', error);
    }
};

const loadChat = async (chatId) => {
    try {
        const response = await apiRequest(`/chat/${chatId}`, 'GET');
        if (response.success) return response.data.chat;
    } catch (error) {
        showToast('Failed to load chat', 'error');
    }
};

const selectChat = async (chatId) => {
    const chat = await loadChat(chatId);
    if (chat) {
        currentChatId = chatId;
        clearMessages();
        chat.messages.forEach(msg => renderMessage(msg.role, msg.content, false));
        scrollToBottom();
        renderChatHistory();
    }
};

const startNewChat = () => {
    currentChatId = null;
    clearMessages();
    showWelcomeMessage();
    renderChatHistory();
    if (isIncognitoMode) {
        incognitoConversationHistory = [];
    }
};

const toggleIncognitoMode = () => {
    isIncognitoMode = !isIncognitoMode;
    const incognitoIcon = document.getElementById('incognitoIcon');
    const incognitoBanner = document.getElementById('incognitoBanner');
    
    if (isIncognitoMode) {
        incognitoIcon.className = 'fas fa-eye-slash';
        incognitoBanner.classList.remove('hidden');
        showToast('Incognito Mode enabled - Messages won\'t be saved', 'info');
    } else {
        incognitoIcon.className = 'fas fa-eye';
        incognitoBanner.classList.add('hidden');
        incognitoConversationHistory = [];
        showToast('Normal Mode enabled - Messages will be saved', 'info');
    }
};

// ==========================================
// Messages
// ==========================================

const clearMessages = () => {
    const container = document.getElementById('messagesContainer');
    if (container) container.innerHTML = '';
};

const showWelcomeMessage = () => {
    const container = document.getElementById('messagesContainer');
    container.innerHTML = `
        <div class="welcome-screen">
            <div class="welcome-icon">
                <i class="fas fa-brain"></i>
            </div>
            <h1>How can I help you today?</h1>
            <p>Ask me anything - I can help with coding, writing, analysis, answering questions, and much more.</p>
            <div class="quick-prompts">
                <button class="prompt-btn" onclick="askSuggestion('Explain quantum computing in simple terms')">
                    <i class="fas fa-atom"></i>
                    Explain quantum computing
                </button>
                <button class="prompt-btn" onclick="askSuggestion('Help me write a Python function')">
                    <i class="fas fa-code"></i>
                    Help me with code
                </button>
                <button class="prompt-btn" onclick="askSuggestion('What are the key events of World War II?')">
                    <i class="fas fa-book"></i>
                    History summary
                </button>
                <button class="prompt-btn" onclick="askSuggestion('How does photosynthesis work?')">
                    <i class="fas fa-leaf"></i>
                    Science concepts
                </button>
            </div>
        </div>
    `;
};

const formatMessage = (content) => {
    let formatted = content.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    formatted = formatted.replace(/```(\w+)?\n([\s\S]*?)```/g, (match, lang, code) => {
        const codeId = 'code-' + Math.random().toString(36).substr(2, 9);
        return `<pre id="${codeId}"><code>${code.trim()}</code><button class="copy-btn" onclick="copyCode('${codeId}')"><i class="fas fa-copy"></i></button></pre>`;
    });
    formatted = formatted.replace(/`([^`]+)`/g, '<code>$1</code>');
    formatted = formatted.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    formatted = formatted.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    formatted = formatted.replace(/\n/g, '<br>');
    return formatted;
};

const copyCode = async (codeId) => {
    const pre = document.getElementById(codeId);
    const code = pre.querySelector('code').textContent;
    try {
        await navigator.clipboard.writeText(code);
        showToast('Code copied!', 'success');
    } catch (error) {
        showToast('Failed to copy', 'error');
    }
};

const renderMessage = (role, content, animate = true) => {
    const container = document.getElementById('messagesContainer');
    const welcome = container.querySelector('.welcome-screen');
    if (welcome) welcome.remove();

    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${role === 'user' ? 'user' : 'bot'}`;
    messageDiv.innerHTML = `
        <div class="message-avatar">
            <i class="fas ${role === 'user' ? 'fa-user' : 'fa-robot'}"></i>
        </div>
        <div class="message-content">
            <div class="message-text">${formatMessage(content)}</div>
        </div>
    `;
    if (animate) messageDiv.style.animation = 'fadeIn 0.3s ease';
    container.appendChild(messageDiv);
    scrollToBottom();
    return messageDiv;
};

const renderTypingIndicator = () => {
    const container = document.getElementById('messagesContainer');
    const typingDiv = document.createElement('div');
    typingDiv.className = 'typing';
    typingDiv.id = 'typingIndicator';
    typingDiv.innerHTML = `
        <div class="message-avatar"><i class="fas fa-robot"></i></div>
        <div class="typing-dots"><div class="typing-dot"></div><div class="typing-dot"></div><div class="typing-dot"></div></div>
    `;
    container.appendChild(typingDiv);
    scrollToBottom();
};

const removeTypingIndicator = () => {
    const indicator = document.getElementById('typingIndicator');
    if (indicator) indicator.remove();
};

const scrollToBottom = () => {
    const container = document.getElementById('messagesContainer');
    if (container) setTimeout(() => container.scrollTop = container.scrollHeight, 100);
};

const sendMessage = async (message) => {
    if (isIncognitoMode) {
        return await sendIncognitoMessage(message);
    }
    const response = await apiRequest('/chat', 'POST', { message, chatId: currentChatId });
    if (response.success) {
        currentChatId = response.data.chatId;
        if (!chatHistory.find(c => c._id === currentChatId)) loadChats();
        return response.data;
    } else {
        throw new Error(response.message);
    }
};

const sendIncognitoMessage = async (message) => {
    const response = await apiRequest('/chat/incognito', 'POST', { 
        message, 
        conversationHistory: incognitoConversationHistory 
    });
    if (response.success) {
        incognitoConversationHistory.push({ role: 'user', content: message });
        incognitoConversationHistory.push({ role: 'assistant', content: response.data.response });
        return { response: response.data.response };
    } else {
        throw new Error(response.message);
    }
};

const askSuggestion = (text) => {
    const textarea = document.getElementById('messageInput');
    if (textarea) {
        textarea.value = text;
        document.getElementById('chatForm').dispatchEvent(new Event('submit'));
    }
};

const handleChatSubmit = async (e) => {
    e.preventDefault();
    const messageInput = document.getElementById('messageInput');
    const sendBtn = document.getElementById('sendBtn');
    const message = messageInput.value.trim();

    if (!message) {
        showToast('Please enter a message', 'warning');
        return;
    }

    messageInput.disabled = true;
    sendBtn.disabled = true;
    renderMessage('user', message);
    messageInput.value = '';
    messageInput.style.height = 'auto';
    renderTypingIndicator();

    try {
        const data = await sendMessage(message);
        removeTypingIndicator();
        renderMessage('assistant', data.response);
    } catch (error) {
        removeTypingIndicator();
        showToast(error.message || 'Failed to get response', 'error');
    } finally {
        messageInput.disabled = false;
        sendBtn.disabled = false;
        messageInput.focus();
    }
};

// ==========================================
// Chat History Rendering
// ==========================================

const renderChatHistory = () => {
    const chatList = document.getElementById('chatHistoryList');
    if (!chatList) return;

    if (chatHistory.length === 0) {
        chatList.innerHTML = '<p style="text-align:center;color:var(--text-muted);padding:20px;font-size:13px;">No chats yet</p>';
        return;
    }

    chatList.innerHTML = chatHistory.map(chat => `
        <div class="chat-item ${chat._id === currentChatId ? 'active' : ''}" data-chat-id="${chat._id}">
            <i class="fas fa-thumbtack pin-icon ${chat.isPinned ? 'pinned' : ''}" onclick="event.stopPropagation(); togglePinChat('${chat._id}')" title="${chat.isPinned ? 'Unpin' : 'Pin'}"></i>
            <i class="fas fa-comment chat-icon"></i>
            <span onclick="selectChat('${chat._id}')">${chat.title}</span>
            <div class="chat-actions">
                <button class="chat-action-btn" onclick="event.stopPropagation(); showRenameModal('${chat._id}', '${chat.title.replace(/'/g, "\\'")}')" title="Rename">
                    <i class="fas fa-pen"></i>
                </button>
                <button class="chat-action-btn" onclick="event.stopPropagation(); shareChat('${chat._id}')" title="Share">
                    <i class="fas fa-share"></i>
                </button>
                <button class="chat-action-btn delete" onclick="event.stopPropagation(); deleteChatItem('${chat._id}')" title="Delete">
                    <i class="fas fa-trash"></i>
                </button>
            </div>
        </div>
    `).join('');
};

const togglePinChat = async (chatId) => {
    try {
        const response = await apiRequest(`/chat/${chatId}/pin`, 'PATCH');
        if (response.success) {
            const chat = chatHistory.find(c => c._id === chatId);
            if (chat) chat.isPinned = response.data.isPinned;
            renderChatHistory();
            showToast(response.data.isPinned ? 'Chat pinned' : 'Chat unpinned', 'success');
        }
    } catch (error) {
        showToast('Failed to toggle pin', 'error');
    }
};

const showRenameModal = (chatId, currentTitle) => {
    const modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.innerHTML = `
        <div class="modal-content">
            <h3>Rename Chat</h3>
            <input type="text" id="renameInput" value="${currentTitle}" placeholder="Enter new name..." />
            <div class="modal-actions">
                <button class="modal-btn cancel" onclick="closeModal(this)">Cancel</button>
                <button class="modal-btn confirm" onclick="renameChatItem('${chatId}')">Rename</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
    setTimeout(() => document.getElementById('renameInput').focus(), 100);
    document.getElementById('renameInput').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') renameChatItem(chatId);
    });
};

const closeModal = (btn) => btn.closest('.modal-overlay').remove();

const renameChatItem = async (chatId) => {
    const input = document.getElementById('renameInput');
    const newTitle = input.value.trim();
    if (!newTitle) {
        showToast('Title cannot be empty', 'warning');
        return;
    }
    try {
        const response = await apiRequest(`/chat/${chatId}/rename`, 'PATCH', { title: newTitle });
        if (response.success) {
            const chat = chatHistory.find(c => c._id === chatId);
            if (chat) chat.title = newTitle;
            renderChatHistory();
            closeModal(document.querySelector('.modal-content'));
            showToast('Chat renamed', 'success');
        }
    } catch (error) {
        showToast('Failed to rename chat', 'error');
    }
};

const shareChat = async (chatId) => {
    try {
        const response = await apiRequest(`/chat/${chatId}/share`, 'PATCH');
        if (response.success) {
            const shareUrl = response.data.shareUrl;
            const modal = document.createElement('div');
            modal.className = 'modal-overlay';
            modal.innerHTML = `
                <div class="modal-content">
                    <h3>Share Chat</h3>
                    <p>Copy this link to share your chat:</p>
                    <div class="share-url-box">
                        <input type="text" id="shareUrlInput" value="${shareUrl}" readonly />
                        <button class="copy-share-btn" onclick="copyShareLink()"><i class="fas fa-copy"></i></button>
                    </div>
                    <div class="modal-actions">
                        <button class="modal-btn confirm" onclick="closeModal(this)">Done</button>
                    </div>
                </div>
            `;
            document.body.appendChild(modal);
            showToast('Share link generated', 'success');
        }
    } catch (error) {
        showToast('Failed to share chat', 'error');
    }
};

const copyShareLink = async () => {
    const input = document.getElementById('shareUrlInput');
    try {
        await navigator.clipboard.writeText(input.value);
        showToast('Link copied!', 'success');
    } catch (error) {
        input.select();
        document.execCommand('copy');
        showToast('Link copied!', 'success');
    }
};

const deleteChatItem = async (chatId) => {
    const modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.innerHTML = `
        <div class="modal-content">
            <h3>Delete Chat</h3>
            <p>Are you sure you want to delete this chat? This action cannot be undone.</p>
            <div class="modal-actions">
                <button class="modal-btn cancel" onclick="closeModal(this)">Cancel</button>
                <button class="modal-btn delete" onclick="confirmDeleteChat('${chatId}')">Delete</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
};

const confirmDeleteChat = async (chatId) => {
    try {
        const response = await apiRequest(`/chat/${chatId}`, 'DELETE', null, true);
        if (response.success) {
            chatHistory = chatHistory.filter(c => c._id !== chatId);
            if (currentChatId === chatId) {
                currentChatId = null;
                clearMessages();
                showWelcomeMessage();
            }
            renderChatHistory();
            closeModal(document.querySelector('.modal-content'));
            showToast('Chat deleted', 'success');
        }
    } catch (error) {
        showToast('Failed to delete chat', 'error');
    }
};

// ==========================================
// Theme
// ==========================================

const toggleTheme = () => {
    const html = document.documentElement;
    const themeIcon = document.getElementById('themeIcon');
    if (html.getAttribute('data-theme') === 'light') {
        html.removeAttribute('data-theme');
        themeIcon.className = 'fas fa-moon';
        localStorage.setItem('theme', 'dark');
    } else {
        html.setAttribute('data-theme', 'light');
        themeIcon.className = 'fas fa-sun';
        localStorage.setItem('theme', 'light');
    }
};

const loadTheme = () => {
    if (localStorage.getItem('theme') === 'light') {
        document.documentElement.setAttribute('data-theme', 'light');
        document.getElementById('themeIcon').className = 'fas fa-sun';
    }
};

// ==========================================
// Sidebar
// ==========================================

const toggleSidebar = () => document.querySelector('.sidebar').classList.toggle('open');

const togglePassword = (inputId, icon) => {
    const input = document.getElementById(inputId);
    if (input.type === 'password') {
        input.type = 'text';
        icon.className = 'fas fa-eye-slash';
    } else {
        input.type = 'password';
        icon.className = 'fas fa-eye';
    }
};

// ==========================================
// Voice Input
// ==========================================

const voiceInput = () => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
        showToast('Voice input not supported', 'error');
        return;
    }
    if (isRecording) {
        if (recognition) recognition.stop();
        isRecording = false;
        document.getElementById('voiceBtn').innerHTML = '<i class="fas fa-microphone"></i>';
        return;
    }
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = true;
    recognition.continuous = false;
    isRecording = true;
    document.getElementById('voiceBtn').innerHTML = '<i class="fas fa-stop" style="color:var(--error)"></i>';
    recognition.onresult = (event) => {
        const transcript = Array.from(event.results).map(r => r[0].transcript).join('');
        messageInput.value = transcript;
    };
    recognition.onerror = () => {
        isRecording = false;
        document.getElementById('voiceBtn').innerHTML = '<i class="fas fa-microphone"></i>';
        showToast('Voice error', 'error');
    };
    recognition.onend = () => {
        isRecording = false;
        document.getElementById('voiceBtn').innerHTML = '<i class="fas fa-microphone"></i>';
    };
    recognition.start();
};

// ==========================================
// Event Listeners
// ==========================================

document.addEventListener('DOMContentLoaded', () => {
    // Auth tabs
    document.querySelectorAll('.auth-tab').forEach(tab => {
        tab.addEventListener('click', () => {
            document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
            document.querySelectorAll('.auth-form').forEach(f => f.classList.remove('active'));
            tab.classList.add('active');
            document.getElementById(tab.dataset.tab + 'Form').classList.add('active');
        });
    });

    // Login form
    document.getElementById('loginForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('loginBtn');
        btn.disabled = true;
        btn.innerHTML = '<span>Signing in...</span>';
        await handleLogin(
            document.getElementById('loginEmail').value,
            document.getElementById('loginPassword').value
        );
        btn.disabled = false;
        btn.innerHTML = '<span>Sign In</span><i class="fas fa-arrow-right"></i>';
    });

    // Register form
    document.getElementById('registerForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('registerBtn');
        btn.disabled = true;
        btn.innerHTML = '<span>Creating...</span>';
        await handleRegister(
            document.getElementById('registerUsername').value,
            document.getElementById('registerEmail').value,
            document.getElementById('registerPassword').value
        );
        btn.disabled = false;
        btn.innerHTML = '<span>Create Account</span><i class="fas fa-arrow-right"></i>';
    });

    // Chat form
    document.getElementById('chatForm').addEventListener('submit', handleChatSubmit);

    // Message input
    messageInput = document.getElementById('messageInput');
    messageInput.addEventListener('input', () => {
        messageInput.style.height = 'auto';
        messageInput.style.height = Math.min(messageInput.scrollHeight, 200) + 'px';
    });
    messageInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            document.getElementById('chatForm').dispatchEvent(new Event('submit'));
        }
    });

    // Buttons
    document.getElementById('newChatBtn').addEventListener('click', startNewChat);
    document.getElementById('logoutBtn').addEventListener('click', handleLogout);
    document.getElementById('toggleTheme').addEventListener('click', toggleTheme);
    document.getElementById('toggleSidebar').addEventListener('click', toggleSidebar);
    document.getElementById('voiceBtn').addEventListener('click', voiceInput);
    document.getElementById('incognitoBtn').addEventListener('click', toggleIncognitoMode);

    // Close sidebar on outside click
    document.addEventListener('click', (e) => {
        const sidebar = document.querySelector('.sidebar');
        const toggle = document.getElementById('toggleSidebar');
        if (sidebar && toggle && !sidebar.contains(e.target) && !toggle.contains(e.target)) {
            sidebar.classList.remove('open');
        }
    });

    // Initialize
    loadTheme();
    checkAuth();
});
