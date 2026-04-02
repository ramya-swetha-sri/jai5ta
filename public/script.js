const chatForm = document.getElementById('chat-form');
const messageInput = document.getElementById('message-input');
const sendBtn = document.getElementById('send-btn');
const chatContainer = document.getElementById('chat-container');
const newChatBtn = document.querySelector('.new-chat-btn');

let isWaitingForResponse = false;
// Generate a unique session ID for this chat tab
let sessionId = 'session_' + Math.random().toString(36).substr(2, 9);

// Handle Input enable/disable
messageInput.addEventListener('input', () => {
    sendBtn.disabled = messageInput.value.trim() === '' || isWaitingForResponse;
});

// New Chat Button
newChatBtn.addEventListener('click', () => {
    // Clear the chat container keeping only the welcome screen
    const welcomeScreen = document.querySelector('.welcome-screen');
    chatContainer.innerHTML = '';
    
    // Generate new session ID
    sessionId = 'session_' + Math.random().toString(36).substr(2, 9);
    
    if (welcomeScreen) {
        welcomeScreen.style.display = 'flex';
        chatContainer.appendChild(welcomeScreen);
    } else {
        chatContainer.innerHTML = `
            <div class="welcome-screen">
                <div class="ai-avatar-large">✨</div>
                <h1>How can I help you today?</h1>
                <p class="subtitle">Ask me anything in a new chat session.</p>
            </div>
        `;
    }
    messageInput.value = '';
    messageInput.focus();
});

// Submit Form
chatForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = messageInput.value.trim();
    if (!text || isWaitingForResponse) return;

    // Send user message
    appendMessage(text, 'user');
    messageInput.value = '';
    sendBtn.disabled = true;
    isWaitingForResponse = true;

    // Hide welcome screen if present
    const welcomeScreen = document.querySelector('.welcome-screen');
    if (welcomeScreen) welcomeScreen.style.display = 'none';

    // Show loading
    const typingId = showTypingIndicator();

    // Call API
    try {
        const response = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: text, sessionId })
        });

        const data = await response.json();
        
        removeTypingIndicator(typingId);
        
        if (response.ok) {
            appendMessage(data.response, 'ai');
        } else {
            appendMessage(data.error || 'Oops, something went wrong!', 'ai');
        }
    } catch (err) {
        console.error(err);
        removeTypingIndicator(typingId);
        appendMessage('Connection error. Is the server running?', 'ai');
    } finally {
        isWaitingForResponse = false;
        if (messageInput.value.trim().length > 0) {
            sendBtn.disabled = false;
        }
        messageInput.focus();
    }
});

function appendMessage(text, sender) {
    const wrapper = document.createElement('div');
    wrapper.classList.add('message-wrapper', sender);
    
    // Convert markdown roughly if needed, for simplicity we just set textContent
    // In a full app, you might use a library like marked.js here
    const contentHtml = escapeHTML(text).replace(/\n/g, '<br/>');

    wrapper.innerHTML = `
        <div class="avatar">${sender === 'user' ? '👤' : '✨'}</div>
        <div class="message-bubble">${contentHtml}</div>
    `;

    chatContainer.appendChild(wrapper);
    scrollToBottom();
}

function showTypingIndicator() {
    const id = 'typing-' + Date.now();
    const wrapper = document.createElement('div');
    wrapper.classList.add('message-wrapper', 'ai');
    wrapper.id = id;

    wrapper.innerHTML = `
        <div class="avatar">✨</div>
        <div class="message-bubble typing-indicator">
            <div class="dot"></div><div class="dot"></div><div class="dot"></div>
        </div>
    `;
    
    chatContainer.appendChild(wrapper);
    scrollToBottom();
    return id;
}

function removeTypingIndicator(id) {
    const indicator = document.getElementById(id);
    if (indicator) indicator.remove();
}

function scrollToBottom() {
    chatContainer.scrollTop = chatContainer.scrollHeight;
}

// Security: basic HTML escaping to prevent XSS
function escapeHTML(str) {
    return str.replace(/[&<>'"]/g, 
        tag => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            "'": '&#39;',
            '"': '&quot;'
        }[tag])
    );
}

// Auto focus input on load
window.onload = () => messageInput.focus();
