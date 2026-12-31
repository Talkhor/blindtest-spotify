(() => {
  'use strict';

  const BT = window.BT;
  const { CONST, safeGet, safeSet, safeRemove, getRedirectUri, NOISE_REGEX } = BT;
  const STORAGE = CONST.STORAGE;

  // ============================================================
  // Catalogues / heuristiques pour FR, Anglo-saxon & Disney
  // ============================================================
  const DISNEY_FR_QUERIES = [
    '"Walt Disney" vf', 'chanson disney', '"Le Roi Lion"', '"La Reine des Neiges"',
    '"Vaiana"', '"La Petite Sirène"', '"Aladdin" disney', '"La Belle et la Bête"',
    '"Raiponce"', '"Mulan" disney', '"Tarzan" disney', '"Hercule" disney',
    '"Les Aristochats"', '"Le Livre de la Jungle"', '"Encanto" vf', '"Coco" disney',
    '"Toy Story" vf', '"Frère des Ours"', '"Pocahontas" disney', '"Cendrillon" disney',
    '"Blanche-Neige" disney', '"Peter Pan" disney', '"Lilo et Stitch" disney',
    '"Zootopie"', '"Vice-Versa" disney', '"La Princesse et la Grenouille"'
  ];

  const DISNEY_EN_QUERIES = [
    '"Walt Disney Records"', 'disney soundtrack', '"The Lion King" soundtrack',
    '"Frozen" disney', '"Moana" soundtrack', '"Tangled" disney',
    '"Beauty and the Beast" disney', '"The Little Mermaid" disney', '"Aladdin" soundtrack',
    '"Mulan" disney', '"Tarzan" disney', '"Hercules" disney', '"Encanto" soundtrack',
    '"Coco" soundtrack', '"Toy Story" soundtrack', '"Zootopia" disney',
    '"Pocahontas" disney', '"Cinderella" disney', '"The Jungle Book" disney',
    '"The Aristocats" disney', '"Aladdin" "A Whole New World"', '"High School Musical"'
  ];

  const FRENCH_GENRE_MAP = {
    '': ['french pop', 'chanson', 'french hip hop', 'french rock', 'variete francaise', 'french indie pop', 'french reggae'],
    pop: ['french pop', 'chanson', 'variete francaise'],
    rock: ['french rock', 'french indie pop', 'rock en francais'],
    'french pop': ['french pop', 'chanson'],
    chanson: ['chanson', 'variete francaise'],
    'hip-hop': ['french hip hop', 'rap francais'],
    electronic: ['french touch', 'french electronic', 'french house'],
    dance: ['french touch', 'french pop', 'french electronic'],
    house: ['french house', 'french touch'],
    techno: ['french techno', 'french electronic'],
    disco: ['french pop', 'chanson'],
    funk: ['french pop', 'french funk'],
    soul: ['french pop', 'french soul'],
    'r-n-b': ['french r&b', 'french pop'],
    metal: ['french metal', 'french rock'],
    punk: ['french punk', 'french rock'],
    indie: ['french indie pop', 'french indie'],
    alternative: ['french indie pop', 'french rock'],
    jazz: ['french jazz', 'chanson'],
    blues: ['french blues', 'french rock'],
    reggae: ['french reggae'],
    folk: ['chanson', 'french folk'],
    soundtrack: ['french soundtrack', 'chanson']
  };

  const ANGLO_DEFAULT_GENRES = [
    'pop', 'classic rock', 'rock', 'hip-hop', 'indie', 'alternative',
    'r-n-b', 'soul', 'country', 'british pop', 'uk pop', 'punk'
  ];

  const NON_LATIN_SCRIPT_REGEX = /[\u0400-\u04FF\u0590-\u05FF\u0600-\u06FF\u0900-\u097F\u0E00-\u0E7F\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF\u0370-\u03FF]/;
  const NON_ENGLISH_DIACRITICS_REGEX = /[àâäæçéèêëîïôœùûüÿñ¿¡ßãõğışłøåčćšžńźż]/i;
  const FOREIGN_NOT_FRENCH_DIACRITICS_REGEX = /[ñ¿¡ßãõğışłøåčćšžńźż]/i;

  const NON_ENGLISH_STOPWORDS = /\b(dans|pour|avec|sans|tout|tous|nous|vous|chez|aussi|toujours|jamais|maintenant|monde|coeur|soleil|amour|chanson|nuit|femme|homme|petit|petite|votre|notre|cette|elles|suis|etre|avoir|faire|quand|mais|donc|parce|encore|alors|voila|merci|bonjour|bonsoir|rien|mieux|veux|peux|vais|sais|vrai|faux|noche|corazon|siempre|ahora|quiero|pero|tengo|estoy|eres|como|donde|cuando|porque|vida|alma|beso|cielo|tierra|fuego|nicht|ich|und|eine|einer|mein|dein|auch|immer|wieder|liebe|welt|nacht|leben|herz|sono|siamo|tutto|sempre|amore|cuore|notte|giorno|bella|bello|voglio|posso|voce|nao|muito|tudo|agora|quero|tenho|mais)\b/i;

  const FOREIGN_NOT_FRENCH_WORDS = /\b(noche|corazon|siempre|quiero|tengo|estoy|eres|pero|como|donde|cuando|porque|beso|tierra|fuego|nicht|ich|und|ein|eine|einer|mein|dein|immer|wieder|liebe|welt|nacht|leben|herz|sono|siamo|tutto|sempre|amore|cuore|notte|giorno|bella|bello|voglio|posso|voce|nao|muito|tudo|agora|quero|tenho)\b/i;

  const DISNEY_FR_MARKER_REGEX = /(vf|version fran[cç]aise|fran[cç]aise|bande originale|roi lion|reine des neiges|vaiana|petite sir[èe]ne|belle et la b[êe]te|raiponce|aristochats|livre de la jungle|fr[èe]re des ours|cendrillon|blanche[- ]neige|zootopie|vice[- ]versa|princesse et la grenouille|aladdin|mulan|tarzan|hercule|pocahontas|encanto|coco|disney|pixar)/i;
  const DISNEY_EN_MARKER_REGEX = /(original motion picture soundtrack|walt disney|disney|pixar|lion king|frozen|moana|tangled|beauty and the beast|little mermaid|aladdin|mulan|tarzan|hercules|encanto|coco|toy story|zootopia|pocahontas|cinderella|jungle book|aristocats|high school musical)/i;

  // ============================================================
  // PKCE & API Spotify
  // ============================================================
  function randomStr(len = 64) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
    return Array.from(crypto.getRandomValues(new Uint8Array(len)), b => chars[b % chars.length]).join('');
  }

  async function codeChallenge(verifier) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    let bin = '';
    new Uint8Array(digest).forEach(b => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function saveTokens(d) {
    safeSet(STORAGE.accessToken, d.access_token);
    if (d.refresh_token) safeSet(STORAGE.refreshToken, d.refresh_token);
    safeSet(STORAGE.expiresAt, String(Date.now() + ((d.expires_in || 3600) * 1000) - 60000));
  }

  let refreshPromise = null;

  BT.Spotify = {
    getClientId() {
      return (BT.$('clientIdInput')?.value || safeGet(STORAGE.clientId) || CONST.DEFAULT_CLIENT_ID).trim();
    },

    async startLogin() {
      const cid = this.getClientId();
      if (!cid) throw new Error("Colle d'abord ton Client ID Spotify.");
      if (location.protocol === 'file:' || location.hostname === 'localhost') {
        throw new Error('Utilise une URL HTTPS ou http://127.0.0.1:<port>/ pour OAuth Spotify.');
      }
      safeSet(STORAGE.clientId, cid);
      const ver = randomStr(64), chal = await codeChallenge(ver), st = randomStr(24);
      safeSet(STORAGE.verifier, ver); safeSet(STORAGE.oauthState, st);
      location.href = `https://accounts.spotify.com/authorize?${new URLSearchParams({
        client_id: cid, response_type: 'code', redirect_uri: getRedirectUri(),
        scope: CONST.SCOPES, state: st, code_challenge_method: 'S256', code_challenge: chal
      })}`;
    },

    async exchangeCodeForToken(code, retState) {
      const exp = safeGet(STORAGE.oauthState);
      if (exp && retState !== exp) throw new Error('Paramètre OAuth "state" invalide.');
      const cid = this.getClientId(), ver = safeGet(STORAGE.verifier);
      if (!cid || !ver) throw new Error('Session PKCE incomplète.');
      const res = await fetch('https://accounts.spotify.com/api/token', {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: cid, grant_type: 'authorization_code', code,
          redirect_uri: getRedirectUri(), code_verifier: ver
        })
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error_description || d.error || `HTTP ${res.status}`);
      saveTokens(d); safeRemove(STORAGE.verifier); safeRemove(STORAGE.oauthState);
    },

    async ensureValidAccessToken(force = false) {
      if (!force) {
        const t = safeGet(STORAGE.accessToken), exp = Number(safeGet(STORAGE.expiresAt) || '0');
        if (t && Date.now() < exp) return t;
      }
      const rt = safeGet(STORAGE.refreshToken), cid = this.getClientId();
      if (!rt || !cid) return null;
      if (!refreshPromise) {
        refreshPromise = (async () => {
          try {
            const res = await fetch('https://accounts.spotify.com/api/token', {
              method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: new URLSearchParams({ client_id: cid, grant_type: 'refresh_token', refresh_token: rt })
            });
            const d = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error('Refresh échoué');
            saveTokens(d);
            return d.access_token;
          } catch (_) { return null; }
          finally { refreshPromise = null; }
        })();
      }
      return refreshPromise;
    },

    clearTokens() {
      [STORAGE.accessToken, STORAGE.refreshToken, STORAGE.expiresAt, STORAGE.verifier, STORAGE.oauthState].forEach(safeRemove);
    },

    async apiFetch(url, options = {}, retried = false) {
      const token = await this.ensureValidAccessToken(retried);
      if (!token) throw new Error('Session expirée. Reconnecte-toi.');
      const headers = new Headers(options.headers || {});
      headers.set('Authorization', `Bearer ${token}`);
      if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
      const res = await fetch(url, { ...options, headers });
      return (res.status === 401 && !retried) ? this.apiFetch(url, options, true) : res;
    },

    async searchTracks(query, offset) {
      const params = new URLSearchParams({
        q: query, type: 'track', market: 'from_token',
        limit: String(CONST.MAX_LIMIT), offset: String(offset)
      });
      const res = await this.apiFetch(`https://api.spotify.com/v1/search?${params.toString()}`);
      if (res.status === 429) throw new Error("Limite temporaire d'appels Spotify (429). Patiente quelques secondes.");
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(`Erreur recherche Spotify : ${data?.error?.message || 'HTTP ' + res.status}`);
      return data.tracks || { items: [], total: 0 };
    }
  };

  // ============================================================
  // Filtres langue / origine / Disney
  // ============================================================
  function passesOriginFilter(track, targetOrigin, isDisney) {
    const title = track.name || '';
    const album = track.album?.name || '';
    const artists = (track.artists || []).map(a => a.name).join(' ');
    const fullText = `${title} ${album} ${artists}`;

    if (targetOrigin === 'all') {
      if (isDisney) return DISNEY_FR_MARKER_REGEX.test(fullText) || DISNEY_EN_MARKER_REGEX.test(fullText);
      return true;
    }

    // Rejette les écritures non-latines (cyrillique, japonais, coréen, arabe, chinois, etc.)
    if (NON_LATIN_SCRIPT_REGEX.test(fullText)) return false;

    if (targetOrigin === 'fr') {
      if (FOREIGN_NOT_FRENCH_DIACRITICS_REGEX.test(title) || FOREIGN_NOT_FRENCH_DIACRITICS_REGEX.test(album)) return false;
      if (FOREIGN_NOT_FRENCH_WORDS.test(title)) return false;
      if (isDisney) {
        if (/original motion picture soundtrack/i.test(album) && !/(vf|fran[cç]aise|french)/i.test(fullText)) return false;
        return DISNEY_FR_MARKER_REGEX.test(fullText);
      }
      return true;
    }

    if (targetOrigin === 'en') {
      if (NON_ENGLISH_DIACRITICS_REGEX.test(title) || NON_ENGLISH_DIACRITICS_REGEX.test(album)) return false;
      if (NON_ENGLISH_STOPWORDS.test(title)) return false;
      if (/(version fran[cç]aise|\bvf\b|bande originale|chanson fran[cç]aise)/i.test(fullText)) return false;
      if (isDisney) return DISNEY_EN_MARKER_REGEX.test(fullText);
      return true;
    }

    return true;
  }

  function pickCandidate(items, mode, excludeNoise, targetOrigin, isDisney, playedIds) {
    const minDur = mode === 'full' ? 10000 : 31000;
    let pool = (items || []).filter(t => t && t.uri && t.id && t.is_playable !== false && t.duration_ms >= minDur);
    if (excludeNoise) {
      pool = pool.filter(t => !NOISE_REGEX.test(t.name || '') && !NOISE_REGEX.test(t.album?.name || ''));
    }
    pool = pool.filter(t => passesOriginFilter(t, targetOrigin, isDisney));
    if (!pool.length) return null;
    const fresh = pool.filter(t => !playedIds.has(t.id));
    const finalPool = fresh.length ? fresh : pool;
    return finalPool[Math.floor(Math.random() * finalPool.length)];
  }

  async function queryAndPick(query, mode, cap, excludeNoise, targetOrigin, isDisney, playedIds) {
    const first = await BT.Spotify.searchTracks(query, 0);
    if (!first.items?.length || first.total === 0) return null;
    const maxO = Math.max(0, Math.min(first.total, cap) - CONST.MAX_LIMIT);
    const off = maxO > 0 ? Math.floor(Math.random() * (maxO + 1)) : 0;
    if (off > 0) {
      const p = await BT.Spotify.searchTracks(query, off);
      const hit = p.items?.length ? pickCandidate(p.items, mode, excludeNoise, targetOrigin, isDisney, playedIds) : null;
      if (hit) return hit;
    }
    return pickCandidate(first.items, mode, excludeNoise, targetOrigin, isDisney, playedIds);
  }

  function pickRandom(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  BT.Spotify.findRandomTrack = async ({ startYear, endYear, genre, origin, mode, strategy, excludeNoise, playedIds, onStatus }) => {
    const cap = strategy === 'wide' ? CONST.MAX_OFFSET_CAP : CONST.POPULAR_OFFSET_CAP;
    const isDisney = genre === 'disney';
    const yearRange = `${startYear}-${endYear}`;

    const chooseTargetOrigin = () => {
      if (origin === 'fr_en') {
        if (genre === 'french pop' || genre === 'chanson') return 'fr';
        return Math.random() < 0.5 ? 'fr' : 'en';
      }
      return origin;
    };

    // 1. Cas spécial : Musiques Disney
    if (isDisney) {
      const maxTries = 6;
      for (let i = 0; i < maxTries; i++) {
        const effOrigin = origin === 'fr_en' ? (i % 2 === 0 ? 'fr' : 'en') : origin;
        const pool = effOrigin === 'fr'
          ? DISNEY_FR_QUERIES
          : effOrigin === 'en'
            ? DISNEY_EN_QUERIES
            : [...DISNEY_FR_QUERIES, ...DISNEY_EN_QUERIES];
        const base = pickRandom(pool);
        // Tente d'abord dans la plage d'années, puis élargit à tous les classiques si rien ne sort
        const useYear = i < 4;
        const q = useYear ? `${base} year:${yearRange}` : base;
        if (onStatus) onStatus(`Recherche Disney (${effOrigin === 'fr' ? 'FR' : effOrigin === 'en' ? 'EN' : 'FR/EN'}${useYear ? ', ' + yearRange : ', tous classiques'})…`);
        const cand = await queryAndPick(q, mode, cap, excludeNoise, effOrigin, true, playedIds);
        if (cand) return { track: cand, widened: !useYear, label: `Disney${effOrigin === 'fr' ? ' FR' : effOrigin === 'en' ? ' EN' : ''}${useYear ? '' : ' (hors plage)'}` };
      }
      return { track: null, widened: false, label: 'Disney' };
    }

    // 2. Cas général avec origine (FR / Anglo-saxon / FR ou EN / Toutes)
    const years = [];
    for (let y = startYear; y <= endYear; y++) years.push(y);
    const maxAttempts = Math.min(7, Math.max(4, years.length));

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const effOrigin = chooseTargetOrigin();
      const yIdx = years.length ? Math.floor(Math.random() * years.length) : -1;
      const year = yIdx >= 0 ? years.splice(yIdx, 1)[0] : (startYear + Math.floor(Math.random() * (endYear - startYear + 1)));

      let gTag = genre;
      if (effOrigin === 'fr') {
        const mapped = FRENCH_GENRE_MAP[genre] || FRENCH_GENRE_MAP[''];
        gTag = pickRandom(mapped);
      } else if (effOrigin === 'en') {
        if (!genre || genre === 'french pop' || genre === 'chanson') {
          gTag = pickRandom(ANGLO_DEFAULT_GENRES);
        }
      }

      const genrePart = gTag ? (gTag.includes(' ') ? `genre:"${gTag}"` : `genre:${gTag}`) : '';

      if (strategy === 'wide') {
        const letter = CONST.ALPHABET[Math.floor(Math.random() * CONST.ALPHABET.length)];
        const wq = [`${letter}*`, genrePart, `year:${year}`].filter(Boolean).join(' ');
        if (onStatus) onStatus(`Recherche élargie (${year}${effOrigin !== 'all' ? ', ' + effOrigin.toUpperCase() : ''}${gTag ? ', ' + gTag : ''}, « ${letter}* »)…`);
        const wc = await queryAndPick(wq, mode, cap, excludeNoise, effOrigin, false, playedIds);
        if (wc) return { track: wc, widened: false, label: `${yearRange}${effOrigin === 'fr' ? ' • FR' : effOrigin === 'en' ? ' • EN' : ''}` };
      }

      const bq = [genrePart, `year:${year}`].filter(Boolean).join(' ');
      if (onStatus) onStatus(`Recherche (${year}${effOrigin !== 'all' ? ', ' + effOrigin.toUpperCase() : ''}${gTag ? ', ' + gTag : ''})…`);
      let cand = await queryAndPick(bq, mode, cap, excludeNoise, effOrigin, false, playedIds);

      // Repli doux si le genre français spécifique renvoie 0 titre sur une année
      if (!cand && effOrigin === 'fr' && gTag !== 'french pop') {
        const fq = [`genre:"french pop"`, `year:${year}`].join(' ');
        cand = await queryAndPick(fq, mode, cap, excludeNoise, 'fr', false, playedIds);
      }
      if (!cand && excludeNoise && attempt === maxAttempts - 1) {
        cand = await queryAndPick(bq, mode, cap, false, effOrigin, false, playedIds);
      }
      if (cand) return { track: cand, widened: false, label: `${yearRange}${effOrigin === 'fr' ? ' • FR' : effOrigin === 'en' ? ' • EN' : ''}` };
    }

    return { track: null, widened: false, label: yearRange };
  };
})();
