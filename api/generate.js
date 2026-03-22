// Vercel Serverless Function — proxies AI requests to keep API keys secure
// Accepts: { provider, model, apiKey, prompt, images[] }
// Returns: { text: "..." }

export default async function handler(req, res) {
    // Only allow POST
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    try {
        const { provider, model, apiKey, prompt, images } = req.body;

        // Use env var if no key provided, fallback to request key
        const resolvedKey = getApiKey(provider, apiKey);

        if (!resolvedKey) {
            return res.status(400).json({ error: 'No API key configured for ' + provider });
        }

        let result;

        switch (provider) {
            case 'gemini':
                result = await callGemini(model, resolvedKey, prompt, images);
                break;
            case 'openai':
                result = await callOpenAI(model, resolvedKey, prompt, images);
                break;
            case 'anthropic':
                result = await callAnthropic(model, resolvedKey, prompt, images);
                break;
            default:
                return res.status(400).json({ error: 'Unknown provider: ' + provider });
        }

        return res.status(200).json({ text: result });

    } catch (err) {
        console.error('API Error:', err);
        return res.status(500).json({ error: err.message || 'Internal server error' });
    }
}

// ============ KEY RESOLUTION ============
// Priority: env var > user-provided key
function getApiKey(provider, userKey) {
    const envKeys = {
        gemini: process.env.GEMINI_API_KEY,
        openai: process.env.OPENAI_API_KEY,
        anthropic: process.env.ANTHROPIC_API_KEY
    };
    return envKeys[provider] || userKey || '';
}

// ============ GEMINI ============
async function callGemini(model, apiKey, prompt, images) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

    const parts = [];

    // Add images first
    if (images && images.length > 0) {
        for (const img of images) {
            if (img && img.startsWith('data:')) {
                const mimeType = img.split(';')[0].split(':')[1];
                const data = img.split(',')[1];
                parts.push({ inlineData: { mimeType, data } });
            }
        }
    }

    // Add text prompt
    parts.push({ text: prompt });

    const body = {
        contents: [{ parts }],
        generationConfig: {
            temperature: 0.8,
            maxOutputTokens: 8192
        }
    };

    const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    });

    if (!response.ok) {
        const err = await response.json();
        throw new Error(err.error?.message || `Gemini API error: ${response.status}`);
    }

    const data = await response.json();
    return data.candidates?.[0]?.content?.parts?.[0]?.text || '';
}

// ============ OPENAI ============
async function callOpenAI(model, apiKey, prompt, images) {
    const url = 'https://api.openai.com/v1/chat/completions';

    const content = [];

    // Add images
    if (images && images.length > 0) {
        for (const img of images) {
            if (img) {
                content.push({ type: 'image_url', image_url: { url: img } });
            }
        }
    }

    // Add text
    content.push({ type: 'text', text: prompt });

    const body = {
        model,
        messages: [{ role: 'user', content }],
        temperature: 0.8,
        max_tokens: 8192
    };

    const response = await fetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify(body)
    });

    if (!response.ok) {
        const err = await response.json();
        throw new Error(err.error?.message || `OpenAI API error: ${response.status}`);
    }

    const data = await response.json();
    return data.choices?.[0]?.message?.content || '';
}

// ============ ANTHROPIC ============
async function callAnthropic(model, apiKey, prompt, images) {
    const url = 'https://api.anthropic.com/v1/messages';

    const content = [];

    // Add images
    if (images && images.length > 0) {
        for (const img of images) {
            if (img && img.startsWith('data:')) {
                const mediaType = img.split(';')[0].split(':')[1];
                const data = img.split(',')[1];
                content.push({
                    type: 'image',
                    source: { type: 'base64', media_type: mediaType, data }
                });
            }
        }
    }

    // Add text
    content.push({ type: 'text', text: prompt });

    const body = {
        model,
        max_tokens: 8192,
        messages: [{ role: 'user', content }]
    };

    const response = await fetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01'
        },
        body: JSON.stringify(body)
    });

    if (!response.ok) {
        const err = await response.json();
        throw new Error(err.error?.message || `Anthropic API error: ${response.status}`);
    }

    const data = await response.json();
    return data.content?.[0]?.text || '';
}
