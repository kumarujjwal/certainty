// ============ PROVIDER CONFIG (display only — no API calls from frontend) ============
var PROVIDERS = {
    gemini: {
        name: 'Google Gemini',
        models: [
            { id: 'gemini-3.1-pro-preview', label: 'Gemini 3.1 Pro' },
            { id: 'gemini-3-flash-preview', label: 'Gemini 3 Flash' },
            { id: 'gemini-3.1-flash-lite-preview', label: 'Gemini 3.1 Flash Lite' }
        ]
    },
    openai: {
        name: 'OpenAI (ChatGPT)',
        models: [
            { id: 'gpt-4.1', label: 'GPT-4.1 (Latest)' },
            { id: 'gpt-4.1-mini', label: 'GPT-4.1 Mini' },
            { id: 'gpt-4.1-nano', label: 'GPT-4.1 Nano' },
            { id: 'gpt-4o', label: 'GPT-4o' },
            { id: 'gpt-4o-mini', label: 'GPT-4o Mini' },
            { id: 'o3-mini', label: 'o3-mini (Reasoning)' }
        ]
    },
    anthropic: {
        name: 'Anthropic Claude',
        models: [
            { id: 'claude-opus-4-6', label: 'Claude Opus 4.6 (Latest)' },
            { id: 'claude-sonnet-4-6', label: 'Claude Sonnet 4.6' },
            { id: 'claude-haiku-4-5-20251001', label: 'Claude Haiku 4.5' }
        ]
    }
};

// ============ STATE ============
var settings = JSON.parse(localStorage.getItem('pe_settings') || 'null') || {
    provider: 'gemini',
    model: 'gemini-3.1-pro-preview',
    apiKey: ''
};
// Migrate old key
if (!settings.apiKey && localStorage.getItem('gemini_key')) {
    settings.apiKey = localStorage.getItem('gemini_key');
    localStorage.removeItem('gemini_key');
    localStorage.setItem('pe_settings', JSON.stringify(settings));
}

var productImages = { primary: null };
var resultData = { positioning: '', rationale: '', positionLine: '', ideas: [] };
var savedData = JSON.parse(localStorage.getItem('pe_formdata') || 'null') || null;

// ============ SAVE / RESTORE FORM DATA ============
function saveFormData() {
    var data = {
        myDesc: document.getElementById('myDesc').value,
        primaryImage: productImages.primary,
        competitors: []
    };
    var cards = document.querySelectorAll('#compList .input-card');
    for (var i = 0; i < cards.length; i++) {
        var idx = cards[i].getAttribute('data-comp-id');
        data.competitors.push({
            desc: document.getElementById('cDesc' + idx).value,
            image: productImages['comp' + idx] || null
        });
    }
    try {
        localStorage.setItem('pe_formdata', JSON.stringify(data));
    } catch (e) {
        // storage full — skip images
        data.primaryImage = null;
        for (var i = 0; i < data.competitors.length; i++) data.competitors[i].image = null;
        localStorage.setItem('pe_formdata', JSON.stringify(data));
    }
}

function restoreFormData() {
    if (!savedData) return;
    document.getElementById('myDesc').value = savedData.myDesc || '';
    if (savedData.primaryImage) {
        productImages.primary = savedData.primaryImage;
        var thumb = document.getElementById('myThumb');
        thumb.src = savedData.primaryImage;
        thumb.style.display = '';
        document.getElementById('myImgBtn').classList.add('done');
    }
    // Restore competitors — remove default empty ones, recreate with data
    var compList = document.getElementById('compList');
    compList.innerHTML = '';
    nextCompId = 0;
    for (var i = 0; i < savedData.competitors.length; i++) {
        addComp();
        var idx = nextCompId - 1;
        var comp = savedData.competitors[i];
        document.getElementById('cDesc' + idx).value = comp.desc || '';
        if (comp.image) {
            productImages['comp' + idx] = comp.image;
            var cThumb = document.getElementById('cThumb' + idx);
            cThumb.src = comp.image;
            cThumb.style.display = '';
            document.getElementById('cImgBtn' + idx).classList.add('done');
        }
    }
}

