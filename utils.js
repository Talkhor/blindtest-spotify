(() => {
  'use strict';

  const BT = (window.BT = window.BT || {});

  BT.CONST = {
    DEFAULT_CLIENT_ID: '',
    SCOPES: [
      'streaming',
      'user-read-email',
      'user-read-private',
      'user-read-playback-state',
      'user-modify-playback-state',
      'playlist-read-private',
      'playlist-read-collaborative',
      'playlist-modify-private',
      'playlist-modify-public'
    ].join(' '),
    MAX_LIMIT: 10,
    MAX_OFFSET_CAP: 1000,
    POPULAR_OFFSET_CAP: 200,
    ALPHABET: 'abcdefghijklmnopqrstuvwxyz',
    ROOM_CHARS: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
    PLAYER_COLORS: [
      '#1db954', '#3b82f6', '#f59e0b', '#ec4899',
      '#a855f7', '#06b6d4', '#f97316', '#84cc16'
    ],
    PEERJS_CDNS: [
      'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
      'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js'
    ],
    QR_CDN: 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js',
    ICE_SERVERS: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:global.stun.twilio.com:3478' }
    ],
    STORAGE: {
      clientId: 'bt_sp_client_id',
      verifier: 'bt_sp_pkce_verifier',
      oauthState: 'bt_sp_oauth_state',
      accessToken: 'bt_sp_access_token',
      refreshToken: 'bt_sp_refresh_token',
      expiresAt: 'bt_sp_expires_at',
      playerId: 'bt_mp_player_id',
      playerName: 'bt_mp_player_name',
      playerColor: 'bt_mp_player_color',
      hideOnHost: 'bt_mp_hide_on_host',
      blockedArtists: 'bt_sp_blocked_artists_v1',
      playlistTargetModes: 'bt_sp_playlist_targets_v1',
      savePlaylistId: 'bt_sp_save_playlist_v1',
      hostViewMode: 'bt_host_view_mode_v1'
    }
  };

  BT.NOISE_REGEX = /\b(karaok[eé]|tribute|in the style of|made famous by|soundalike|lullaby|berceuse|music box|bo[iî]te [aà] musique|parody|commentary|interview|backing track|ringtone|cover version|piano cover|guitar cover|acoustic cover|piano version|guitar version|live|remix|instrumental|demo|slowed|sped up|nightcore|8d audio|medley|originally performed by|lo-?fi|antholog(?:ie|y)|op[eé]rette|operetta|compilation|best of|greatest hits|coffret|int[eé]grale|archives?|r[ée][ée]dition|reissue|heritage|patrimoine|classiques? de|chansons? d['’]autrefois|vol\.?\s*\d+|volume\s*\d+|songbook|chansonnier)\b/i;

  BT.EDITION_WORDS_REGEX = /\b(remaster(ed)?|live|edit|mix|version|mono|stereo|deluxe|anniversary|demo|bonus|single|album|instrumental|explicit|clean|radio|extended|feat\.?|ft\.?|from|soundtrack|original|reissue|edition|acoustic|re-?recorded|vf|bande\s+originale|b\.?o\.?|extrait|(19|20)\d{2})\b/i;

  BT.$ = id => document.getElementById(id);
  BT.safeGet = k => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  BT.safeSet = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };
  BT.safeRemove = k => { try { localStorage.removeItem(k); } catch (_) {} };
  BT.getRedirectUri = () => window.location.origin + window.location.pathname;

  BT.getRoomPrefix = () => {
    const clean = window.location.pathname.replace(/index\.html$/i, '').replace(/\/+$/, '');
    const str = `${window.location.hostname}${clean}`;
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return `btsp-${(h >>> 0).toString(36).slice(0, 6)}`;
  };

  BT.makeHostPeerId = code => `${BT.getRoomPrefix()}-${String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '')}`;
  BT.generateRoomCode = (len = 5) => Array.from(
    crypto.getRandomValues(new Uint8Array(len)),
    b => BT.CONST.ROOM_CHARS[b % BT.CONST.ROOM_CHARS.length]
  ).join('');

  BT.getOrCreatePlayerId = () => {
    let id = BT.safeGet(BT.CONST.STORAGE.playerId);
    if (!id) {
      id = 'p_' + Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('');
      BT.safeSet(BT.CONST.STORAGE.playerId, id);
    }
    return id;
  };

  BT.formatTime = (ms, roundUp = false) => {
    const raw = Math.max(0, ms / 1000);
    const s = roundUp ? Math.ceil(raw) : Math.round(raw);
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  };

  BT.modeLabel = m => (m === 'start30' ? '30 s début' : m === 'end30' ? '30 s fin' : 'Complet');

  BT.loadScript = src => new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src; s.async = true;
    s.onload = () => resolve(true);
    s.onerror = () => reject(new Error(`Chargement échoué : ${src}`));
    document.head.appendChild(s);
  });

  BT.ensurePeerJsLoaded = async () => {
    if (typeof window.Peer !== 'undefined') return true;
    for (const url of BT.CONST.PEERJS_CDNS) {
      try { await BT.loadScript(url); if (typeof window.Peer !== 'undefined') return true; } catch (_) {}
    }
    throw new Error('Impossible de charger PeerJS (vérifie ton bloqueur ou ta connexion).');
  };

  BT.ensureQrLoaded = async () => {
    if (typeof window.QRCode !== 'undefined') return true;
    try { await BT.loadScript(BT.CONST.QR_CDN); return typeof window.QRCode !== 'undefined'; } catch (_) { return false; }
  };

  // Web Audio SFX
  BT.SFX = {
    ctx: null,
    enabled: true,
    unlock() {
      try {
        if (!this.ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) this.ctx = new AC();
        }
        if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {});
      } catch (_) {}
    },
    tone(freq, dur, type = 'sine', vol = 0.16, delay = 0) {
      if (!this.enabled || !this.ctx) return;
      try {
        const now = this.ctx.currentTime + delay;
        const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
        osc.type = type; osc.frequency.setValueAtTime(freq, now);
        g.gain.setValueAtTime(0.001, now);
        g.gain.exponentialRampToValueAtTime(vol, now + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + dur);
        osc.connect(g); g.connect(this.ctx.destination);
        osc.start(now); osc.stop(now + dur + 0.02);
      } catch (_) {}
    },
    buzz() { this.tone(587.33, 0.22, 'triangle', 0.22, 0); this.tone(880, 0.28, 'sine', 0.18, 0.04); },
    win() { this.tone(523.25, 0.14, 'triangle', 0.16, 0); this.tone(659.25, 0.14, 'triangle', 0.16, 0.08); this.tone(783.99, 0.26, 'triangle', 0.18, 0.16); },
    wrong() { this.tone(185, 0.18, 'sawtooth', 0.12, 0); this.tone(138, 0.28, 'sawtooth', 0.12, 0.12); },
    tick() { this.tone(900, 0.05, 'sine', 0.07, 0); }
  };

  // Vérification floue (Levenshtein + variantes vocales)
  BT.stripTrackDecorations = title => {
    let s = String(title || '').replace(/\s*[\(\[]([^\)\]]*)[\)\]]/g, (m, inner) => (
      BT.EDITION_WORDS_REGEX.test(inner) ? '' : m
    ));
    const d = s.search(/\s+[-–—]\s+/);
    if (d > 0 && BT.EDITION_WORDS_REGEX.test(s.slice(d))) s = s.slice(0, d);
    // Retire les mentions "De "La Reine des Neiges""
    s = s.replace(/\s+de\s+["«][^"»]+["»]/gi, '');
    return s.trim() || String(title || '').trim();
  };

  BT.normalizeText = str => String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`]/g, ' ')
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(the|a|an|le|la|les|l|un|une|des)\s+/, '');

  BT.levenshtein = (a, b) => {
    const m = a.length, n = b.length;
    if (!m) return n; if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const curr = [i];
      for (let j = 1; j <= n; j++) {
        curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = curr;
    }
    return prev[n];
  };

  BT.evaluateSingle = (guessRaw, targetRaw, isTitle = false) => {
    const ng = BT.normalizeText(guessRaw);
    if (!ng) return 'skip';
    const cands = [BT.normalizeText(isTitle ? BT.stripTrackDecorations(targetRaw) : targetRaw)];
    if (isTitle) {
      const fn = BT.normalizeText(targetRaw);
      if (fn && fn !== cands[0]) cands.push(fn);
    }
    let best = 'miss';
    for (const nt of cands) {
      if (!nt) continue;
      if (ng === nt) return 'exact';
      const maxLen = Math.max(ng.length, nt.length);
      const sim = 1 - BT.levenshtein(ng, nt) / maxLen;
      if (sim >= 0.84) return 'exact';
      if (sim >= 0.65 && ng.length >= 3) best = 'close';
      else if (ng.length >= 4 && (nt.includes(ng) || ng.includes(nt)) && Math.min(ng.length, nt.length) / maxLen >= 0.58) {
        best = 'close';
      }
    }
    return best;
  };

  BT.evaluateArtists = (guessRaw, artistsArr) => {
    if (!BT.normalizeText(guessRaw)) return 'skip';
    const names = (artistsArr || []).map(a => a.name).filter(Boolean);
    if (!names.length) return 'miss';
    let best = 'miss';
    for (const nm of [...names, names.join(' ')]) {
      const st = BT.evaluateSingle(guessRaw, nm, false);
      if (st === 'exact') return 'exact';
      if (st === 'close') best = 'close';
    }
    return best;
  };

  BT.evalBest = (main, alts, fn) => {
    const list = Array.isArray(alts) && alts.length ? [main, ...alts] : [main];
    let best = 'skip';
    for (const c of list) {
      if (!c || !String(c).trim()) continue;
      const st = fn(c);
      if (st === 'exact') return 'exact';
      if (st === 'close') best = 'close';
      else if (best === 'skip') best = 'miss';
    }
    return best;
  };

  BT.statusLabel = st => (
    st === 'exact' ? 'Exact' :
    st === 'close' ? 'Proche (toléré)' :
    st === 'skip' ? 'Non renseigné' : 'Raté'
  );

  // Dictée vocale partagée (Web Speech API)
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  BT.hasSpeechRec = Boolean(SpeechRec);
  BT.fieldAlts = { guessTitle: [], guessArtist: [], pGuessTitle: [], pGuessArtist: [] };

  const voiceGroups = {
    solo: { lang: 'fr-FR', langBtnId: 'soloVoiceLang', statusId: 'soloVoiceStatus', prefix: 'Dictée' },
    player: { lang: 'fr-FR', langBtnId: 'pVoiceLang', statusId: 'pVoiceStatus', prefix: 'Langue' }
  };
  let activeRec = null, activeMicBtn = null;

  function restoreMicBtn(btn) {
    if (!btn) return;
    btn.classList.remove('listening');
    if (btn.dataset.idle) {
      btn.textContent = '';
      const ico = document.createElement('span'); ico.className = 'ico'; ico.textContent = '🎙️';
      const lbl = document.createElement('span'); lbl.textContent = btn.dataset.idle;
      btn.append(ico, lbl);
    } else btn.textContent = '🎙️';
  }

  function setMicBtnListening(btn) {
    btn.classList.add('listening');
    if (btn.dataset.idle) {
      btn.textContent = '';
      const ico = document.createElement('span'); ico.className = 'ico'; ico.textContent = '⏹️';
      const lbl = document.createElement('span'); lbl.textContent = 'Arrêter';
      btn.append(ico, lbl);
    } else btn.textContent = '⏹️';
  }

  BT.stopActiveVoice = () => {
    if (activeRec) { try { activeRec.abort(); } catch (_) {} }
    if (activeMicBtn) restoreMicBtn(activeMicBtn);
    activeRec = null; activeMicBtn = null;
  };

  BT.setVoiceMsg = (gKey, text, kind = '') => {
    const box = BT.$(voiceGroups[gKey]?.statusId);
    if (!box) return;
    box.textContent = text;
    box.className = 'voice-status' + (kind ? ` ${kind}` : '');
  };

  BT.clearVoiceAlts = ids => ids.forEach(id => { BT.fieldAlts[id] = []; });

  BT.initVoiceDictation = () => {
    Object.keys(BT.fieldAlts).forEach(id => {
      const inp = BT.$(id);
      if (inp) inp.addEventListener('input', () => { BT.fieldAlts[id] = []; });
    });

    Object.values(voiceGroups).forEach(cfg => {
      const btn = BT.$(cfg.langBtnId);
      if (!btn) return;
      if (!SpeechRec) { btn.classList.add('hidden'); return; }
      btn.addEventListener('click', () => {
        cfg.lang = cfg.lang === 'fr-FR' ? 'en-US' : 'fr-FR';
        btn.textContent = `${cfg.prefix} : ${cfg.lang === 'fr-FR' ? 'FR' : 'EN'}`;
      });
    });

    const allMicBtns = document.querySelectorAll('.btn-mic, .btn-big-mic');
    if (!SpeechRec) {
      allMicBtns.forEach(b => b.classList.add('hidden'));
      BT.$('pVocalNoApi')?.classList.remove('hidden');
      BT.$('pVocalBtnsRow')?.classList.add('hidden');
      BT.setVoiceMsg('player', 'Dictée intégrée indisponible ici : utilise le micro de ton clavier.');
      return;
    }

    allMicBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const gKey = btn.dataset.group, targetId = btn.dataset.target;
        const input = BT.$(targetId);
        if (!input || input.disabled) return;
        if (activeRec && activeMicBtn === btn) { try { activeRec.stop(); } catch (_) {} return; }
        BT.stopActiveVoice();

        const lang = voiceGroups[gKey].lang;
        const rec = new SpeechRec();
        rec.lang = lang; rec.continuous = false; rec.interimResults = true; rec.maxAlternatives = 3;
        activeRec = rec; activeMicBtn = btn; setMicBtnListening(btn);
        BT.setVoiceMsg(gKey, `Écoute (${lang === 'fr-FR' ? 'FR' : 'EN'})… parle près du micro.`, 'ok');

        rec.onresult = ev => {
          let fin = '', inter = '';
          const alts = new Set();
          for (let i = 0; i < ev.results.length; i++) {
            const r = ev.results[i];
            if (r.isFinal) {
              fin += r[0].transcript + ' ';
              for (let j = 0; j < r.length; j++) {
                const t = (r[j].transcript || '').trim();
                if (t) alts.add(t);
              }
            } else inter += r[0].transcript;
          }
          if (fin.trim()) {
            input.value = fin.trim();
            BT.fieldAlts[targetId] = Array.from(alts).slice(0, 5);
          } else if (inter.trim()) {
            input.value = inter.trim();
          }
        };
        rec.onerror = ev => {
          const msgs = {
            'not-allowed': 'Autorisation micro refusée dans le navigateur.',
            'audio-capture': 'Aucun micro détecté.',
            'no-speech': 'Aucune voix détectée — réessaie plus près du micro.',
            'network': 'Erreur réseau pendant la reconnaissance vocale.'
          };
          BT.setVoiceMsg(gKey, msgs[ev.error] || `Erreur micro : ${ev.error}`, 'err');
        };
        rec.onend = () => {
          if (BT.$(voiceGroups[gKey].statusId)?.textContent.startsWith('Écoute')) {
            BT.setVoiceMsg(gKey, input.value ? 'Vérifie le texte puis valide.' : '');
          }
          if (activeMicBtn === btn) { restoreMicBtn(btn); activeRec = null; activeMicBtn = null; }
        };
        try { rec.start(); } catch (_) {
          BT.setVoiceMsg(gKey, 'Impossible de démarrer le micro.', 'err');
          BT.stopActiveVoice();
        }
      });
    });
  };
})();
