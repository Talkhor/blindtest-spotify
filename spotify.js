(() => {
  'use strict';

  const BT = window.BT;
  const { CONST, safeGet, safeSet, safeRemove, getRedirectUri, NOISE_REGEX } = BT;
  const STORAGE = CONST.STORAGE;
  const ORIGIN_CACHE_KEY = 'bt_artist_origin_cache_v2';
  const ORIGIN_CACHE_MAX = 800;

  // ============================================================
  // Catalogues / requêtes ciblées FR, Anglo-saxon & Disney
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
    '"The Aristocats" disney', '"A Whole New World" disney', '"High School Musical"'
  ];

  const FRENCH_GENRE_MAP = {
    '': ['chanson', 'french pop', 'french hip hop', 'variete francaise', 'french rock', 'french indie pop', 'french reggae'],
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

  // Genres qui limitent les titres latino/reggeaton lorsque "Tous les styles" est choisi
  const ANGLO_DEFAULT_GENRES = [
    'classic rock', 'rock', 'british pop', 'uk pop', 'indie', 'alternative',
    'country', 'hip-hop', 'r-n-b', 'soul', 'punk', 'pop'
  ];

  // ============================================================
  // Identifiants Wikidata (vérification pays + langue des artistes)
  // ============================================================
  const WD_FRANCE = new Set(['Q142']);
  const WD_ANGLO = new Set(['Q30', 'Q145', 'Q21', 'Q22', 'Q25', 'Q27', 'Q408', 'Q664']); // US, UK, Angleterre, Écosse, Pays de Galles, Irlande, Australie, NZ
  const WD_BILINGUAL_FR_EN = new Set(['Q16']); // Canada
  const WD_MAYBE_FR = new Set(['Q31', 'Q39', 'Q32']); // Belgique, Suisse, Luxembourg
  const WD_LANG_FR = 'Q150';
  const WD_LANG_EN = 'Q1860';
  const WD_LANG_ES = 'Q1321';
  const WD_MUSIC_INSTANCES = new Set(['Q215380', 'Q5741069', 'Q9212979', 'Q2088357']);

  const WD_MUSIC_DESC_REGEX = /(chanteu|musicien|rappeu|compositr|compositeu|groupe|duo|trio|dj\b|disc[- ]jockey|auteur[- ]compositeur|producteur de musique|interpr[eè]te|singer|songwriter|rapper|musician|band\b|vocalist|composer|record producer|music group)/i;
  const WD_FOREIGN_DESC_REGEX = /(espagnol|portoricain|colombien|mexicain|argentin|cubain|v[eé]n[eé]zu[eé]lien|chilien|p[eé]ruvien|dominicain|panam[eé]en|br[eé]silien|portugais|italien|allemand|autrichien|n[eé]erlandais|su[eé]dois|norv[eé]gien|danois|polonais|roumain|turc|grec|russe|ukrainien|cor[eé]en|japonais|chinois|indien|nig[eé]rian|ghana[eé]en|s[eé]n[eé]galais|spanish|puerto rican|colombian|mexican|argentin|cuban|venezuelan|chilean|peruvian|dominican|panamanian|brazilian|portuguese|italian|german|austrian|dutch|swedish|norwegian|danish|polish|romanian|turkish|greek|russian|ukrainian|korean|japanese|chinese|indian|latino|reggaeton)/i;
  const WD_FR_DESC_REGEX = /(fran[cç]ais|fran[cç]aise|franco[- ]|qu[eé]b[eé]cois)/i;
  const WD_ANGLO_DESC_REGEX = /(am[eé]ricain|britannique|anglais|[eé]cossais|gallois|irlandais|australien|n[eé]o[- ]z[eé]landais|american|british|english|scottish|welsh|irish|australian|new zealand)/i;
  const WD_MAYBE_FR_DESC_REGEX = /(belge|suisse|luxembourgeois|belgian|swiss)/i;

  // ============================================================
  // Pré-filtrage lexical rapide (titres & albums uniquement)
  // ============================================================
  const NON_LATIN_SCRIPT_REGEX = /[\u0400-\u04FF\u0590-\u05FF\u0600-\u06FF\u0900-\u097F\u0E00-\u0E7F\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF\u0370-\u03FF]/;
  const SPANISH_OR_OTHER_DIACRITICS_REGEX = /[áíóúñ¿¡ßãõğışłøåčćšžńźż]/i;
  const FRENCH_ONLY_DIACRITICS_REGEX = /[àâäæçéèêëîïôœùûüÿ]/i;
  const ALL_NON_EN_DIACRITICS_REGEX = /[àâäæçéèêëîïôœùûüÿáíóúñ¿¡ßãõğışłøåčćšžńźż]/i;

  // Mots espagnols / italiens / allemands / portugais sans ambiguïté (hors "sin", "bien", "mal", "solo", "bella")
  const FOREIGN_STOPWORDS_REGEX = /\b(el|los|las|una|del|con|por|para|mas|pero|soy|eres|estoy|esta|estan|tengo|quiero|quiere|baila|bailando|bailar|dame|dale|dime|oye|vamos|ven|mira|canta|siento|siempre|nunca|ahora|hoy|ayer|aqui|alla|donde|cuando|porque|como|todo|toda|todos|nada|poco|tanto|muy|bueno|buena|bonito|bonita|guapo|guapa|loco|loca|negro|negra|blanco|blanca|dulce|caliente|fiesta|verano|noche|corazon|beso|besos|ojos|manos|vida|alma|cielo|fuego|agua|tierra|calle|mami|papi|chica|chico|mujer|hombre|amor|junto|juntos|conmigo|contigo|mientras|hasta|otro|otra|adios|gracias|bichota|perreo|reggaeton|gasolina|despacito|amore|cuore|notte|giorno|sempre|sono|siamo|tutto|voglio|posso|nicht|ich|und|ein|eine|einer|mein|dein|immer|wieder|liebe|welt|nacht|leben|herz|voce|nao|muito|tudo|agora|quero|tenho|minha|meu|seu|sua)\b/i;

  // Mots français sans ambiguïté avec l'anglais (hors "on", "me", "son", "a", "de", "la")
  const FRENCH_TITLE_MARKERS_REGEX = /\b(je|tu|elle|elles|nous|vous|pas|qui|quoi|mon|ton|mes|tes|ses|des|une|suis|sont|rien|trop|tout|tous|avec|sans|pour|chez|donc|mais|parce|moi|toi|lui|eux|ici|oui|bonjour|bonsoir|merci|vie|coeur|nuit|femme|homme|amour|aime|aimer|oublier|alors|jamais|toujours|encore|avant|apres|dans|cette|votre|notre|vrai|faux|vais|sais|veux|peux|etait|etaient|danse|danser|chante|chanter|chanson|soleil|etoile|monde|papa|maman|fille|garcon|peu|etre|avoir|faire|quand|comment|pourquoi|comme|petit|petite|grand|grande|beau|belle|bon|bonne|joli|jolie|balance|bebe|ciel|temps|jour|matin|soir|demain|hier|ensemble|jamais|toujours|personne|quelque|voila)\b/i;
  const FRENCH_CONTRACTION_REGEX = /(?:^|[\s(])(?:j|c|qu|n|m|t|d|l|s)['’][a-zàâäéèêëîïôœùûüÿ]/i;

  // Mots anglais courants (distingue les titres anglais chez un artiste bilingue ou français)
  const ENGLISH_TITLE_MARKERS_REGEX = /\b(the|you|your|you're|my|we|our|they|their|this|that|these|those|with|without|from|into|about|just|like|what|when|where|why|how|who|have|has|had|will|would|could|should|get|got|let|say|see|stay|play|day|days|way|eyes|mind|world|good|bad|little|right|wrong|still|here|there|again|only|been|were|being|love|baby|heart|night|time|life|know|feel|make|take|want|need|come|back|down|away|never|always|forever|tonight|girl|boy|dream|dreams|sweet|crazy|happy|lonely|sorry|hello|goodbye|dancing|home|free|hold|give|tell|keep|shake|better|best|nothing|something|everything|alone|together|gonna|wanna|gotta|can't|don't|won't|didn't|isn't|wasn't|ain't|it's|i'm|i'll|i've|we're|they're|you'll)\b/i;

  const DISNEY_FR_MARKER_REGEX = /(vf|version fran[cç]aise|fran[cç]aise|bande originale|roi lion|reine des neiges|vaiana|petite sir[èe]ne|belle et la b[êe]te|raiponce|aristochats|livre de la jungle|fr[èe]re des ours|cendrillon|blanche[- ]neige|zootopie|vice[- ]versa|princesse et la grenouille|aladdin|mulan|tarzan|hercule|pocahontas|encanto|coco|disney|pixar)/i;
  const DISNEY_EN_MARKER_REGEX = /(original motion picture soundtrack|walt disney|disney|pixar|lion king|frozen|moana|tangled|beauty and the beast|little mermaid|aladdin|mulan|tarzan|hercules|encanto|coco|toy story|zootopia|pocahontas|cinderella|jungle book|aristocats|high school musical)/i;

  // ============================================================
  // Cache persistant d'origine d'artistes (Wikidata)
  // ============================================================
  let originCache = null;
  let wikidataUnavailable = false;
  let wikidataConsecutiveFails = 0;

  function loadOriginCache() {
    if (originCache) return originCache;
    try {
      const raw = safeGet(ORIGIN_CACHE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      originCache = (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (_) {
      originCache = {};
    }
    return originCache;
  }

  function saveOriginCache() {
    if (!originCache) return;
    const keys = Object.keys(originCache);
    if (keys.length > ORIGIN_CACHE_MAX) {
      keys.slice(0, keys.length - ORIGIN_CACHE_MAX).forEach(k => { delete originCache[k]; });
    }
    try { safeSet(ORIGIN_CACHE_KEY, JSON.stringify(originCache)); } catch (_) {}
  }

  function artistCacheKey(name) {
    return String(name || '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  async function fetchJsonWithTimeout(url, timeoutMs = 4000) {
    const ctrl = new AbortController();
    const tid = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      // Aucun en-tête personnalisé : évite tout blocage CORS preflight sur Wikidata
      const res = await fetch(url, { signal: ctrl.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(tid);
    }
  }

  function extractClaimIds(entity, prop) {
    const arr = entity?.claims?.[prop];
    if (!Array.isArray(arr)) return [];
    const out = [];
    arr.forEach(snak => {
      const id = snak?.mainsnak?.datavalue?.value?.id;
      if (id) out.push(id);
    });
    return out;
  }

  function classifyWikidataEntity(entity, fallbackDesc = '') {
    const descFr = entity?.descriptions?.fr?.value || fallbackDesc || '';
    const descEn = entity?.descriptions?.en?.value || '';
    const desc = `${descFr} ${descEn}`.trim();

    const p31 = extractClaimIds(entity, 'P31');
    const isHuman = p31.includes('Q5');
    const isGroup = p31.some(id => WD_MUSIC_INSTANCES.has(id));
    const looksMusical = isGroup || WD_MUSIC_DESC_REGEX.test(desc);
    if (!looksMusical && !isHuman) return null;

    const countries = new Set([
      ...extractClaimIds(entity, 'P27'),
      ...extractClaimIds(entity, 'P495')
    ]);
    const langs = new Set(extractClaimIds(entity, 'P1412'));

    // Rejet immédiat si l'artiste déclare la langue espagnole
    if (langs.has(WD_LANG_ES)) {
      return 'foreign';
    }

    // Rejet immédiat si tous ses pays sont hors zone FR / Anglo / Canada / BE-CH-LU
    const hasAllowedCountry = [...countries].some(c => (
      WD_FRANCE.has(c) || WD_ANGLO.has(c) || WD_BILINGUAL_FR_EN.has(c) || WD_MAYBE_FR.has(c)
    ));
    if (countries.size > 0 && !hasAllowedCountry) {
      return 'foreign';
    }

    const hasFrance = [...countries].some(c => WD_FRANCE.has(c));
    const hasAnglo = [...countries].some(c => WD_ANGLO.has(c));
    const hasBilingual = [...countries].some(c => WD_BILINGUAL_FR_EN.has(c));
    const hasMaybeFr = [...countries].some(c => WD_MAYBE_FR.has(c));

    // Double nationalité franco-américaine / franco-britannique : on tranche sur le titre
    if (hasFrance && hasAnglo) return 'fr_en_both';

    if (hasFrance) {
      if (langs.has(WD_LANG_EN) && !langs.has(WD_LANG_FR)) return 'fr_en_both';
      return 'fr';
    }

    if (hasAnglo) {
      if (WD_FOREIGN_DESC_REGEX.test(desc) && !WD_ANGLO_DESC_REGEX.test(desc)) return 'foreign';
      return 'en';
    }

    if (hasBilingual) {
      if (langs.has(WD_LANG_FR) && !langs.has(WD_LANG_EN)) return 'fr';
      if (langs.has(WD_LANG_EN) && !langs.has(WD_LANG_FR)) return 'en';
      return 'fr_en_both';
    }

    if (hasMaybeFr) {
      if (langs.has(WD_LANG_FR) && !langs.has(WD_LANG_EN)) return 'fr';
      if (langs.has(WD_LANG_EN) && !langs.has(WD_LANG_FR)) return 'en';
      if (langs.size > 0 && !langs.has(WD_LANG_FR) && !langs.has(WD_LANG_EN)) return 'foreign';
      return 'fr_en_both';
    }

    // Repli sur la description Wikidata si P27/P495 est vide
    if (WD_FOREIGN_DESC_REGEX.test(desc) && !WD_FR_DESC_REGEX.test(desc) && !WD_ANGLO_DESC_REGEX.test(desc)) {
      return 'foreign';
    }
    if (WD_FR_DESC_REGEX.test(desc) && WD_ANGLO_DESC_REGEX.test(desc)) return 'fr_en_both';
    if (WD_FR_DESC_REGEX.test(desc)) return 'fr';
    if (WD_ANGLO_DESC_REGEX.test(desc)) return 'en';
    if (WD_MAYBE_FR_DESC_REGEX.test(desc)) return 'fr_en_both';

    return 'unknown';
  }

  async function resolveArtistOrigin(artistName) {
    const cache = loadOriginCache();
    const key = artistCacheKey(artistName);
    if (!key) return 'unknown';

    const cached = cache[key];
    if (cached && cached.v && (Date.now() - (cached.t || 0) < 30 * 86400000)) {
      return cached.v;
    }
    if (wikidataUnavailable) return 'unknown';

    try {
      const searchUrl = `https://www.wikidata.org/w/api.php?${new URLSearchParams({
        action: 'wbsearchentities',
        search: artistName,
        language: 'fr',
        uselang: 'fr',
        type: 'item',
        limit: '5',
        format: 'json',
        origin: '*'
      })}`;
      const sData = await fetchJsonWithTimeout(searchUrl, 4000);
      wikidataConsecutiveFails = 0;

      const hits = Array.isArray(sData?.search) ? sData.search : [];
      if (!hits.length) {
        cache[key] = { v: 'unknown', t: Date.now() };
        saveOriginCache();
        return 'unknown';
      }

      const normTarget = key.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const scored = hits.map((h, idx) => {
        const lbl = String(h.label || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const dsc = String(h.description || '');
        let score = 0;
        if (lbl === normTarget) score += 10;
        else if (lbl.includes(normTarget) || normTarget.includes(lbl)) score += 3;
        if (WD_MUSIC_DESC_REGEX.test(dsc)) score += 8;
        if (/(commune|ville|film|album|chanson|village|rivi[eè]re|footballeur|cycliste|city|town|song|movie)/i.test(dsc) && !WD_MUSIC_DESC_REGEX.test(dsc)) {
          score -= 8;
        }
        score -= idx * 0.2;
        return { h, score };
      }).filter(x => x.score >= 3).sort((a, b) => b.score - a.score);

      const candidates = (scored.length ? scored : hits.slice(0, 2).map(h => ({ h, score: 0 }))).slice(0, 4);
      const ids = candidates.map(c => c.h.id).filter(Boolean);
      if (!ids.length) {
        cache[key] = { v: 'unknown', t: Date.now() };
        saveOriginCache();
        return 'unknown';
      }

      const entUrl = `https://www.wikidata.org/w/api.php?${new URLSearchParams({
        action: 'wbgetentities',
        ids: ids.join('|'),
        props: 'claims|descriptions',
        languages: 'fr|en',
        format: 'json',
        origin: '*'
      })}`;
      const eData = await fetchJsonWithTimeout(entUrl, 4500);
      const entities = eData?.entities || {};

      let verdict = 'unknown';
      for (const c of candidates) {
        const ent = entities[c.h.id];
        if (!ent) continue;
        if (c.score < 8 && !WD_MUSIC_DESC_REGEX.test(`${ent?.descriptions?.fr?.value || ''} ${ent?.descriptions?.en?.value || ''}`)) {
          continue;
        }
        const cls = classifyWikidataEntity(ent, c.h.description || '');
        if (cls && cls !== 'unknown') {
          verdict = cls;
          break;
        }
      }

      cache[key] = { v: verdict, t: Date.now() };
      saveOriginCache();
      return verdict;
    } catch (_) {
      wikidataConsecutiveFails += 1;
      if (wikidataConsecutiveFails >= 4) wikidataUnavailable = true;
      return 'unknown';
    }
  }

  function detectTitleLanguage(title) {
    const t = String(title || '');
    if (NON_LATIN_SCRIPT_REGEX.test(t)) return 'foreign';
    if (SPANISH_OR_OTHER_DIACRITICS_REGEX.test(t) || FOREIGN_STOPWORDS_REGEX.test(t)) return 'foreign';

    let frScore = 0;
    let enScore = 0;
    if (FRENCH_ONLY_DIACRITICS_REGEX.test(t)) frScore += 3;
    if (FRENCH_CONTRACTION_REGEX.test(t)) frScore += 3;
    const frMatches = t.match(new RegExp(FRENCH_TITLE_MARKERS_REGEX.source, 'gi')) || [];
    const enMatches = t.match(new RegExp(ENGLISH_TITLE_MARKERS_REGEX.source, 'gi')) || [];
    frScore += frMatches.length * 2;
    enScore += enMatches.length * 2;

    if (frScore >= 2 && frScore > enScore) return 'fr';
    if (enScore >= 2 && enScore > frScore) return 'en';
    if (frScore > 0 && enScore === 0) return 'fr';
    if (enScore > 0 && frScore === 0) return 'en';
    return 'ambiguous';
  }

  function passesFastTextFilter(track, origin, isDisney) {
    const title = track.name || '';
    const album = track.album?.name || '';
    const artists = (track.artists || []).map(a => a.name).join(' ');
    const fullText = `${title} ${album} ${artists}`;

    if (origin === 'all') {
      return isDisney ? (DISNEY_FR_MARKER_REGEX.test(fullText) || DISNEY_EN_MARKER_REGEX.test(fullText)) : true;
    }

    if (NON_LATIN_SCRIPT_REGEX.test(fullText)) return false;
    if (SPANISH_OR_OTHER_DIACRITICS_REGEX.test(title) || SPANISH_OR_OTHER_DIACRITICS_REGEX.test(album)) return false;
    if (FOREIGN_STOPWORDS_REGEX.test(title) || FOREIGN_STOPWORDS_REGEX.test(album)) return false;

    if (origin === 'en') {
      // Sur "Uniquement anglo-saxon", rejette les accents dans le TITRE (garde "Beyoncé", "Zoé", etc.)
      if (ALL_NON_EN_DIACRITICS_REGEX.test(title)) return false;
      if (/(version fran[cç]aise|\bvf\b|bande originale|chanson fran[cç]aise)/i.test(fullText)) return false;
      if (FRENCH_CONTRACTION_REGEX.test(title)) return false;
      const tLang = detectTitleLanguage(title);
      if (tLang === 'fr' || tLang === 'foreign') return false;
      if (isDisney) return DISNEY_EN_MARKER_REGEX.test(fullText);
      return true;
    }

    if (origin === 'fr') {
      const tLang = detectTitleLanguage(title);
      if (tLang === 'foreign') return false;
      if (isDisney) {
        if (/original motion picture soundtrack/i.test(album) && !/(vf|fran[cç]aise|french)/i.test(fullText)) return false;
        return DISNEY_FR_MARKER_REGEX.test(fullText);
      }
      return true;
    }

    if (isDisney) return DISNEY_FR_MARKER_REGEX.test(fullText) || DISNEY_EN_MARKER_REGEX.test(fullText);
    return true;
  }

  async function verifyTrackOriginStrict(track, wantedOrigin, isDisney) {
    if (wantedOrigin === 'all') return true;
    if (!passesFastTextFilter(track, wantedOrigin, isDisney)) return false;

    const artistNames = (track.artists || []).map(a => a.name).filter(Boolean).slice(0, 3);
    if (!artistNames.length) return false;

    const fullText = `${track.name || ''} ${track.album?.name || ''}`;
    const explicitFrDisney = isDisney && /(version fran[cç]aise|\bvf\b|bande originale fran[cç]aise|roi lion|reine des neiges|vaiana|petite sir[èe]ne|belle et la b[êe]te|raiponce|aristochats|livre de la jungle|fr[èe]re des ours|cendrillon|blanche[- ]neige|zootopie|vice[- ]versa|princesse et la grenouille)/i.test(fullText);
    const explicitEnDisney = isDisney && /original motion picture soundtrack/i.test(fullText) && !explicitFrDisney;

    const origins = [];
    for (const nm of artistNames) {
      origins.push(await resolveArtistOrigin(nm));
    }

    // Rejette tout morceau impliquant un artiste espagnol/latino/étranger (principal ou feat.)
    if (origins.includes('foreign')) return false;

    const primary = origins[0];
    const tLang = detectTitleLanguage(track.name || '');

    if (wantedOrigin === 'fr') {
      if (primary === 'fr') return tLang !== 'en' && tLang !== 'foreign';
      if (primary === 'fr_en_both') return tLang === 'fr';
      if (primary === 'en') return false;
      if (explicitFrDisney) return true;
      if (wikidataUnavailable) return tLang === 'fr';
      return false;
    }

    if (wantedOrigin === 'en') {
      if (primary === 'en') return tLang !== 'fr' && tLang !== 'foreign';
      if (primary === 'fr_en_both') return tLang === 'en' && !/(france|french|\bvf\b)/i.test(fullText);
      if (primary === 'fr') return false;
      if (explicitEnDisney) return tLang !== 'fr';
      if (wikidataUnavailable) return tLang === 'en';
      return false;
    }

    // wantedOrigin === 'fr_en'
    if (primary === 'fr' || primary === 'en' || primary === 'fr_en_both') return tLang !== 'foreign';
    if (explicitFrDisney || explicitEnDisney) return true;
    if (wikidataUnavailable) return tLang === 'fr' || tLang === 'en';
    return false;
  }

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

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function pickRandom(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  async function pickVerifiedCandidate(items, mode, excludeNoise, wantedOrigin, isDisney, playedIds, onStatus) {
    const minDur = mode === 'full' ? 10000 : 31000;
    let pool = (items || []).filter(t => t && t.uri && t.id && t.is_playable !== false && t.duration_ms >= minDur);
    if (excludeNoise) {
      pool = pool.filter(t => !NOISE_REGEX.test(t.name || '') && !NOISE_REGEX.test(t.album?.name || ''));
    }
    const fresh = shuffle(pool.filter(t => !playedIds.has(t.id)));
    const ordered = fresh.length ? fresh : shuffle(pool);

    for (const track of ordered) {
      if (!passesFastTextFilter(track, wantedOrigin, isDisney)) continue;
      if (wantedOrigin !== 'all' && onStatus) {
        onStatus(`Vérification artiste via Wikidata (${wantedOrigin === 'fr' ? 'FR' : wantedOrigin === 'en' ? 'Anglo' : 'FR/EN'})…`);
      }
      if (await verifyTrackOriginStrict(track, wantedOrigin, isDisney)) return track;
    }
    return null;
  }

  async function queryAndPick(query, mode, cap, excludeNoise, wantedOrigin, isDisney, playedIds, onStatus) {
    const first = await BT.Spotify.searchTracks(query, 0);
    if (!first.items?.length || first.total === 0) return null;
    const maxO = Math.max(0, Math.min(first.total, cap) - CONST.MAX_LIMIT);
    const off = maxO > 0 ? Math.floor(Math.random() * (maxO + 1)) : 0;
    if (off > 0) {
      const p = await BT.Spotify.searchTracks(query, off);
      const hit = p.items?.length
        ? await pickVerifiedCandidate(p.items, mode, excludeNoise, wantedOrigin, isDisney, playedIds, onStatus)
        : null;
      if (hit) return hit;
    }
    return pickVerifiedCandidate(first.items, mode, excludeNoise, wantedOrigin, isDisney, playedIds, onStatus);
  }

  BT.Spotify.findRandomTrack = async ({ startYear, endYear, genre, origin, mode, strategy, excludeNoise, playedIds, onStatus }) => {
    const cap = strategy === 'wide' ? CONST.MAX_OFFSET_CAP : CONST.POPULAR_OFFSET_CAP;
    const isDisney = genre === 'disney';
    const yearRange = `${startYear}-${endYear}`;
    wikidataUnavailable = false;
    wikidataConsecutiveFails = 0;

    const labelSuffix = origin === 'fr' ? ' • FR' : origin === 'en' ? ' • Anglo' : origin === 'fr_en' ? ' • FR/EN' : '';

    const chooseQueryOrigin = attemptIdx => {
      if (origin === 'fr_en') {
        if (genre === 'french pop' || genre === 'chanson') return 'fr';
        return attemptIdx % 2 === 0 ? 'fr' : 'en';
      }
      return origin;
    };

    if (isDisney) {
      for (let i = 0; i < 8; i++) {
        const effQueryOrigin = chooseQueryOrigin(i);
        const pool = effQueryOrigin === 'fr'
          ? DISNEY_FR_QUERIES
          : effQueryOrigin === 'en'
            ? DISNEY_EN_QUERIES
            : [...DISNEY_FR_QUERIES, ...DISNEY_EN_QUERIES];
        const base = pickRandom(pool);
        const useYear = i < 4;
        const q = useYear ? `${base} year:${yearRange}` : base;
        if (onStatus) onStatus(`Recherche Disney${useYear ? ' (' + yearRange + ')' : ' (tous classiques)'}…`);
        const cand = await queryAndPick(q, mode, cap, excludeNoise, origin, true, playedIds, onStatus);
        if (cand) return { track: cand, widened: !useYear, label: `Disney${labelSuffix}${useYear ? '' : ' (hors plage)'}` };
      }
      return { track: null, widened: false, label: `Disney${labelSuffix}` };
    }

    const years = [];
    for (let y = startYear; y <= endYear; y++) years.push(y);
    const maxAttempts = origin === 'all' ? Math.min(6, Math.max(3, years.length)) : 10;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const queryOrigin = chooseQueryOrigin(attempt);
      const year = years.length
        ? (attempt < years.length ? years.splice(Math.floor(Math.random() * years.length), 1)[0] : (startYear + Math.floor(Math.random() * (endYear - startYear + 1))))
        : startYear;

      let gTag = genre;
      if (queryOrigin === 'fr') {
        gTag = pickRandom(FRENCH_GENRE_MAP[genre] || FRENCH_GENRE_MAP['']);
      } else if (queryOrigin === 'en' && (!genre || genre === 'french pop' || genre === 'chanson')) {
        gTag = pickRandom(ANGLO_DEFAULT_GENRES);
      }

      const genrePart = gTag ? (gTag.includes(' ') ? `genre:"${gTag}"` : `genre:${gTag}`) : '';

      if (strategy === 'wide') {
        const letter = CONST.ALPHABET[Math.floor(Math.random() * CONST.ALPHABET.length)];
        const wq = [`${letter}*`, genrePart, `year:${year}`].filter(Boolean).join(' ');
        if (onStatus) onStatus(`Recherche élargie (${year}${gTag ? ', ' + gTag : ''}, « ${letter}* »)…`);
        const wc = await queryAndPick(wq, mode, cap, excludeNoise, origin, false, playedIds, onStatus);
        if (wc) return { track: wc, widened: false, label: `${yearRange}${labelSuffix}` };
      }

      const bq = [genrePart, `year:${year}`].filter(Boolean).join(' ');
      if (onStatus) onStatus(`Recherche (${year}${gTag ? ', ' + gTag : ''})…`);
      let cand = await queryAndPick(bq, mode, cap, excludeNoise, origin, false, playedIds, onStatus);

      if (!cand && queryOrigin === 'fr' && gTag !== 'chanson') {
        cand = await queryAndPick(['genre:chanson', `year:${year}`].join(' '), mode, cap, excludeNoise, origin, false, playedIds, onStatus);
      }
      if (cand) return { track: cand, widened: false, label: `${yearRange}${labelSuffix}` };
    }

    return { track: null, widened: false, label: `${yearRange}${labelSuffix}` };
  };
})();