// Auto-save on any input change
document.addEventListener('input', function(e) {
    if (e.target.closest('#inputView')) saveFormData();
});

// ============ INIT UI ============
function updateStatusUI() {
    var dot = document.getElementById('statusDot');
    var text = document.getElementById('statusText');
    if (settings.apiKey) {
        dot.classList.add('ok');
        text.textContent = 'Connected to ' + PROVIDERS[settings.provider].name;
    } else {
        dot.classList.remove('ok');
        text.textContent = 'No API key configured';
    }
}

function initUI() {
    document.getElementById('providerSelect').value = settings.provider;
    onProviderChange();
    document.getElementById('modelSelect').value = settings.model;
    document.getElementById('settingsKeyInput').value = settings.apiKey;
    updateStatusUI();

    if (settings.apiKey) {
        document.getElementById('welcomeView').style.display = 'none';
        document.getElementById('appContainer').style.display = '';
    }
}
initUI();

// ============ SETTINGS PANEL ============
function toggleSettings() {
    document.getElementById('settingsPanel').classList.toggle('open');
}

function onProviderChange() {
    var provider = document.getElementById('providerSelect').value;
    var modelSelect = document.getElementById('modelSelect');
    var models = PROVIDERS[provider].models;
    modelSelect.innerHTML = '';
    for (var i = 0; i < models.length; i++) {
        var opt = document.createElement('option');
        opt.value = models[i].id;
        opt.textContent = models[i].label;
        modelSelect.appendChild(opt);
    }
}

function saveSettings() {
    settings.provider = document.getElementById('providerSelect').value;
    settings.model = document.getElementById('modelSelect').value;
    settings.apiKey = document.getElementById('settingsKeyInput').value.trim();
    localStorage.setItem('pe_settings', JSON.stringify(settings));
    updateStatusUI();

    if (settings.apiKey) {
        document.getElementById('welcomeView').style.display = 'none';
        document.getElementById('appContainer').style.display = '';
        testConnection();
    }
}

function clearSettings() {
    if (!confirm('Clear API key and settings?')) return;
    settings.apiKey = '';
    document.getElementById('settingsKeyInput').value = '';
    localStorage.setItem('pe_settings', JSON.stringify(settings));
    updateStatusUI();
}

async function testConnection() {
    var dot = document.getElementById('statusDot');
    var text = document.getElementById('statusText');

    text.textContent = 'Testing connection...';
    dot.classList.remove('ok');

    try {
        var res = await fetch('/api/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                provider: settings.provider,
                model: settings.model,
                apiKey: settings.apiKey,
                prompt: 'Say "connected" in one word.',
                images: []
            })
        });
        if (res.ok) {
            dot.classList.add('ok');
            text.textContent = 'Connected to ' + PROVIDERS[settings.provider].name;
        } else {
            var err = await res.json();
            dot.classList.remove('ok');
            text.textContent = 'Failed: ' + (err.error || res.status);
        }
    } catch (e) {
        dot.classList.remove('ok');
        text.textContent = 'Error: ' + e.message;
    }
}

// ============ COMPETITORS ============
var nextCompId = 0;

function getCompCards() {
    return document.querySelectorAll('#compList .input-card');
}

function updateAddBtn() {
    document.getElementById('addBtn').style.display = getCompCards().length >= 5 ? 'none' : '';
}

