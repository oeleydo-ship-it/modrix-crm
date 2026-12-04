(function () {
    'use strict';

    if (window.__ModrixLiveChatLoaded) return;
    window.__ModrixLiveChatLoaded = true;

    var cfg = window.ModrixChatConfig || {};
    var websiteKey = cfg.websiteKey || '';
    if (!websiteKey) {
        console.warn('[ModrixChat] Missing window.ModrixChatConfig.websiteKey');
        return;
    }

    var currentScript = document.currentScript || (function () {
        var scripts = document.getElementsByTagName('script');
        for (var i = scripts.length - 1; i >= 0; i--) {
            if (scripts[i].src && scripts[i].src.indexOf('chat-widget.js') !== -1) return scripts[i];
        }
        return null;
    })();

    var apiBase = (cfg.apiBase || (currentScript && currentScript.src ? new URL(currentScript.src).origin : window.location.origin)).replace(/\/+$/, '');
    var storageKeyVisitor = 'modrix_vtoken_' + websiteKey;
    var storageKeySession = 'modrix_stoken_' + websiteKey;

    var state = {
        initialized: false,
        open: false,
        activeTab: 'chat', // 'chat' | 'kb'
        visitorToken: safeGetStorage(localStorage, storageKeyVisitor) || '',
        sessionToken: safeGetStorage(sessionStorage, storageKeySession) || '',
        visitor: { name: '', email: '', phone: '', company_name: '', consent_given: false },
        online: true,
        website: {},
        appearance: {},
        departments: [],
        kbArticles: [],
        kbSearch: '',
        selectedKbId: null,
        conversation: null,
        messages: [],
        unread: 0,
        agentTyping: false,
        aiThinking: false,
        logoFailed: false,
        prechatPassed: false,
        offlineSent: false,
        csatSubmitted: false,
        emojiOpen: false,
        pendingFile: null,
        sending: false,
        wsConnected: false,
        lastKnownUrl: window.location.href,
        typingTimer: null
    };

    function safeGetStorage(store, key) {
        try { return store.getItem(key); } catch (e) { return null; }
    }
    function safeSetStorage(store, key, val) {
        try { store.setItem(key, val); } catch (e) {}
    }

    function esc(str) {
        var div = document.createElement('div');
        div.textContent = str == null ? '' : String(str);
        return div.innerHTML;
    }

    function fmtBody(str) {
        var safe = esc(str);
        safe = safe.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
        safe = safe.replace(/(https?:\/\/[^\s<]+?)([.,;:!?)\]]*)(?=\s|$|<)/gi, function (_, url, trailing) {
            return '<a href="' + url + '" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:underline;word-break:break-all;">' + url + '</a>' + (trailing || '');
        });
        return safe.replace(/\r?\n/g, '<br/>');
    }

    function fmtTime(iso) {
        if (!iso) return '';
        var d = new Date(iso);
        if (isNaN(d.getTime())) return '';
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }

    function playChime() {
        if (!state.appearance.sound_enabled) return;
        try {
            var AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            var ctx = new AudioCtx();
            var osc = ctx.createOscillator();
            var gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(740, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(988, ctx.currentTime + 0.12);
            gain.gain.setValueAtTime(0.06, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.25);
        } catch (e) {}
    }

    function notifyBrowser(title, body) {
        if (!state.appearance.browser_notifications || !document.hidden) return;
        if (!('Notification' in window)) return;
        if (Notification.permission === 'granted') {
            try { new Notification(title, { body: body }); } catch (e) {}
        }
    }

    // Create Shadow Host
    var host = document.createElement('div');
    host.id = 'modrix-livechat-host';
    document.body.appendChild(host);
    var shadow = host.attachShadow({ mode: 'open' });

    function getLauncherSvg(icon) {
        if (icon === 'sparkles') {
            return '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l1.9 5.8a2 2 0 001.3 1.3L21 12l-5.8 1.9a2 2 0 00-1.3 1.3L12 21l-1.9-5.8a2 2 0 00-1.3-1.3L3 12l5.8-1.9a2 2 0 001.3-1.3L12 3z"/></svg>';
        }
        if (icon === 'support') {
            return '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 18v-6a9 9 0 0118 0v6"/><path d="M21 19a2 2 0 01-2 2h-1a2 2 0 01-2-2v-3a2 2 0 012-2h3zM3 19a2 2 0 002 2h1a2 2 0 002-2v-3a2 2 0 00-2-2H3z"/></svg>';
        }
        return '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>';
    }

    function render() {
        if (!state.initialized) return;
        var a = state.appearance;
        var isMobile = window.innerWidth < 640;
        if (isMobile && a.show_on_mobile === false) { shadow.innerHTML = ''; return; }
        if (!isMobile && a.show_on_desktop === false) { shadow.innerHTML = ''; return; }

        var primary = a.primary_color || '#008060';
        var secondary = a.secondary_color || '#0F172A';
        var isLeft = a.position === 'bottom_left';
        var width = Math.min(a.width || 380, window.innerWidth - 24);
        var height = Math.min(a.height || 580, window.innerHeight - 96);
        var radius = a.border_radius != null ? a.border_radius : 16;
        var launcherSize = a.launcher_size || 56;
        var font = a.font_family || 'Inter, system-ui, -apple-system, sans-serif';

        var styles = [
            ':host { all: initial; }',
            '.mc-wrap { position: fixed; z-index: 2147483000; bottom: 20px; ' + (isLeft ? 'left: 20px;' : 'right: 20px;') + ' font-family: ' + font + '; color: #0F172A; box-sizing: border-box; }',
            '.mc-wrap * { box-sizing: border-box; font-family: inherit; }',
            '.mc-launcher { width: ' + launcherSize + 'px; height: ' + launcherSize + 'px; border-radius: 999px; border: none; background: ' + primary + '; color: #fff; cursor: pointer; display: flex; align-items: center; justify-content: center; box-shadow: 0 8px 24px rgba(15,23,42,0.22); position: relative; transition: transform .15s ease; ' + (isLeft ? '' : 'margin-left: auto;') + ' }',
            '.mc-launcher:hover { transform: scale(1.04); }',
            '.mc-badge { position: absolute; top: -4px; right: -4px; min-width: 20px; height: 20px; padding: 0 6px; border-radius: 999px; background: #E11D48; color: #fff; font-size: 11px; font-weight: 700; display: flex; align-items: center; justify-content: center; border: 2px solid #fff; }',
            '.mc-panel { width: ' + (isMobile ? 'calc(100vw - 24px)' : width + 'px') + '; height: ' + (isMobile ? 'calc(100vh - 100px)' : height + 'px') + '; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: ' + radius + 'px; box-shadow: 0 18px 48px rgba(15,23,42,0.18); display: flex; flex-direction: column; overflow: hidden; margin-bottom: 12px; }',
            '.mc-header { flex-shrink: 0; background: ' + primary + '; color: #fff; padding: 14px 16px; display: flex; align-items: center; justify-content: space-between; gap: 10px; }',
            '.mc-head-left { display: flex; align-items: center; gap: 10px; min-width: 0; }',
            '.mc-logo { width: 34px; height: 34px; border-radius: 999px; background: rgba(255,255,255,0.2); display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 14px; overflow: hidden; flex-shrink: 0; }',
            '.mc-logo img { width: 100%; height: 100%; object-fit: cover; }',
            '.mc-title { font-size: 14.5px; font-weight: 700; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
            '.mc-status { font-size: 11.5px; opacity: 0.92; display: flex; align-items: center; gap: 5px; margin-top: 2px; }',
            '.mc-dot { width: 7px; height: 7px; border-radius: 999px; background: ' + (state.online ? '#34D399' : '#FBBF24') + '; display: inline-block; }',
            '.mc-icon-btn { background: rgba(255,255,255,0.16); border: none; color: #fff; width: 28px; height: 28px; border-radius: 8px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; font-size: 16px; }',
            '.mc-tabs { flex-shrink: 0; display: flex; border-bottom: 1px solid #E2E8F0; background: #F8FAFC; }',
            '.mc-tab { flex: 1; padding: 9px 12px; font-size: 12.5px; font-weight: 600; border: none; background: transparent; color: #64748B; cursor: pointer; border-bottom: 2px solid transparent; }',
            '.mc-tab.active { color: ' + primary + '; border-bottom-color: ' + primary + '; background: #FFFFFF; }',
            '.mc-body { flex: 1 1 0%; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 14px; background: #F8FAFC; display: flex; flex-direction: column; gap: 10px; }',
            '.mc-msg { flex-shrink: 0; max-width: 84%; padding: 9px 12px; border-radius: 12px; font-size: 13px; line-height: 1.45; overflow-wrap: anywhere; word-break: break-word; }',
            '.mc-msg-visitor { align-self: flex-end; background: ' + primary + '; color: #fff; border-bottom-right-radius: 4px; }',
            '.mc-msg-agent { align-self: flex-start; background: #FFFFFF; color: #0F172A; border: 1px solid #E2E8F0; border-bottom-left-radius: 4px; }',
            '.mc-msg-system { align-self: center; background: #F1F5F9; color: #475569; font-size: 11.5px; padding: 5px 10px; border-radius: 999px; max-width: 92%; text-align: center; }',
            '.mc-meta { font-size: 10.5px; margin-top: 4px; opacity: 0.72; display: flex; align-items: center; gap: 6px; }',
            '.mc-form-card { background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; padding: 14px; display: flex; flex-direction: column; gap: 10px; }',
            '.mc-input, .mc-textarea, .mc-select { width: 100%; border: 1px solid #CBD5E1; border-radius: 8px; padding: 8px 10px; font-size: 13px; color: #0F172A; background: #fff; outline: none; }',
            '.mc-input:focus, .mc-textarea:focus, .mc-select:focus { border-color: ' + primary + '; }',
            '.mc-btn { border: none; border-radius: 8px; padding: 9px 14px; font-size: 13px; font-weight: 600; background: ' + primary + '; color: #fff; cursor: pointer; }',
            '.mc-btn-ghost { border: 1px solid #CBD5E1; border-radius: 8px; padding: 7px 12px; font-size: 12px; font-weight: 500; background: #fff; color: #334155; cursor: pointer; }',
            '.mc-composer { flex-shrink: 0; border-top: 1px solid #E2E8F0; background: #FFFFFF; padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; }',
            '.mc-comp-row { display: flex; align-items: center; gap: 6px; }',
            '.mc-tool-btn { background: transparent; border: 1px solid #E2E8F0; border-radius: 8px; width: 32px; height: 32px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; color: #475569; font-size: 14px; flex-shrink: 0; }',
            '.mc-att-img { max-width: 100%; max-height: 160px; border-radius: 8px; margin-top: 6px; display: block; }',
            '.mc-att-link { display: inline-block; margin-top: 5px; font-size: 12px; text-decoration: underline; color: inherit; }',
            '.mc-emoji-bar { display: flex; gap: 6px; flex-wrap: wrap; padding: 6px; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; }',
            '.mc-emoji-btn { border: none; background: transparent; font-size: 17px; cursor: pointer; padding: 2px 4px; }',
            '.mc-kb-item { background: #fff; border: 1px solid #E2E8F0; border-radius: 10px; padding: 12px; cursor: pointer; }',
            '.mc-kb-item h4 { margin: 0 0 4px; font-size: 13.5px; color: ' + secondary + '; }',
            '.mc-kb-item p { margin: 0; font-size: 12px; color: #475569; white-space: pre-wrap; }'
        ].join('\n');

        var panelHtml = '';
        if (state.open) {
            var bodyContent = '';

            if (state.activeTab === 'kb') {
                if (!state.kbArticles.length) {
                    bodyContent = '<div class="mc-form-card"><p style="margin:0;font-size:12.5px;color:#64748B;">No knowledge base articles published yet. Switch to Chat to message our team.</p></div>';
                } else if (state.selectedKbId != null) {
                    var selectedArt = null;
                    for (var k = 0; k < state.kbArticles.length; k++) {
                        if (String(state.kbArticles[k].id) === String(state.selectedKbId)) {
                            selectedArt = state.kbArticles[k];
                            break;
                        }
                    }
                    if (selectedArt) {
                        bodyContent = '<div class="mc-form-card">' +
                            '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">' +
                                '<button type="button" id="mc-kb-back" class="mc-btn-ghost" style="padding:4px 9px;font-size:11.5px;">← All Articles</button>' +
                                (selectedArt.source_url ? '<a href="' + esc(selectedArt.source_url) + '" target="_blank" rel="noopener" style="font-size:11.5px;color:' + primary + ';font-weight:600;text-decoration:none;">Open Page ↗</a>' : '') +
                            '</div>' +
                            '<div style="font-size:10.5px;font-weight:700;color:' + primary + ';text-transform:uppercase;">' + esc(selectedArt.category) + '</div>' +
                            '<h4 style="margin:0;font-size:14.5px;color:' + secondary + ';">' + esc(selectedArt.title) + '</h4>' +
                            '<div style="font-size:12.5px;color:#334155;line-height:1.55;">' + fmtBody(selectedArt.content || selectedArt.summary || '') + '</div>' +
                        '</div>';
                    }
                } else {
                    var kbQuery = (state.kbSearch || '').trim().toLowerCase();
                    var filteredKb = state.kbArticles.filter(function (art) {
                        if (!kbQuery) return true;
                        var hay = ((art.title || '') + ' ' + (art.category || '') + ' ' + (art.summary || '') + ' ' + (art.content || '')).toLowerCase();
                        return hay.indexOf(kbQuery) !== -1;
                    });
                    bodyContent = '<input id="mc-kb-search" class="mc-input" placeholder="Search help articles..." value="' + esc(state.kbSearch || '') + '" />' +
                        (filteredKb.length ? filteredKb.map(function (art) {
                            var snippet = String(art.summary || art.content || '');
                            if (snippet.length > 160) snippet = snippet.slice(0, 160) + '...';
                            return '<div class="mc-kb-item" data-kb-id="' + art.id + '"><div style="font-size:10.5px;font-weight:600;color:' + primary + ';text-transform:uppercase;">' + esc(art.category) + '</div><h4>' + esc(art.title) + '</h4><p>' + esc(snippet) + '</p></div>';
                        }).join('') : '<div class="mc-form-card"><p style="margin:0;font-size:12px;color:#64748B;">No articles match "' + esc(state.kbSearch) + '".</p></div>');
                }
            } else if (!state.online && a.offline_form_enabled && !state.messages.length) {
                if (state.offlineSent) {
                    bodyContent = '<div class="mc-form-card"><strong style="font-size:13.5px;color:#047857;">Message Received!</strong><p style="margin:0;font-size:12.5px;color:#475569;">Thank you for reaching out. Our team will get back to you via email as soon as we are back online.</p></div>';
                } else {
                    bodyContent = '<form id="mc-offline-form" class="mc-form-card">' +
                        '<div style="font-size:12.5px;color:#334155;">' + esc(a.offline_greeting) + '</div>' +
                        '<input class="mc-input" name="name" required placeholder="Your Name *" value="' + esc(state.visitor.name || '') + '" />' +
                        '<input class="mc-input" type="email" name="email" required placeholder="Email Address *" value="' + esc(state.visitor.email || '') + '" />' +
                        '<input class="mc-input" name="phone" placeholder="Phone (optional)" value="' + esc(state.visitor.phone || '') + '" />' +
                        '<textarea class="mc-textarea" name="message" rows="3" required placeholder="How can we help you? *"></textarea>' +
                        '<button type="submit" class="mc-btn">Leave Message</button>' +
                    '</form>';
                }
            } else if (a.prechat_enabled && !state.prechatPassed && !state.messages.length && (!state.visitor.name || !state.visitor.email)) {
                var pf = a.prechat_fields || {};
                bodyContent = '<form id="mc-prechat-form" class="mc-form-card">' +
                    '<div style="font-size:13px;font-weight:600;">Start a Conversation</div>' +
                    '<div style="font-size:12px;color:#64748B;">' + esc(a.welcome_message) + '</div>' +
                    (pf.name_enabled !== false ? '<input class="mc-input" name="name" ' + (pf.name_required ? 'required' : '') + ' placeholder="Your Name' + (pf.name_required ? ' *' : '') + '" value="' + esc(state.visitor.name || '') + '" />' : '') +
                    (pf.email_enabled !== false ? '<input class="mc-input" type="email" name="email" ' + (pf.email_required ? 'required' : '') + ' placeholder="Email Address' + (pf.email_required ? ' *' : '') + '" value="' + esc(state.visitor.email || '') + '" />' : '') +
                    (pf.phone_enabled ? '<input class="mc-input" name="phone" placeholder="Phone Number" value="' + esc(state.visitor.phone || '') + '" />' : '') +
                    (pf.department_enabled && state.departments.length > 1 ? '<select class="mc-select" name="department_id">' + state.departments.map(function (d) { return '<option value="' + d.id + '">' + esc(d.name) + '</option>'; }).join('') + '</select>' : '') +
                    '<textarea class="mc-textarea" name="initial_message" rows="2" placeholder="Write your message..."></textarea>' +
                    '<div style="display:flex;gap:8px;">' +
                        '<button type="submit" class="mc-btn" style="flex:1;">Start Chat</button>' +
                        '<button type="button" id="mc-skip-prechat" class="mc-btn-ghost">Chat Now</button>' +
                    '</div>' +
                '</form>';
            } else {
                var greetingHtml = '<div class="mc-msg mc-msg-agent"><div>' + esc(a.welcome_message) + '</div></div>';
                var identityBanner = (!state.visitor.email && state.messages.length > 0)
                    ? '<form id="mc-inline-id" class="mc-form-card" style="padding:10px;"><div style="font-size:11.5px;font-weight:600;color:#334155;">Get replies by email if you leave:</div><div style="display:flex;gap:6px;"><input class="mc-input" name="name" placeholder="Name" value="' + esc(state.visitor.name || '') + '" style="flex:1;" /><input class="mc-input" type="email" name="email" required placeholder="you@company.com" style="flex:1.3;" /><button type="submit" class="mc-btn" style="padding:6px 10px;font-size:12px;">Save</button></div></form>'
                    : '';

                var msgsHtml = state.messages.map(function (m) {
                    if (m.sender_type === 'system') {
                        return '<div class="mc-msg mc-msg-system">' + esc(m.body) + '</div>';
                    }
                    var isVis = m.sender_type === 'visitor';
                    var cls = isVis ? 'mc-msg mc-msg-visitor' : 'mc-msg mc-msg-agent';
                    var senderTag = !isVis ? '<div style="font-size:11px;font-weight:700;margin-bottom:2px;color:' + primary + ';">' + esc(m.sender_name || (m.sender_type === 'bot' ? 'AI Assistant' : 'Support')) + (m.sender_type === 'bot' ? ' · AI' : '') + '</div>' : '';
                    var atts = (m.attachments || []).map(function (at) {
                        if (at.is_image) {
                            return '<a href="' + esc(at.url) + '" target="_blank" rel="noopener"><img class="mc-att-img" src="' + esc(at.url) + '" alt="' + esc(at.file_name) + '" /></a>';
                        }
                        return '<a class="mc-att-link" href="' + esc(at.url) + '" target="_blank" rel="noopener">📎 ' + esc(at.file_name) + '</a>';
                    }).join('');
                    var receipt = isVis
                        ? (m.delivery_status === 'sending' ? ' · Sending...' : (m.delivery_status === 'read' ? ' · ✓✓' : ' · ✓'))
                        : '';
                    return '<div class="' + cls + '">' + senderTag + (m.body ? '<div>' + fmtBody(m.body) + '</div>' : '') + atts + '<div class="mc-meta"><span>' + fmtTime(m.created_at) + receipt + '</span></div></div>';
                }).join('');

                var isAiActiveNow = state.conversation ? Boolean(state.conversation.ai_active) : Boolean(state.website.ai_enabled);
                var typingHtml = state.aiThinking && isAiActiveNow
                    ? '<div class="mc-msg mc-msg-system">' + esc(state.website.ai_bot_name || 'AI Assistant') + ' is replying...</div>'
                    : (state.agentTyping ? '<div class="mc-msg mc-msg-system">Support agent is typing...</div>' : '');
                var handoverBtn = (state.conversation && state.conversation.ai_active)
                    ? '<div style="text-align:center;"><button type="button" id="mc-handover-btn" class="mc-btn-ghost">Talk to a human agent</button></div>'
                    : '';

                var csatHtml = (state.website.csat_enabled && state.conversation && state.conversation.status === 'resolved' && !state.conversation.has_rating && !state.csatSubmitted)
                    ? '<form id="mc-csat-form" class="mc-form-card" style="text-align:center;"><div style="font-size:12.5px;font-weight:600;">How would you rate our support?</div><div style="display:flex;justify-content:center;gap:6px;" id="mc-stars">' +
                        [1, 2, 3, 4, 5].map(function (n) { return '<button type="button" data-star="' + n + '" style="font-size:20px;background:none;border:none;cursor:pointer;">⭐</button>'; }).join('') +
                      '</div><input type="hidden" name="rating" value="5" /><input class="mc-input" name="feedback" placeholder="Optional feedback..." /><button type="submit" class="mc-btn" style="font-size:12px;padding:7px 12px;">Submit Feedback</button></form>'
                    : '';

                bodyContent = greetingHtml + msgsHtml + identityBanner + typingHtml + handoverBtn + csatHtml;
            }

            var showComposer = state.activeTab === 'chat' && (state.online || state.messages.length > 0 || !a.offline_form_enabled) && !(a.prechat_enabled && !state.prechatPassed && !state.messages.length && (!state.visitor.name || !state.visitor.email));

            var composerHtml = showComposer ? (
                '<div class="mc-composer">' +
                    (state.pendingFile ? '<div style="font-size:11.5px;color:#047857;display:flex;justify-content:space-between;align-items:center;"><span>📎 ' + esc(state.pendingFile.name) + '</span><button type="button" id="mc-clear-file" style="border:none;background:none;color:#E11D48;cursor:pointer;font-size:12px;">✕</button></div>' : '') +
                    (state.emojiOpen ? '<div class="mc-emoji-bar">' + ['👋', '👍', '😊', '🎉', '🙏', '❤️', '🔥', '✅'].map(function (em) { return '<button type="button" class="mc-emoji-btn" data-emoji="' + em + '">' + em + '</button>'; }).join('') + '</div>' : '') +
                    (state.website.require_consent && !state.visitor.consent_given ? '<label style="font-size:11px;color:#475569;display:flex;gap:5px;align-items:center;"><input type="checkbox" id="mc-consent-chk" /> <span>' + esc(state.website.consent_text || 'I consent to live chat data processing.') + '</span></label>' : '') +
                    '<form id="mc-msg-form" class="mc-comp-row">' +
                        '<input type="file" id="mc-file-input" style="display:none;" />' +
                        '<button type="button" id="mc-attach-btn" class="mc-tool-btn" title="Attach file">📎</button>' +
                        '<button type="button" id="mc-emoji-toggle" class="mc-tool-btn" title="Emoji">😊</button>' +
                        '<input id="mc-msg-input" class="mc-input" autocomplete="off" placeholder="Write a message..." style="flex:1;" />' +
                        '<button type="submit" class="mc-btn" ' + (state.sending ? 'disabled' : '') + ' style="padding:8px 12px;">Send</button>' +
                    '</form>' +
                '</div>'
            ) : '';

            var logoInner = (a.logo_url && !state.logoFailed) ? '<img id="mc-logo-img" src="' + esc(a.logo_url) + '" alt="" />' : esc((a.widget_title || 'S').charAt(0).toUpperCase());

            panelHtml = '<div class="mc-panel">' +
                '<div class="mc-header">' +
                    '<div class="mc-head-left">' +
                        '<div class="mc-logo">' + logoInner + '</div>' +
                        '<div style="min-width:0;">' +
                            '<div class="mc-title">' + esc(a.widget_title || state.website.widget_name || 'Live Support') + '</div>' +
                            '<div class="mc-status"><span class="mc-dot"></span><span>' + (state.online ? (state.website.ai_enabled ? 'Online · AI & Team' : 'We are online') : 'Currently offline') + '</span></div>' +
                        '</div>' +
                    '</div>' +
                    '<div style="display:flex;gap:6px;">' +
                        '<button type="button" id="mc-min-btn" class="mc-icon-btn" title="Minimize">–</button>' +
                        '<button type="button" id="mc-close-btn" class="mc-icon-btn" title="Close">✕</button>' +
                    '</div>' +
                '</div>' +
                (state.kbArticles.length ? '<div class="mc-tabs"><button type="button" class="mc-tab ' + (state.activeTab === 'chat' ? 'active' : '') + '" data-tab="chat">Conversation</button><button type="button" class="mc-tab ' + (state.activeTab === 'kb' ? 'active' : '') + '" data-tab="kb">Help Articles (' + state.kbArticles.length + ')</button></div>' : '') +
                '<div class="mc-body" id="mc-scroll-body">' + bodyContent + '</div>' +
                composerHtml +
            '</div>';
        }

        var badgeHtml = (!state.open && state.unread > 0) ? '<span class="mc-badge">' + (state.unread > 9 ? '9+' : state.unread) + '</span>' : '';

        var prevScrollEl = shadow.getElementById('mc-scroll-body');
        var prevScrollTop = prevScrollEl ? prevScrollEl.scrollTop : null;
        var wasNearBottom = prevScrollEl
            ? (prevScrollEl.scrollHeight - prevScrollEl.scrollTop - prevScrollEl.clientHeight <= 60)
            : true;

        shadow.innerHTML = '<style>' + styles + '</style>' +
            '<div class="mc-wrap">' +
                panelHtml +
                '<button type="button" class="mc-launcher" id="mc-launcher-btn" aria-label="Open live chat">' +
                    (state.open ? '<span style="font-size:22px;line-height:1;">✕</span>' : getLauncherSvg(a.launcher_icon)) +
                    badgeHtml +
                '</button>' +
            '</div>';

        bindEvents();
        if (wasNearBottom || prevScrollTop === null) {
            scrollToBottom();
        } else {
            var nextScrollEl = shadow.getElementById('mc-scroll-body');
            if (nextScrollEl) nextScrollEl.scrollTop = prevScrollTop;
        }
    }

    function scrollToBottom() {
        var el = shadow.getElementById('mc-scroll-body');
        if (el) el.scrollTop = el.scrollHeight;
    }

    function bindEvents() {
        var launcher = shadow.getElementById('mc-launcher-btn');
        if (launcher) launcher.onclick = function () {
            state.open = !state.open;
            if (state.open) {
                state.unread = 0;
                markMessagesRead();
                if (state.appearance.browser_notifications && 'Notification' in window && Notification.permission === 'default') {
                    try { Notification.requestPermission(); } catch (e) {}
                }
            }
            render();
        };

        var minBtn = shadow.getElementById('mc-min-btn');
        if (minBtn) minBtn.onclick = function () { state.open = false; render(); };
        var closeBtn = shadow.getElementById('mc-close-btn');
        if (closeBtn) closeBtn.onclick = function () { state.open = false; render(); };

        var logoImg = shadow.getElementById('mc-logo-img');
        if (logoImg) {
            logoImg.onerror = function () {
                if (!state.logoFailed) {
                    state.logoFailed = true;
                    render();
                }
            };
        }

        var tabs = shadow.querySelectorAll('.mc-tab');
        for (var i = 0; i < tabs.length; i++) {
            tabs[i].onclick = function (e) {
                state.activeTab = e.currentTarget.getAttribute('data-tab') || 'chat';
                state.selectedKbId = null;
                render();
            };
        }

        var kbBack = shadow.getElementById('mc-kb-back');
        if (kbBack) {
            kbBack.onclick = function () {
                state.selectedKbId = null;
                render();
            };
        }

        var kbItems = shadow.querySelectorAll('.mc-kb-item[data-kb-id]');
        for (var ki = 0; ki < kbItems.length; ki++) {
            kbItems[ki].onclick = function (ev) {
                state.selectedKbId = ev.currentTarget.getAttribute('data-kb-id');
                render();
            };
        }

        var kbSearchInp = shadow.getElementById('mc-kb-search');
        if (kbSearchInp) {
            kbSearchInp.oninput = function () {
                var pos = kbSearchInp.selectionStart;
                state.kbSearch = kbSearchInp.value;
                render();
                var nextInp = shadow.getElementById('mc-kb-search');
                if (nextInp) {
                    nextInp.focus();
                    try { nextInp.setSelectionRange(pos, pos); } catch (e) {}
                }
            };
        }

        var skipBtn = shadow.getElementById('mc-skip-prechat');
        if (skipBtn) skipBtn.onclick = function () { state.prechatPassed = true; render(); };

        var prechatForm = shadow.getElementById('mc-prechat-form');
        if (prechatForm) {
            prechatForm.onsubmit = function (e) {
                e.preventDefault();
                var fd = new FormData(prechatForm);
                var name = String(fd.get('name') || '').trim();
                var email = String(fd.get('email') || '').trim();
                var phone = String(fd.get('phone') || '').trim();
                var deptId = fd.get('department_id');
                var initMsg = String(fd.get('initial_message') || '').trim();
                state.visitor.name = name || state.visitor.name;
                state.visitor.email = email || state.visitor.email;
                state.visitor.phone = phone || state.visitor.phone;
                state.prechatPassed = true;
                apiPost('/livechat/widget/identify', { name: name, email: email, phone: phone }).then(function () {
                    if (initMsg) {
                        submitVisitorMessage(initMsg, deptId);
                    } else {
                        render();
                    }
                });
            };
        }

        var inlineId = shadow.getElementById('mc-inline-id');
        if (inlineId) {
            inlineId.onsubmit = function (e) {
                e.preventDefault();
                var fd = new FormData(inlineId);
                var name = String(fd.get('name') || '').trim();
                var email = String(fd.get('email') || '').trim();
                apiPost('/livechat/widget/identify', { name: name, email: email }).then(function (res) {
                    if (res && res.ok) {
                        state.visitor.name = res.visitor.name;
                        state.visitor.email = res.visitor.email;
                        render();
                    }
                });
            };
        }

        var offlineForm = shadow.getElementById('mc-offline-form');
        if (offlineForm) {
            offlineForm.onsubmit = function (e) {
                e.preventDefault();
                var fd = new FormData(offlineForm);
                apiPost('/livechat/widget/offline', {
                    name: fd.get('name'),
                    email: fd.get('email'),
                    phone: fd.get('phone'),
                    message: fd.get('message'),
                    page_url: window.location.href
                }).then(function (res) {
                    if (res && res.ok) {
                        state.offlineSent = true;
                        render();
                    }
                });
            };
        }

        var attachBtn = shadow.getElementById('mc-attach-btn');
        var fileInput = shadow.getElementById('mc-file-input');
        if (attachBtn && fileInput) {
            attachBtn.onclick = function () { fileInput.click(); };
            fileInput.onchange = function () {
                if (fileInput.files && fileInput.files[0]) {
                    state.pendingFile = fileInput.files[0];
                    render();
                }
            };
        }

        var clearFile = shadow.getElementById('mc-clear-file');
        if (clearFile) clearFile.onclick = function () { state.pendingFile = null; render(); };

        var emojiToggle = shadow.getElementById('mc-emoji-toggle');
        if (emojiToggle) emojiToggle.onclick = function () { state.emojiOpen = !state.emojiOpen; render(); };

        var emojiBtns = shadow.querySelectorAll('.mc-emoji-btn');
        for (var j = 0; j < emojiBtns.length; j++) {
            emojiBtns[j].onclick = function (e) {
                var em = e.currentTarget.getAttribute('data-emoji') || '';
                var inp = shadow.getElementById('mc-msg-input');
                if (inp) { inp.value += em; inp.focus(); }
            };
        }

        var msgInput = shadow.getElementById('mc-msg-input');
        if (msgInput) {
            msgInput.oninput = function () {
                if (!state.typingTimer) {
                    apiPost('/livechat/widget/typing', { typing: true });
                    state.typingTimer = setTimeout(function () { state.typingTimer = null; }, 3000);
                }
            };
        }

        var msgForm = shadow.getElementById('mc-msg-form');
        if (msgForm) {
            msgForm.onsubmit = function (e) {
                e.preventDefault();
                var consentChk = shadow.getElementById('mc-consent-chk');
                if (consentChk && !consentChk.checked) {
                    alert('Please accept the privacy consent checkbox to start chatting.');
                    return;
                }
                if (consentChk && consentChk.checked && !state.visitor.consent_given) {
                    state.visitor.consent_given = true;
                    apiPost('/livechat/widget/identify', { consent_given: true });
                }
                var inp = shadow.getElementById('mc-msg-input');
                var text = inp ? inp.value.trim() : '';
                if (!text && !state.pendingFile) return;
                if (inp) inp.value = '';
                submitVisitorMessage(text, null);
            };
        }

        var handoverBtn = shadow.getElementById('mc-handover-btn');
        if (handoverBtn) {
            handoverBtn.onclick = function () {
                apiPost('/livechat/widget/handover', {}).then(function (res) {
                    if (res && res.ok && res.message) {
                        appendUniqueMessage(res.message);
                        if (state.conversation) state.conversation.ai_active = false;
                        render();
                    }
                });
            };
        }

        var csatForm = shadow.getElementById('mc-csat-form');
        if (csatForm) {
            var stars = csatForm.querySelectorAll('[data-star]');
            for (var s = 0; s < stars.length; s++) {
                stars[s].onclick = function (ev) {
                    var val = ev.currentTarget.getAttribute('data-star');
                    csatForm.querySelector('input[name="rating"]').value = val;
                };
            }
            csatForm.onsubmit = function (e) {
                e.preventDefault();
                var fd = new FormData(csatForm);
                apiPost('/livechat/widget/csat', {
                    conversation_id: state.conversation.id,
                    rating: Number(fd.get('rating') || 5),
                    feedback: fd.get('feedback')
                }).then(function () {
                    state.csatSubmitted = true;
                    render();
                });
            };
        }
    }

    function sortMessagesChronologically() {
        state.messages.sort(function (a, b) {
            var aHasId = a && a.id != null;
            var bHasId = b && b.id != null;
            if (aHasId && bHasId) {
                return Number(a.id) - Number(b.id);
            }
            var aTime = a._optimisticAt || (a.created_at ? Date.parse(a.created_at) : 0) || 0;
            var bTime = b._optimisticAt || (b.created_at ? Date.parse(b.created_at) : 0) || 0;
            if (aTime !== bTime) {
                return aTime - bTime;
            }
            return aHasId ? -1 : 1;
        });
    }

    function getMaxPersistedMessageId() {
        var maxId = 0;
        for (var i = 0; i < state.messages.length; i++) {
            var mid = state.messages[i] && state.messages[i].id != null ? Number(state.messages[i].id) : 0;
            if (mid > maxId) maxId = mid;
        }
        return maxId;
    }

    function appendUniqueMessage(msg) {
        if (!msg || (msg.id == null && !msg.client_msg_id)) return false;
        for (var i = 0; i < state.messages.length; i++) {
            var cur = state.messages[i];
            var sameId = msg.id != null && cur.id != null && Number(cur.id) === Number(msg.id);
            var sameClientId = Boolean(msg.client_msg_id && cur.client_msg_id && cur.client_msg_id === msg.client_msg_id);
            if (sameId || sameClientId) {
                var wasOptimistic = cur.id == null && msg.id != null;
                state.messages[i] = msg;
                sortMessagesChronologically();
                return wasOptimistic;
            }
        }
        state.messages.push(msg);
        sortMessagesChronologically();
        return true;
    }

    function removeOptimisticMessage(clientMsgId) {
        if (!clientMsgId) return;
        state.messages = state.messages.filter(function (m) {
            return !(m.id == null && m.client_msg_id === clientMsgId);
        });
    }

    function submitVisitorMessage(text, deptId) {
        state.sending = true;
        var isAiActiveNow = state.conversation ? Boolean(state.conversation.ai_active) : Boolean(state.website.ai_enabled);
        if (isAiActiveNow) state.aiThinking = true;

        var clientMsgId = 'cmsg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
        var fd = new FormData();
        fd.append('website_key', websiteKey);
        fd.append('visitor_token', state.visitorToken);
        fd.append('body', text);
        fd.append('client_msg_id', clientMsgId);
        fd.append('page_url', window.location.href);
        if (deptId) fd.append('department_id', deptId);
        if (state.pendingFile) {
            fd.append('attachments[]', state.pendingFile);
            state.pendingFile = null;
        }
        state.emojiOpen = false;

        // Immediately show visitor's message in chronological order before AI/agent response arrives
        appendUniqueMessage({
            id: null,
            client_msg_id: clientMsgId,
            sender_type: 'visitor',
            body: text || '[Attachment]',
            delivery_status: 'sending',
            attachments: [],
            created_at: new Date().toISOString(),
            _optimisticAt: Date.now()
        });
        render();

        fetch(apiBase + '/livechat/widget/messages', {
            method: 'POST',
            headers: { 'Accept': 'application/json', 'X-Visitor-Token': state.visitorToken },
            body: fd
        })
        .then(function (r) { return r.json(); })
        .then(function (res) {
            state.sending = false;
            state.aiThinking = false;
            if (res && res.ok) {
                if (!state.conversation) {
                    state.conversation = { id: res.conversation_id, number: res.conversation_number, status: res.status || 'open', ai_active: Boolean(state.website.ai_enabled) };
                }
                if (res.message) appendUniqueMessage(res.message);
                if (res.ai_message) appendUniqueMessage(res.ai_message);
            } else {
                removeOptimisticMessage(clientMsgId);
                if (res && res.error) alert(res.error);
            }
            render();
        })
        .catch(function () {
            state.sending = false;
            state.aiThinking = false;
            removeOptimisticMessage(clientMsgId);
            render();
        });
    }

    function markMessagesRead() {
        if (!state.visitorToken) return;
        apiPost('/livechat/widget/read', {});
    }

    function apiPost(path, payload) {
        var body = Object.assign({ website_key: websiteKey, visitor_token: state.visitorToken }, payload || {});
        return fetch(apiBase + path, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json',
                'X-Visitor-Token': state.visitorToken || ''
            },
            body: JSON.stringify(body)
        }).then(function (r) { return r.json(); }).catch(function () { return null; });
    }

    function connectRealtime(rt) {
        if (!rt || !rt.enabled || !rt.key || !window.WebSocket) return;
        var scheme = rt.force_tls ? 'wss' : 'ws';
        var wsUrl = scheme + '://' + rt.ws_host + ':' + rt.ws_port + '/app/' + rt.key + '?protocol=7&client=js&version=8.4.0&flash=false';
        try {
            var ws = new WebSocket(wsUrl);
            ws.onopen = function () {
                state.wsConnected = true;
                ws.send(JSON.stringify({ event: 'pusher:subscribe', data: { channel: rt.channel } }));
            };
            ws.onmessage = function (ev) {
                try {
                    var pkt = JSON.parse(ev.data);
                    if (pkt.event === 'livechat.widget.event') {
                        var data = typeof pkt.data === 'string' ? JSON.parse(pkt.data) : pkt.data;
                        handleRealtimeEvent(data.type, data.payload || {});
                    }
                } catch (e) {}
            };
            ws.onclose = function () {
                state.wsConnected = false;
                setTimeout(function () { connectRealtime(rt); }, 6000);
            };
        } catch (e) {}
    }

    function handleRealtimeEvent(type, payload) {
        if (type === 'message.created' && payload.message) {
            var isNew = appendUniqueMessage(payload.message);
            state.agentTyping = false;
            if (payload.message.sender_type === 'bot' || payload.message.sender_type === 'agent') {
                state.aiThinking = false;
            }
            if (isNew && payload.message.sender_type !== 'visitor') {
                if (!state.open) state.unread++;
                else markMessagesRead();
                playChime();
                notifyBrowser(state.appearance.widget_title || 'New Support Reply', payload.message.body || 'Sent an attachment');
            }
            render();
        } else if (type === 'typing') {
            state.agentTyping = Boolean(payload.typing);
            render();
        } else if (type === 'messages.read') {
            for (var i = 0; i < state.messages.length; i++) {
                if (state.messages[i].sender_type === 'visitor') state.messages[i].delivery_status = 'read';
            }
            render();
        } else if (type === 'conversation.updated') {
            if (state.conversation) {
                state.conversation.status = payload.status || state.conversation.status;
            }
            render();
        }
    }

    function startPollingLoop() {
        setInterval(function () {
            if (!state.initialized || !state.visitorToken) return;
            var lastId = getMaxPersistedMessageId();
            var urlChanged = window.location.href !== state.lastKnownUrl;
            if (urlChanged) state.lastKnownUrl = window.location.href;

            var qs = '?website_key=' + encodeURIComponent(websiteKey) +
                '&visitor_token=' + encodeURIComponent(state.visitorToken) +
                '&after_id=' + lastId +
                (urlChanged ? '&page_url=' + encodeURIComponent(window.location.href) + '&page_title=' + encodeURIComponent(document.title) : '');

            fetch(apiBase + '/livechat/widget/poll' + qs, { headers: { 'Accept': 'application/json' } })
                .then(function (r) { return r.json(); })
                .then(function (res) {
                    if (!res || !res.ok) return;
                    var changed = false;
                    if (state.online !== res.online) { state.online = res.online; changed = true; }
                    if (res.conversation) {
                        if (!state.conversation || state.conversation.status !== res.conversation.status || state.conversation.agent_typing !== res.conversation.agent_typing) {
                            changed = true;
                        }
                        state.conversation = res.conversation;
                        state.agentTyping = Boolean(res.conversation.agent_typing);
                    }
                    if (res.messages && res.messages.length) {
                        for (var i = 0; i < res.messages.length; i++) {
                            if (appendUniqueMessage(res.messages[i])) {
                                changed = true;
                                if (res.messages[i].sender_type !== 'visitor') {
                                    if (!state.open) state.unread++;
                                    else markMessagesRead();
                                    playChime();
                                }
                            }
                        }
                    }
                    if (changed) render();
                })
                .catch(function () {});
        }, 4500);
    }

    // Initialize Widget
    fetch(apiBase + '/livechat/widget/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({
            website_key: websiteKey,
            visitor_token: state.visitorToken || null,
            session_token: state.sessionToken || null,
            page_url: window.location.href,
            page_title: document.title,
            referrer_url: document.referrer || null,
            name: (cfg.visitor && cfg.visitor.name) || null,
            email: (cfg.visitor && cfg.visitor.email) || null
        })
    })
    .then(function (r) { return r.json(); })
    .then(function (res) {
        if (!res || !res.ok) {
            if (res && res.error) console.warn('[ModrixChat]', res.error);
            return;
        }
        state.initialized = true;
        state.visitorToken = res.visitor_token;
        state.sessionToken = res.session_token;
        safeSetStorage(localStorage, storageKeyVisitor, res.visitor_token);
        safeSetStorage(sessionStorage, storageKeySession, res.session_token);
        state.visitor = res.visitor || state.visitor;
        state.online = Boolean(res.online);
        state.website = res.website || {};
        state.appearance = res.appearance || {};
        state.departments = res.departments || [];
        state.kbArticles = res.kb_articles || [];
        state.conversation = res.conversation || null;
        state.messages = res.messages || [];
        sortMessagesChronologically();
        state.unread = res.conversation ? (res.conversation.unread_for_visitor || 0) : 0;

        render();
        connectRealtime(res.realtime);
        startPollingLoop();
    })
    .catch(function (err) {
        console.warn('[ModrixChat] Init failed:', err);
    });
})();
