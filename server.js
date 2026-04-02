const express = require('express');
const path = require('path');

const app = express();
const PORT = 3000;

const OLLAMA_URL = 'http://localhost:11434';
const MODEL = process.env.OLLAMA_MODEL || 'minimax-m2.5:cloud';

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Streaming chat endpoint
app.post('/api/chat', async (req, res) => {
    try {
        const { message, history } = req.body;
        if (!message) return res.status(400).json({ error: 'Message is required' });

        const messages = [
            { role: 'system', content: 'You are a helpful, concise AI assistant. Keep answers short and to the point unless asked for detail.' }
        ];

        if (history && Array.isArray(history)) {
            for (const msg of history) {
                messages.push({ role: msg.role, content: msg.content });
            }
        }
        messages.push({ role: 'user', content: message });

        // SSE headers
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        res.flushHeaders();

        const ollamaRes = await fetch(`${OLLAMA_URL}/api/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: MODEL,
                messages,
                stream: true,
                options: { num_predict: 1024, temperature: 0.7 }
            })
        });

        if (!ollamaRes.ok) {
            const errText = await ollamaRes.text();
            console.error('Ollama error:', errText);
            res.write(`data: ${JSON.stringify({ error: 'Ollama error. Is the model available?' })}\n\n`);
            res.write('data: [DONE]\n\n');
            return res.end();
        }

        const reader = ollamaRes.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop();
            for (const line of lines) {
                if (!line.trim()) continue;
                try {
                    const chunk = JSON.parse(line);
                    if (chunk.message && chunk.message.content) {
                        res.write(`data: ${JSON.stringify({ token: chunk.message.content })}\n\n`);
                    }
                    if (chunk.done) {
                        res.write('data: [DONE]\n\n');
                    }
                } catch (e) {}
            }
        }
        if (buffer.trim()) {
            try {
                const chunk = JSON.parse(buffer);
                if (chunk.message && chunk.message.content) {
                    res.write(`data: ${JSON.stringify({ token: chunk.message.content })}\n\n`);
                }
            } catch(e) {}
        }
        res.write('data: [DONE]\n\n');
        res.end();
    } catch (error) {
        console.error('Server error:', error.message);
        if (!res.headersSent) {
            res.status(500).json({ error: 'Could not connect to Ollama. Is it running?' });
        } else {
            res.write(`data: ${JSON.stringify({ error: 'Stream interrupted.' })}\n\n`);
            res.write('data: [DONE]\n\n');
            res.end();
        }
    }
});

app.get('/api/health', async (req, res) => {
    try {
        const r = await fetch(`${OLLAMA_URL}/api/tags`);
        const data = await r.json();
        res.json({ status: 'ok', models: data.models?.map(m => m.name) || [] });
    } catch {
        res.status(503).json({ status: 'error', message: 'Cannot reach Ollama' });
    }
});

app.listen(PORT, () => {
    console.log(`✨ Chatbot server running → http://localhost:${PORT}`);
    console.log(`🤖 Using Ollama model: ${MODEL}`);
});