function addComp() {
    if (getCompCards().length >= 5) return;
    var idx = nextCompId++;
    var canRemove = getCompCards().length >= 3;
    var div = document.createElement('div');
    div.className = 'input-card';
    div.setAttribute('data-comp-id', idx);
    div.innerHTML = '<div class="input-card-label"><span>Competitor ' + (getCompCards().length + 1) + '</span>' +
        '<span>' +
        '<button class="clear-card" onclick="clearComp(this)" style="margin-right:0.5rem;">Clear</button>' +
        (canRemove ? '<button class="remove-card" onclick="removeComp(this)">&times;</button>' : '') +
        '</span></div>' +
        '<textarea id="cDesc' + idx + '" rows="4" placeholder="Paste or type competitor details — name, features, price, anything you have"></textarea>' +
        '<div class="image-row">' +
        '<label class="img-upload-btn" id="cImgBtn' + idx + '">' +
        '+ Image' +
        '<input type="file" accept="image/*" onchange="onImg(this,\'comp' + idx + '\')">' +
        '</label>' +
        '<img class="img-thumb" id="cThumb' + idx + '" style="display:none">' +
        '</div>';
    document.getElementById('compList').appendChild(div);
    updateAddBtn();
}

function removeComp(btn) {
    var card = btn.closest('.input-card');
    var idx = card.getAttribute('data-comp-id');
    delete productImages['comp' + idx];
    card.remove();
    updateAddBtn();
}

// ============ CLEAR FUNCTIONS ============
function clearPrimary() {
    if (!confirm('Clear your product data?')) return;
    document.getElementById('myDesc').value = '';
    document.getElementById('myThumb').style.display = 'none';
    document.getElementById('myImgBtn').classList.remove('done');
    productImages.primary = null;
    saveFormData();
}

function clearComp(btn) {
    if (!confirm('Clear this competitor data?')) return;
    var card = btn.closest('.input-card');
    var idx = card.getAttribute('data-comp-id');
    document.getElementById('cDesc' + idx).value = '';
    document.getElementById('cThumb' + idx).style.display = 'none';
    document.getElementById('cImgBtn' + idx).classList.remove('done');
    delete productImages['comp' + idx];
    saveFormData();
}

function clearAll() {
    if (!confirm('Clear ALL product and competitor data? This cannot be undone.')) return;
    document.getElementById('myDesc').value = '';
    document.getElementById('myThumb').style.display = 'none';
    document.getElementById('myImgBtn').classList.remove('done');
    productImages.primary = null;
    var cards = document.querySelectorAll('#compList .input-card');
    for (var i = 0; i < cards.length; i++) {
        var idx = cards[i].getAttribute('data-comp-id');
        document.getElementById('cDesc' + idx).value = '';
        document.getElementById('cThumb' + idx).style.display = 'none';
        document.getElementById('cImgBtn' + idx).classList.remove('done');
        delete productImages['comp' + idx];
    }
    localStorage.removeItem('pe_formdata');
}

// ============ IMAGE UPLOAD ============
function onImg(input, key) {
    var file = input.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function(e) {
        productImages[key] = e.target.result;
        if (key === 'primary') {
            var thumb = document.getElementById('myThumb');
            thumb.src = e.target.result;
            thumb.style.display = '';
            document.getElementById('myImgBtn').classList.add('done');
        } else {
            var id = key.replace('comp', '');
            var thumb = document.getElementById('cThumb' + id);
            thumb.src = e.target.result;
            thumb.style.display = '';
            document.getElementById('cImgBtn' + id).classList.add('done');
        }
        saveFormData();
    };
    reader.readAsDataURL(file);
}

// ============ VIEWS ============
function showView(id) {
    var views = document.querySelectorAll('.view');
    for (var i = 0; i < views.length; i++) views[i].classList.remove('active');
    document.getElementById(id).classList.add('active');
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function showError(msg) {
    var bar = document.getElementById('errorBar');
    bar.textContent = msg;
    bar.classList.add('show');
    setTimeout(function() { bar.classList.remove('show'); }, 4000);
}

// ============ API CALL (goes through our backend) ============
async function callAI(prompt, images) {
    var res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            provider: settings.provider,
            model: settings.model,
            apiKey: settings.apiKey,
            prompt: prompt,
            images: images || []
        })
    });
    if (!res.ok) {
        var err = await res.json();
        throw new Error(err.error || 'API request failed');
    }
    var data = await res.json();
    return data.text;
}

// ============ PHASE 1: FIND THE ONE POSITION ============
async function analyze() {
    var myDesc = document.getElementById('myDesc').value.trim();

    if (!myDesc) { showError('Please describe your product.'); return; }
    if (!settings.apiKey) { toggleSettings(); return; }

    var comps = [];
    var cards = document.querySelectorAll('#compList .input-card');
    for (var i = 0; i < cards.length; i++) {
        var idx = cards[i].getAttribute('data-comp-id');
        var descEl = document.getElementById('cDesc' + idx);
        var desc = descEl ? descEl.value.trim() : '';
        if (desc) comps.push({ desc: desc, img: productImages['comp' + idx] });
    }

    if (comps.length < 3) { showError('Please fill in at least 3 competitors.'); return; }

    document.getElementById('loadingText').textContent = 'Finding your sharpest competitive position...';
    showView('loadingView');

    try {
        var images = [productImages.primary];
        for (var i = 0; i < comps.length; i++) {
            if (comps[i].img) images.push(comps[i].img);
        }
        images = images.filter(Boolean);

        var compText = '';
        for (var i = 0; i < comps.length; i++) {
            compText += 'COMPETITOR ' + (i + 1) + ':\n' + comps[i].desc + '\n\n';
        }

        var prompt = 'You are a positioning strategist combining the strategic thinking of Jack Trout, Al Ries, and David Ogilvy.\n\n' +
            'Jack Trout: "Positioning is not what you do to a product. It\'s what you do to the mind of the prospect."\n' +
            'Al Ries: "The essence of positioning is sacrifice. You cannot be everything to everyone."\n' +
            'David Ogilvy: "Every advertisement should contribute to the complex symbol which is the brand image."\n\n' +
            'PRIMARY PRODUCT:\n' + myDesc + '\n\n' +
            'COMPETITORS:\n' + compText + '\n' +
            (images.length ? 'Product images are attached. Analyze visual branding and packaging.\n\n' : '') +
            'YOUR TASK: Find the ONE sharpest competitive position for this product. Not 5, not 3 — ONE.\n\n' +
            'Think through:\n' +
            '- What slot in the customer\'s mind can this product OWN that no competitor currently owns?\n' +
            '- What is the single most defensible differentiator?\n' +
            '- Who is the specific ideal customer and what do they value most?\n' +
            '- What emotional need does this product fulfill beyond its functional benefits?\n' +
            '- Is this positioning defensible, or are all competitors claiming the same thing?\n\n' +
            'Respond in this exact JSON (no markdown, no code blocks):\n\n' +
            '{\n' +
            '  "product_name": "identified product name",\n' +
            '  "position_statement": "A bold, clear positioning statement in the format: [Product] is the [category descriptor] for [specific audience] who [specific need/value]. Unlike [key competitors], it [unique differentiator].",\n' +
            '  "rationale": "3-4 paragraphs explaining: (1) Why this position over all others — what was sacrificed and why. (2) The competitive gap this exploits — what competitors are missing or doing wrong. (3) The target customer\'s emotional and functional drivers. (4) Why this position is defensible and not easily copied.",\n' +
            '  "position_line": "The position distilled into one punchy line (under 15 words) — this becomes the creative north star for all content."\n' +
            '}';

        var raw = await callAI(prompt, images);
        var jsonStr = raw.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
        var parsed = JSON.parse(jsonStr);

        resultData.positioning = parsed.position_statement;
        resultData.rationale = parsed.rationale;
        resultData.positionLine = parsed.position_line;
        resultData.productName = parsed.product_name;

        document.getElementById('positionStatement').textContent = parsed.position_statement;
        document.getElementById('positionRationale').textContent = parsed.rationale;
        document.getElementById('positionEditable').value = parsed.position_line;
        showView('positioningView');

    } catch (err) {
        showView('inputView');
        showError('Analysis failed: ' + err.message);
    }
}

// ============ PHASE 2: GENERATE FULL SCRIPTS FROM POSITION ============
async function generateIdeas() {
    var positionLine = document.getElementById('positionEditable').value.trim();
    if (!positionLine) { showError('Please enter a positioning line.'); return; }

    resultData.positionLine = positionLine;
    document.getElementById('loadingText').textContent = 'Writing 10 full scripts from your positioning... this may take a minute.';
    showView('loadingView');

    try {
        var prompt = 'You are a world-class video marketing creative director and scriptwriter, combining the strategic thinking of Jack Trout, Al Ries, and David Ogilvy.\n\n' +
            'THE PRODUCT: ' + (resultData.productName || 'See positioning below') + '\n\n' +
            'THE ONE POSITION (this is the strategic foundation — every script must reinforce this):\n' +
            '"' + positionLine + '"\n\n' +
            'FULL POSITIONING CONTEXT:\n' + resultData.positioning + '\n\n' +
            'Generate 10 FULL VIDEO SCRIPTS. Each script is a DIFFERENT creative expression of the SAME positioning. Vary the hooks, angles, tones, and formats — but every script must ladder back to the one position above.\n\n' +
            'For each script include:\n' +
            '- title: compelling creative title\n' +
            '- hook: the exact opening line/visual (first 3 seconds — must stop the scroll)\n' +
            '- angle: the creative approach (demo/story/problem-solution/comparison/lifestyle/testimonial/trend-ride/myth-bust/behind-scenes/challenge)\n' +
            '- format: Short (under 60s) / Mid (1-3min) / Long (3min+)\n' +
            '- tone: educational / entertaining / emotional / urgent / aspirational / casual\n' +
            '- script: the FULL script with clear sections. Write it as a ready-to-shoot script with [VISUAL] cues and spoken dialogue/voiceover. Include the hook opener, body content, positioning message woven in naturally, and a strong call-to-action at the end.\n' +
            '- production_notes: brief notes on visuals, pacing, energy level, music style, and any props needed\n\n' +
            'Respond in this exact JSON (no markdown, no code blocks):\n\n' +
            '{"ideas": [{"title": "title", "hook": "hook", "angle": "angle", "format": "Short", "tone": "Educational", "script": "full script text", "production_notes": "notes"}]}';

        var raw = await callAI(prompt, []);
        var jsonStr = raw.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
        var parsed = JSON.parse(jsonStr);

        resultData.ideas = parsed.ideas;

        renderResults();
        showView('positioningView');
        setTimeout(function() {
            document.getElementById('ideasSection').scrollIntoView({ behavior: 'smooth' });
        }, 100);

    } catch (err) {
        showView('positioningView');
        showError('Generation failed: ' + err.message);
    }
}

// ============ RENDER RESULTS ============
function renderResults() {
    document.getElementById('ideasSection').style.display = '';
    document.getElementById('generateBtn').textContent = 'Regenerate Scripts →';
    var html = '';
    for (var i = 0; i < resultData.ideas.length; i++) {
        var idea = resultData.ideas[i];
        var scriptFormatted = (idea.script || '').replace(/\n/g, '<br>').replace(/\[([A-Z][A-Z\s/]+)\]/g, '<strong style="color:var(--green);">[$1]</strong>');
        html += '<div class="idea-card">' +
            '<div style="display:flex; justify-content:space-between; align-items:flex-start;">' +
            '<div class="idea-num">Script ' + (i + 1) + '</div>' +
            '<button onclick="event.stopPropagation(); copyIdea(' + i + ')" style="border:1px solid var(--border); background:none; padding:0.3rem 0.7rem; border-radius:4px; cursor:pointer; font-size:0.75rem; color:var(--muted);">Copy</button>' +
            '</div>' +
            '<h3>' + idea.title + '</h3>' +
            '<div class="idea-tags" style="margin-bottom:1rem;">' +
            '<span class="idea-tag">' + idea.format + '</span>' +
            '<span class="idea-tag">' + idea.tone + '</span>' +
            '<span class="idea-tag">' + idea.angle + '</span>' +
            '</div>' +
            '<div class="idea-hook" style="margin-bottom:1rem;"><strong>Hook:</strong> "' + idea.hook + '"</div>' +
            '<div style="font-size:0.9rem; line-height:1.7; margin-bottom:1rem; padding:1rem; background:#fafafa; border-radius:6px; border-left:3px solid var(--green);">' + scriptFormatted + '</div>' +
            (idea.production_notes ? '<div style="font-size:0.8rem; color:var(--muted); padding:0.75rem; background:#f5f5f5; border-radius:6px;"><strong>Production Notes:</strong> ' + idea.production_notes + '</div>' : '') +
            '</div>';
    }
    document.getElementById('ideasList').innerHTML = html;
}

// ============ COPY ============
function toast(msg) {
    var t = document.getElementById('toast');
    t.textContent = msg || 'Copied to clipboard';
    t.classList.add('show');
    setTimeout(function() { t.classList.remove('show'); }, 1500);
}

function copyIdea(idx) {
    var idea = resultData.ideas[idx];
    var text = '=== SCRIPT ' + (idx + 1) + ': ' + idea.title + ' ===\n' +
        'Format: ' + idea.format + ' | Tone: ' + idea.tone + ' | Angle: ' + idea.angle + '\n' +
        'Hook: "' + idea.hook + '"\n\n' +
        '--- SCRIPT ---\n' + idea.script + '\n\n' +
        (idea.production_notes ? '--- PRODUCTION NOTES ---\n' + idea.production_notes : '');
    navigator.clipboard.writeText(text);
    toast('Script copied');
}

function copyPositioning() {
    var text = '=== THE ONE POSITION ===\n\n' +
        resultData.positioning + '\n\n' +
        'Position Line: ' + resultData.positionLine + '\n\n' +
        '=== WHY THIS POSITION ===\n\n' + resultData.rationale;
    navigator.clipboard.writeText(text);
    toast('Positioning copied');
}

function copyAll() {
    var text = '=== THE ONE POSITION ===\n\n' +
        resultData.positioning + '\n\n' +
        'Position Line: ' + resultData.positionLine + '\n\n' +
        '=== WHY THIS POSITION ===\n\n' + resultData.rationale + '\n\n';
    if (resultData.ideas.length > 0) {
        text += '=== SCRIPTS ===\n\n';
        for (var i = 0; i < resultData.ideas.length; i++) {
            var idea = resultData.ideas[i];
            text += '--- SCRIPT ' + (i + 1) + ': ' + idea.title + ' ---\n' +
                'Format: ' + idea.format + ' | Tone: ' + idea.tone + ' | Angle: ' + idea.angle + '\n' +
                'Hook: "' + idea.hook + '"\n\n' +
                idea.script + '\n\n' +
                (idea.production_notes ? 'Production Notes: ' + idea.production_notes + '\n\n' : '') +
                '---\n\n';
        }
    }
    navigator.clipboard.writeText(text);
    toast('Everything copied');
}

function startOver() {
    document.getElementById('ideasSection').style.display = 'none';
    document.getElementById('generateBtn').textContent = 'Generate 10 Full Scripts →';
    resultData = { positioning: '', rationale: '', positionLine: '', ideas: [] };
    showView('inputView');
}

// ============ INIT ============
if (savedData && savedData.competitors && savedData.competitors.length > 0) {
    restoreFormData();
} else {
    addComp();
    addComp();
    addComp();
}
