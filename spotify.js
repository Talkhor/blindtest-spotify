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
    '"Le Roi Lion" bande originale', '"La Reine des Neiges" bande originale',
    '"Vaiana" bande originale', '"La Petite Sirène" bande originale',
    '"Aladdin" bande originale française', '"La Belle et la Bête" bande originale',
    '"Raiponce" bande originale', '"Mulan" bande originale française',
    '"Tarzan" bande originale française', '"Hercule" bande originale française',
    '"Les Aristochats" bande originale', '"Le Livre de la Jungle" bande originale',
    '"Encanto" bande originale française', '"Coco" bande originale française',
    '"Toy Story" bande originale française', '"Frère des Ours" bande originale',
    '"Pocahontas" bande originale française', '"Cendrillon" bande originale',
    '"Blanche-Neige" bande originale', '"Peter Pan" bande originale française',
    '"Lilo et Stitch" bande originale', '"Zootopie" bande originale',
    '"La Princesse et la Grenouille" bande originale', '"Le Bossu de Notre-Dame" bande originale',
    '"Robin des Bois" bande originale disney', '"Mary Poppins" bande originale française',
    '"Pinocchio" bande originale française', '"Kuzco" bande originale',
    '"Rebelle" bande originale disney', '"Wish" bande originale française'
  ];

  const DISNEY_EN_QUERIES = [
    '"The Lion King" soundtrack', '"Frozen" "Original Motion Picture Soundtrack"',
    '"Frozen II" soundtrack', '"Moana" "Original Motion Picture Soundtrack"',
    '"Tangled" soundtrack', '"Beauty and the Beast" soundtrack',
    '"The Little Mermaid" soundtrack', '"Aladdin" "Original Motion Picture Soundtrack"',
    '"Mulan" "Original Motion Picture Soundtrack"', '"Tarzan" "Original Motion Picture Soundtrack"',
    '"Hercules" "Original Motion Picture Soundtrack"', '"Encanto" soundtrack',
    '"Coco" "Original Motion Picture Soundtrack"', '"Toy Story" soundtrack',
    '"Zootopia" soundtrack', '"Pocahontas" soundtrack',
    '"Cinderella" "Walt Disney"', '"The Jungle Book" soundtrack',
    '"The Aristocats" soundtrack', '"The Princess and the Frog" soundtrack',
    '"The Hunchback of Notre Dame" soundtrack', '"Mary Poppins" soundtrack',
    '"Pinocchio" "Walt Disney"', '"Brave" "Original Motion Picture Soundtrack"',
    '"High School Musical" soundtrack', '"Hercules" "Walt Disney"'
  ];

  const FRENCH_GENRE_MAP = {
    '': ['chanson', 'french pop', 'french hip hop', 'variete francaise', 'french rock', 'french indie pop', 'french reggae'],
    pop: ['french pop', 'variete francaise'],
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

  const DISNEY_FR_MARKER_REGEX = /(vf|version fran[cç]aise|fran[cç]aise|bande originale|roi lion|reine des neiges|vaiana|petite sir[èe]ne|belle et la b[êe]te|belle au bois dormant|belle et le clochard|raiponce|aristochats|livre de la jungle|fr[èe]re des ours|cendrillon|blanche[- ]neige|zootopie|vice[- ]versa|princesse et la grenouille|bossu de notre[- ]dame|robin des bois|mary poppins|pinocchio|dumbo|bambi|alice au pays|plan[èe]te au tr[ée]sor|atlantide|kuzco|monstres|ratatouille|rebelle|101 dalmatiens|peter pan|lilo et stitch|aladdin|mulan|tarzan|hercule|pocahontas|encanto|coco|toy story|cars|indestructibles|nemo|dory|l[àa][- ]haut|wish|[ée]l[ée]mentaire|alerte rouge|merlin|rox et rouky|oliver et compagnie|bernard et bianca|raya|disney|pixar)/i;
  const DISNEY_EN_MARKER_REGEX = /(original motion picture soundtrack|walt disney|disney|pixar|lion king|frozen|moana|tangled|beauty and the beast|little mermaid|sleeping beauty|lady and the tramp|princess and the frog|aladdin|mulan|tarzan|hercules|encanto|coco|toy story|zootopia|pocahontas|cinderella|jungle book|aristocats|high school musical|hunchback of notre dame|robin hood|mary poppins|pinocchio|dumbo|bambi|alice in wonderland|treasure planet|atlantis|emperor'?s new groove|monsters|ratatouille|brave|101 dalmatians|peter pan|lilo|brother bear|finding nemo|finding dory|incredibles|wreck[- ]it ralph|big hero 6|turning red|elemental|raya|enchanted|nightmare before christmas)/i;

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
    const explicitFrDisney = isDisney && (/(version fran[cç]aise|\bvf\b|bande originale fran[cç]aise|bande originale du film)/i.test(fullText) || DISNEY_FR_MARKER_REGEX.test(fullText) && !/original motion picture soundtrack/i.test(fullText));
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
    },

    async listUserPlaylists(maxPages = 4) {
      const all = [];
      let nextUrl = 'https://api.spotify.com/v1/me/playlists?limit=50';
      let pages = 0;
      while (nextUrl && pages < maxPages) {
        const res = await this.apiFetch(nextUrl);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(`Impossible de charger tes playlists : ${data?.error?.message || 'HTTP ' + res.status}`);
        }
        const items = Array.isArray(data.items) ? data.items : [];
        items.forEach(pl => {
          if (pl && pl.id) {
            all.push({
              id: pl.id,
              name: pl.name || 'Playlist sans nom',
              total: Number(pl.tracks?.total ?? pl.items?.total ?? 0),
              owner: pl.owner?.display_name || ''
            });
          }
        });
        nextUrl = data.next || null;
        pages += 1;
      }
      return all;
    },


    async addTrackToPlaylist(playlistId, trackUri) {
      const cleanId = String(playlistId || '').trim();
      const uri = String(trackUri || '').trim();
      if (!cleanId) throw new Error('Choisis d’abord une playlist de sauvegarde.');
      if (!uri) throw new Error('Aucun morceau à ajouter.');
      const res = await this.apiFetch(
        `https://api.spotify.com/v1/playlists/${encodeURIComponent(cleanId)}/tracks`,
        {
          method: 'POST',
          body: JSON.stringify({ uris: [uri] })
        }
      );
      if (res.status === 403) {
        throw new Error('Droits insuffisants (playlist-modify-private / public). Déconnecte-toi puis reconnecte-toi à Spotify.');
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(`Ajout impossible : ${data?.error?.message || 'HTTP ' + res.status}`);
      }
      return data;
    },

    async fetchPlaylistCandidates(playlistId, { mode, excludeNoise, startYear, isDisney, playedIds, blockedArtists, onStatus }) {
      const cleanId = String(playlistId || '').trim();
      if (!cleanId) throw new Error('Playlist invalide.');
      const blocked = blockedArtists || new Set();
      const minDur = mode === 'full' ? 10000 : 31000;

      let res = await this.apiFetch(`https://api.spotify.com/v1/playlists/${encodeURIComponent(cleanId)}/items?limit=100`);
      if (res.status === 404 || res.status === 400) {
        res = await this.apiFetch(`https://api.spotify.com/v1/playlists/${encodeURIComponent(cleanId)}/tracks?limit=100`);
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(`Lecture de la playlist impossible : ${data?.error?.message || 'HTTP ' + res.status}`);
      }

      const rawItems = Array.isArray(data.items) ? data.items : [];
      const tracks = [];
      for (const entry of rawItems) {
        const t = entry?.track || entry?.item || entry;
        if (!t || !t.uri || !t.id || t.is_playable === false) continue;
        if (t.duration_ms && t.duration_ms < minDur) continue;
        const artists = Array.isArray(t.artists) ? t.artists : [];
        if (artists.some(a => blocked.has(String(a?.name || '').trim().toLowerCase()))) continue;
        if (excludeNoise) {
          if (NOISE_REGEX.test(t.name || '') || NOISE_REGEX.test(t.album?.name || '')) continue;
          if (!isDisney && albumMentionsOldEra(t.album?.name || '', startYear)) continue;
        }
        tracks.push(t);
      }
      if (!tracks.length) return null;

      const fresh = tracks.filter(t => !playedIds.has(t.id));
      const pool = fresh.length ? fresh : tracks;
      if (onStatus) onStatus(`Tirage dans la playlist (${pool.length} morceau(x) éligible(s))…`);
      return pool[Math.floor(Math.random() * pool.length)];
    }
  };


  // ============================================================
  // Dictionnaire FR/EN des films Disney / Pixar + chansons cultes
  // Les suites numérotées sont placées AVANT le titre de base.
  // `shortAmb: true` = mot court/ambigu à ne PAS matcher seul dans le titre
  //   d'une chanson (ex: "When You Wish Upon a Star" = Pinocchio, pas Wish).
  // ============================================================
  const DISNEY_FILMS = [
    { fr: 'La Reine des Neiges 2', en: 'Frozen II', re: /\b(reine des neiges\s*(?:2|ii)|frozen\s*(?:2|ii))\b/i, aliases: ['La Reine des Neiges 2', 'La Reine des Neiges II', 'La Reine des Neiges', 'Reine des Neiges', 'Frozen 2', 'Frozen II', 'Frozen'] },
    { fr: 'La Reine des Neiges', en: 'Frozen', re: /\b(reine des neiges|frozen)\b/i, aliases: ['La Reine des Neiges', 'Reine des Neiges', 'Frozen'] },
    { fr: 'Le Roi Lion 2', en: "The Lion King II: Simba's Pride", re: /\b(roi lion\s*(?:2|ii)|lion king\s*(?:2|ii)|simba'?s pride|l'?honneur de la tribu)\b/i, aliases: ['Le Roi Lion 2', 'Le Roi Lion', 'Roi Lion', 'The Lion King 2', 'The Lion King II', 'The Lion King', 'Lion King'] },
    { fr: 'Le Roi Lion', en: 'The Lion King', re: /\b(roi lion|lion king)\b/i, aliases: ['Le Roi Lion', 'Roi Lion', 'The Lion King', 'Lion King'] },
    { fr: 'Vaiana 2', en: 'Moana 2', re: /\b(vaiana\s*(?:2|ii)|moana\s*(?:2|ii))\b/i, aliases: ['Vaiana 2', 'Vaiana', 'Moana 2', 'Moana'] },
    { fr: 'Vaiana', en: 'Moana', re: /\b(vaiana|moana)\b/i, aliases: ['Vaiana', 'Vaiana la légende du bout du monde', 'Moana'] },
    { fr: 'Toy Story 4', en: 'Toy Story 4', re: /\btoy story\s*(?:4|iv)\b/i, aliases: ['Toy Story 4', 'Toy Story'] },
    { fr: 'Toy Story 3', en: 'Toy Story 3', re: /\btoy story\s*(?:3|iii)\b/i, aliases: ['Toy Story 3', 'Toy Story'] },
    { fr: 'Toy Story 2', en: 'Toy Story 2', re: /\btoy story\s*(?:2|ii)\b/i, aliases: ['Toy Story 2', 'Toy Story'] },
    { fr: 'Toy Story', en: 'Toy Story', re: /\btoy story\b/i, aliases: ['Toy Story'] },
    { fr: 'Vice-Versa 2', en: 'Inside Out 2', re: /\b(vice[- ]versa\s*(?:2|ii)|inside out\s*(?:2|ii))\b/i, aliases: ['Vice-Versa 2', 'Vice-Versa', 'Vice Versa', 'Inside Out 2', 'Inside Out'] },
    { fr: 'Vice-Versa', en: 'Inside Out', re: /\b(vice[- ]versa|inside out)\b/i, aliases: ['Vice-Versa', 'Vice Versa', 'Inside Out'] },
    { fr: 'Les Indestructibles 2', en: 'Incredibles 2', re: /\b(indestructibles\s*(?:2|ii)|incredibles\s*(?:2|ii))\b/i, aliases: ['Les Indestructibles 2', 'Les Indestructibles', 'Indestructibles', 'Incredibles 2', 'The Incredibles', 'Incredibles'] },
    { fr: 'Les Indestructibles', en: 'The Incredibles', re: /\b(indestructibles|incredibles)\b/i, aliases: ['Les Indestructibles', 'Indestructibles', 'The Incredibles', 'Incredibles'] },
    { fr: 'Cars 3', en: 'Cars 3', re: /\bcars\s*(?:3|iii)\b/i, aliases: ['Cars 3', 'Cars'] },
    { fr: 'Cars 2', en: 'Cars 2', re: /\bcars\s*(?:2|ii)\b/i, aliases: ['Cars 2', 'Cars'] },
    { fr: 'Cars', en: 'Cars', shortAmb: true, re: /\bcars\b/i, aliases: ['Cars', 'Cars Quatre Roues'] },
    { fr: 'High School Musical 3', en: 'High School Musical 3', re: /\bhigh school musical\s*3\b/i, aliases: ['High School Musical 3', 'High School Musical'] },
    { fr: 'High School Musical 2', en: 'High School Musical 2', re: /\bhigh school musical\s*2\b/i, aliases: ['High School Musical 2', 'High School Musical'] },
    { fr: 'High School Musical', en: 'High School Musical', re: /\bhigh school musical\b/i, aliases: ['High School Musical'] },
    { fr: 'La Petite Sirène', en: 'The Little Mermaid', re: /\b(petite sir[èe]ne|little mermaid)\b/i, aliases: ['La Petite Sirène', 'Petite Sirène', 'The Little Mermaid', 'Little Mermaid'] },
    { fr: 'La Belle et la Bête', en: 'Beauty and the Beast', re: /\b(belle et la b[êe]te|beauty and the beast)\b/i, aliases: ['La Belle et la Bête', 'Belle et la Bête', 'Beauty and the Beast'] },
    { fr: 'La Belle au bois dormant', en: 'Sleeping Beauty', re: /\b(belle au bois dormant|sleeping beauty)\b/i, aliases: ['La Belle au bois dormant', 'Sleeping Beauty'] },
    { fr: 'La Belle et le Clochard', en: 'Lady and the Tramp', re: /\b(belle et le clochard|lady and the tramp)\b/i, aliases: ['La Belle et le Clochard', 'Lady and the Tramp'] },
    { fr: 'La Princesse et la Grenouille', en: 'The Princess and the Frog', re: /\b(princesse et la grenouille|princess and the frog)\b/i, aliases: ['La Princesse et la Grenouille', 'Princesse et la Grenouille', 'The Princess and the Frog'] },
    { fr: 'Aladdin', en: 'Aladdin', re: /\baladd?in\b/i, aliases: ['Aladdin', 'Aladin'] },
    { fr: 'Raiponce', en: 'Tangled', re: /\b(raiponce|tangled)\b/i, aliases: ['Raiponce', 'Tangled'] },
    { fr: 'Mulan', en: 'Mulan', re: /\bmulan\b/i, aliases: ['Mulan'] },
    { fr: 'Tarzan', en: 'Tarzan', re: /\btarzan\b/i, aliases: ['Tarzan'] },
    { fr: 'Hercule', en: 'Hercules', re: /\b(hercule|hercules)\b/i, aliases: ['Hercule', 'Hercules'] },
    { fr: 'Les Aristochats', en: 'The Aristocats', re: /\b(aristochats|aristocats)\b/i, aliases: ['Les Aristochats', 'Aristochats', 'The Aristocats', 'Aristocats'] },
    { fr: 'Le Livre de la Jungle', en: 'The Jungle Book', re: /\b(livre de la jungle|jungle book)\b/i, aliases: ['Le Livre de la Jungle', 'Livre de la Jungle', 'The Jungle Book', 'Jungle Book'] },
    { fr: 'Encanto', en: 'Encanto', re: /\bencanto\b/i, aliases: ['Encanto', 'Encanto la fantastique famille Madrigal'] },
    { fr: 'Coco', en: 'Coco', shortAmb: true, re: /\bcoco\b/i, aliases: ['Coco'] },
    { fr: 'Frère des Ours', en: 'Brother Bear', re: /\b(fr[èe]re des ours|brother bear)\b/i, aliases: ['Frère des Ours', 'Brother Bear'] },
    { fr: 'Pocahontas', en: 'Pocahontas', re: /\bpocahontas\b/i, aliases: ['Pocahontas', 'Pocahontas une légende indienne'] },
    { fr: 'Cendrillon', en: 'Cinderella', re: /\b(cendrillon|cinderella)\b/i, aliases: ['Cendrillon', 'Cinderella'] },
    { fr: 'Blanche-Neige', en: 'Snow White', re: /\b(blanche[- ]neige|snow white)\b/i, aliases: ['Blanche-Neige', 'Blanche Neige', 'Blanche-Neige et les Sept Nains', 'Snow White', 'Snow White and the Seven Dwarfs'] },
    { fr: 'Peter Pan', en: 'Peter Pan', re: /\bpeter pan\b/i, aliases: ['Peter Pan'] },
    { fr: 'Lilo et Stitch', en: 'Lilo & Stitch', re: /\blilo\s*(?:et|&|and)\s*stitch\b/i, aliases: ['Lilo et Stitch', 'Lilo & Stitch', 'Lilo and Stitch'] },
    { fr: 'Zootopie', en: 'Zootopia', re: /\b(zootopie|zootopia|zootropolis)\b/i, aliases: ['Zootopie', 'Zootopia', 'Zootropolis'] },
    { fr: 'Le Bossu de Notre-Dame', en: 'The Hunchback of Notre Dame', re: /\b(bossu de notre[- ]dame|hunchback of notre[- ]dame)\b/i, aliases: ['Le Bossu de Notre-Dame', 'Bossu de Notre-Dame', 'The Hunchback of Notre Dame', 'Notre-Dame', 'Notre Dame'] },
    { fr: 'Rebelle', en: 'Brave', shortAmb: true, re: /\b(rebelle|brave)\b/i, aliases: ['Rebelle', 'Brave'] },
    { fr: 'Les 101 Dalmatiens', en: '101 Dalmatians', re: /\b(101 dalmatiens|101 dalmatians|one hundred and one dalmatians)\b/i, aliases: ['Les 101 Dalmatiens', '101 Dalmatiens', '101 Dalmatians', 'One Hundred and One Dalmatians'] },
    { fr: 'Robin des Bois', en: 'Robin Hood', re: /\b(robin des bois|robin hood)\b/i, aliases: ['Robin des Bois', 'Robin Hood'] },
    { fr: 'Mary Poppins', en: 'Mary Poppins', re: /\bmary poppins\b/i, aliases: ['Mary Poppins'] },
    { fr: 'Pinocchio', en: 'Pinocchio', re: /\bpinocchio\b/i, aliases: ['Pinocchio'] },
    { fr: 'Dumbo', en: 'Dumbo', re: /\bdumbo\b/i, aliases: ['Dumbo'] },
    { fr: 'Bambi', en: 'Bambi', re: /\bbambi\b/i, aliases: ['Bambi'] },
    { fr: 'Alice au pays des merveilles', en: 'Alice in Wonderland', re: /\b(alice au pays des merveilles|alice in wonderland)\b/i, aliases: ['Alice au pays des merveilles', 'Alice in Wonderland'] },
    { fr: 'La Planète au Trésor', en: 'Treasure Planet', re: /\b(plan[èe]te au tr[ée]sor|treasure planet)\b/i, aliases: ['La Planète au Trésor', 'Planète au Trésor', 'Treasure Planet'] },
    { fr: "Atlantide, l'empire perdu", en: 'Atlantis: The Lost Empire', re: /\b(atlantide|atlantis)\b/i, aliases: ["Atlantide, l'empire perdu", 'Atlantide', 'Atlantis', 'Atlantis The Lost Empire'] },
    { fr: "Kuzco, l'empereur mégalo", en: "The Emperor's New Groove", re: /\b(kuzco|emperor'?s new groove)\b/i, aliases: ['Kuzco', "Kuzco, l'empereur mégalo", "The Emperor's New Groove"] },
    { fr: 'Monstres et Cie', en: 'Monsters, Inc.', re: /\b(monstres\s*(?:et|&)\s*cie|monsters,?\s*inc\.?)\b/i, aliases: ['Monstres et Cie', 'Monstres & Cie', 'Monstres et Compagnie', 'Monsters Inc', 'Monsters, Inc.'] },
    { fr: 'Ratatouille', en: 'Ratatouille', re: /\bratatouille\b/i, aliases: ['Ratatouille'] },
    { fr: 'Soul', en: 'Soul', shortAmb: true, re: /\bsoul\b/i, aliases: ['Soul'] },
    { fr: 'Luca', en: 'Luca', shortAmb: true, re: /\bluca\b/i, aliases: ['Luca'] },
    { fr: 'Alerte Rouge', en: 'Turning Red', re: /\b(alerte rouge|turning red)\b/i, aliases: ['Alerte Rouge', 'Turning Red'] },
    { fr: 'Wish', en: 'Wish', shortAmb: true, re: /\b(wish|asha et la bonne [ée]toile)\b/i, aliases: ['Wish', 'Wish Asha et la bonne étoile', 'Asha et la bonne étoile'] },
    { fr: 'Élémentaire', en: 'Elemental', shortAmb: true, re: /\b([ée]l[ée]mentaire|elemental)\b/i, aliases: ['Élémentaire', 'Elementaire', 'Elemental'] },
    { fr: 'Là-Haut', en: 'Up', shortAmb: true, re: /\b(l[àa][- ]haut|^up$|up\s*\(original|disney.*\bup\b|\bup\b.*soundtrack)\b/i, aliases: ['Là-Haut', 'La Haut', 'Up'] },
    { fr: 'Les Mondes de Ralph', en: 'Wreck-It Ralph', re: /\b(mondes de ralph|wreck[- ]it ralph|ralph 2\.0)\b/i, aliases: ['Les Mondes de Ralph', 'Wreck-It Ralph', 'Ralph'] },
    { fr: 'Les Nouveaux Héros', en: 'Big Hero 6', re: /\b(nouveaux h[ée]ros|big hero 6)\b/i, aliases: ['Les Nouveaux Héros', 'Big Hero 6'] },
    { fr: 'Le Monde de Nemo', en: 'Finding Nemo', re: /\b(monde de nemo|finding nemo)\b/i, aliases: ['Le Monde de Nemo', 'Monde de Nemo', 'Finding Nemo', 'Nemo'] },
    { fr: 'Le Monde de Dory', en: 'Finding Dory', re: /\b(monde de dory|finding dory)\b/i, aliases: ['Le Monde de Dory', 'Monde de Dory', 'Finding Dory', 'Dory'] },
    { fr: 'Rox et Rouky', en: 'The Fox and the Hound', re: /\b(rox et rouky|fox and the hound)\b/i, aliases: ['Rox et Rouky', 'The Fox and the Hound'] },
    { fr: 'Oliver et Compagnie', en: 'Oliver & Company', re: /\b(oliver et compagnie|oliver\s*(?:&|and)\s*company)\b/i, aliases: ['Oliver et Compagnie', 'Oliver & Company'] },
    { fr: 'Bernard et Bianca', en: 'The Rescuers', re: /\b(bernard et bianca|the rescuers)\b/i, aliases: ['Bernard et Bianca', 'The Rescuers'] },
    { fr: "Merlin l'Enchanteur", en: 'The Sword in the Stone', re: /\b(merlin l'?enchanteur|sword in the stone)\b/i, aliases: ["Merlin l'Enchanteur", 'Merlin', 'The Sword in the Stone'] },
    { fr: 'Raya et le Dernier Dragon', en: 'Raya and the Last Dragon', re: /\b(raya et le dernier dragon|raya and the last dragon)\b/i, aliases: ['Raya et le Dernier Dragon', 'Raya'] },
    { fr: 'Il était une fois', en: 'Enchanted', re: /\b(il [ée]tait une fois|enchanted)\b/i, aliases: ['Il était une fois', 'Enchanted'] },
    { fr: "L'Étrange Noël de Monsieur Jack", en: 'The Nightmare Before Christmas', re: /\b([ée]trange no[ëe]l de monsieur jack|nightmare before christmas)\b/i, aliases: ["L'Étrange Noël de Monsieur Jack", 'Monsieur Jack', 'Mr Jack', 'Nightmare Before Christmas', 'The Nightmare Before Christmas'] },
    { fr: 'Pirates des Caraïbes', en: 'Pirates of the Caribbean', re: /\b(pirates des cara[ïi]bes|pirates of the caribbean)\b/i, aliases: ['Pirates des Caraïbes', 'Pirates of the Caribbean'] },
    { fr: 'Volt', en: 'Bolt', shortAmb: true, re: /\b(volt|bolt)\b/i, aliases: ['Volt', 'Bolt'] },
    { fr: 'Camp Rock', en: 'Camp Rock', re: /\bcamp rock\b/i, aliases: ['Camp Rock'] },
    { fr: 'WALL-E', en: 'WALL-E', re: /\bwall[-·• ]?e\b/i, aliases: ['WALL-E', 'Wall E'] },
    { fr: 'Anastasia', en: 'Anastasia', re: /\banastasia\b/i, aliases: ['Anastasia'] }
  ];

  // Index rapide de chansons Disney cultes (filet de sécurité sur compilations / singles)
  const DISNEY_SONGS = [
    // La Reine des Neiges / Frozen
    { film: 'La Reine des Neiges', re: /(lib[ée]r[ée]e.*d[ée]livr[ée]e|let it go|je voudrais un bonhomme de neige|do you want to build a snowman|le renouveau|for the first time in forever|l'?amour est un cadeau|love is an open door|en [ée]t[ée]|in summer)/i },
    { film: 'La Reine des Neiges 2', re: /(dans un autre monde|into the unknown|je te cherche|show yourself|tout r[ée]parer|lost in the woods|berceuse d'?ahtohallan|all is found)/i },
    // Le Roi Lion / The Lion King
    { film: 'Le Roi Lion', re: /(histoire de la vie|circle of life|hakuna matata|je voudrais d[ée]j[àa] [êe]tre roi|just can'?t wait to be king|l'?amour brille sous les [ée]toiles|can you feel the love tonight|soyez pr[êe]tes|be prepared)/i },
    // Vaiana / Moana
    { film: 'Vaiana', re: /(le bleu lumi[èe]re|how far i'?ll go|pour les hommes|you'?re welcome|bient[ôo]t shiny|shiny\b|notre terre|we know the way)/i },
    // Aladdin
    { film: 'Aladdin', re: /(ce r[êe]ve bleu|a whole new world|prince ali|un ami comme moi|friend like me|nuits d'?arabie|arabian nights|je vole|one jump ahead|parler|speechless)/i },
    // La Petite Sirène
    { film: 'La Petite Sirène', re: /(sous l'?oc[ée]an|under the sea|partir l[àa][- ]bas|part of your world|embrasse[- ]la|kiss the girl|pauvres [âa]mes en perdition|poor unfortunate souls)/i },
    // La Belle et la Bête
    { film: 'La Belle et la Bête', re: /(histoire [ée]ternelle|tale as old as time|c'?est la f[êe]te|be our guest|gaston\b|bonjour.*belle|humain [àa] nouveau)/i },
    // Raiponce / Tangled
    { film: 'Raiponce', re: /(je veux y croire|i see the light|o[ùu] est la vraie vie|when will my life begin|n'?[ée]coute que moi|mother knows best|j'?ai un r[êe]ve|i'?ve got a dream)/i },
    // Mulan
    { film: 'Mulan', re: /(comme un homme|make a man out of you|r[ée]flexion|reflection\b|une belle fille [àa] aimer|honorablement)/i },
    // Tarzan
    { film: 'Tarzan', re: /(en enfant de l'?homme|son of man|toujours dans mon c(?:œ|oe)ur|you'?ll be in my heart|je veux savoir|strangers like me|deux mondes|two worlds)/i },
    // Hercule / Hercules
    { film: 'Hercule', re: /(le monde qui est le mien|go the distance|z[ée]ro en h[ée]ros|zero to hero|jamais je n'?avouerai|i won'?t say i'?m in love)/i },
    // Le Livre de la Jungle
    { film: 'Le Livre de la Jungle', re: /(il en faut peu pour [êe]tre heureux|bare necessities|[êe]tre un homme comme vous|i wanna be like you|aie confiance|trust in me)/i },
    // Les Aristochats
    { film: 'Les Aristochats', re: /(tout le monde veut devenir un cat|ev'?rybody wants to be a cat|gammes et arp[èe]ges|thomas o'?malley)/i },
    // Encanto
    { film: 'Encanto', re: /(ne parlons pas de bruno|we don'?t talk about bruno|sous le sable|surface pressure|la famille madrigal|the family madrigal|dos oruguitas|what else can i do)/i },
    // Coco
    { film: 'Coco', re: /(ne m'?oublie pas|remember me|un poco loco|la llorona|proud corazon)/i },
    // Toy Story
    { film: 'Toy Story', re: /(je suis ton ami|you'?ve got a friend in me|etrange|strange things)/i },
    // Pocahontas
    { film: 'Pocahontas', re: /(l'?air du vent|colors of the wind|au d[ée]tour de la rivi[èe]re|just around the riverbend|sauvages|savages)/i },
    // Cendrillon
    { film: 'Cendrillon', re: /(bibbidi[- ]bobbidi[- ]boo|tendre r[êe]ve|a dream is a wish your heart makes)/i },
    // Blanche-Neige
    { film: 'Blanche-Neige', re: /(un jour mon prince viendra|someday my prince will come|heigh[- ]ho|je souhaite|siffler en travaillant|whistle while you work)/i },
    // Pinocchio
    { film: 'Pinocchio', re: /(when you wish upon a star|quand on prie la bonne [ée]toile|sans aucun lien|i'?ve got no strings|give a little whistle)/i },
    // Peter Pan
    { film: 'Peter Pan', re: /(tu t'?envoles|you can fly|la deuxi[èe]me [ée]toile|second star to the right)/i },
    // Mary Poppins
    { film: 'Mary Poppins', re: /(supercalifragilistic|chemin[ée]e|chim chim cher[- ]ee|un morceau de sucre|spoonful of sugar|nourrir les p'?tits oiseaux|feed the birds)/i },
    // La Princesse et la Grenouille
    { film: 'La Princesse et la Grenouille', re: /(au bout du r[êe]ve|almost there|mes amis de l'?au[- ]del[àa]|friends on the other side|la nouvelle[- ]orl[ée]ans)/i },
    // Frère des Ours
    { film: 'Frère des Ours', re: /(je m'?en vais|on my way|bienvenue.*fr[èe]re|grands esprits|great spirits|regarde dans mes yeux)/i },
    // Zootopie
    { film: 'Zootopie', re: /(try everything)/i },
    // Le Bossu de Notre-Dame
    { film: 'Le Bossu de Notre-Dame', re: /(rien qu'?un jour|out there|infernale|hellfire|les cloches de notre[- ]dame|bells of notre dame)/i },
    // Robin des Bois
    { film: 'Robin des Bois', re: /(oo[- ]de[- ]lally|quel beau jour vraiment|whistle stop)/i },
    // Rebelle
    { film: 'Rebelle', re: /(vers le ciel|touch the sky)/i },
    // Les 101 Dalmatiens
    { film: 'Les 101 Dalmatiens', re: /(cruella de vil|cruella d'?enfer)/i },
    // Lilo et Stitch
    { film: 'Lilo et Stitch', re: /(he mele no lilo|hawaiian roller coaster ride)/i },
    // Wish
    { film: 'Wish', re: /(this wish|je fais ce v(?:œ|oe)u)/i },
    // High School Musical
    { film: 'High School Musical', re: /(breaking free|we'?re all in this together|start of something new|bet on it)/i },
    // Là-Haut / Up
    { film: 'Là-Haut', re: /(married life)/i },
    // L'Étrange Noël de Monsieur Jack
    { film: "L'Étrange Noël de Monsieur Jack", re: /(bienvenue [àa] halloween|this is halloween|que vois[- ]je|what'?s this)/i },
    // Anastasia
    { film: 'Anastasia', re: /(loin du froid de d[ée]cembre|once upon a december|voyage to the past|au tout d[ée]but)/i },
    // Ratatouille
    { film: 'Ratatouille', re: /(le festin)/i },
    // Le Monde de Nemo
    { film: 'Le Monde de Nemo', re: /(beyond the sea|la mer.*nemo)/i },
    // La Belle au bois dormant
    { film: 'La Belle au bois dormant', re: /(j'?en ai r[êe]v[ée]|once upon a dream)/i },
    // La Belle et le Clochard
    { film: 'La Belle et le Clochard', re: /(bella notte|la chanson des siamois|siamese cat song)/i }
  ];

  // Rejette toutes les compilations / albums génériques pour ne jamais confondre un album avec le film
  const DISNEY_COMPILATION_REGEX = /(plus belles? chansons?|plus grands?|greatest hits|greatest|best of|compilation|antholog|essentials?|classics?|classiques?|collection|volume|vol\.?\s*\d|disney hits|disney channel|magic of disney|magie (?:de )?disney|l'?[ée]cole des|pour enfants|chansons? (?:cultes?|disney|de films?)|karaok[eé]|sing[- ]along|superhits?|mega hits?|playlist|we love disney|g[ée]n[ée]ration disney|disney\s*100|100\s*ans|now that'?s what i call|disney princess|princesses? disney|ultimate|tribute|fever|kids|b[ée]b[ée]|berceuse|lullaby|party|dance|hits?\b|tubes?\b|soundtracks?\b|bandes? originales?)/i;

  function findFilmEntryByFr(frName) {
    return DISNEY_FILMS.find(f => f.fr === frName) || null;
  }

  function makeFilmResult(f) {
    const display = f.fr.toLowerCase() === f.en.toLowerCase() ? f.fr : `${f.fr} / ${f.en}`;
    return { display, primaryFr: f.fr, primaryEn: f.en, aliases: f.aliases.slice(), matched: true };
  }

  function cleanDisneyAlbumToFilm(albumName) {
    let s = String(albumName || '');
    s = s.replace(/\s*[\(\[]([^\)\]]*)[\)\]]/g, '');
    s = s.replace(/\s*[-–—]\s*(bande originale|b\.?o\.?|original (motion picture )?soundtrack|original (cast|film) recording|ost|vf|version fran[cç]aise|edition|deluxe|special|remaster(ed)?|legacy collection|disney).*$/i, '');
    s = s.replace(/\b(walt disney records|disney'?s|walt disney'?s|bande originale fran[cç]aise du film|bande originale du film|original motion picture soundtrack|original soundtrack)\b/gi, '');
    s = s.replace(/[:\-–—\s]+$/g, '').replace(/^[:\-–—\s]+/g, '').replace(/\s+/g, ' ').trim();
    return s;
  }

  function extractQuotedFilmFromTrack(trackName) {
    const t = String(trackName || '');
    const m = t.match(/\b(?:de|from)\s+["«“]([^"»”]{2,60})["»”]/i)
      || t.match(/[\(\[]\s*(?:de|from)\s+([^)\]]{2,50}?)(?:\s*\/\s*(?:soundtrack|version fran[cç]aise|vf|bande originale).*)?[\)\]]/i)
      || t.match(/\s+[-–—]\s+(?:de|from)\s+([^(\[]+)$/i);
    if (!m) return '';
    return cleanDisneyAlbumToFilm(m[1]);
  }

  function isGenericNonFilmAlbum(cleanedAlbum, trackName) {
    if (!cleanedAlbum || cleanedAlbum.length < 2 || cleanedAlbum.length > 55) return true;
    if (/^disney$/i.test(cleanedAlbum)) return true;
    if (DISNEY_COMPILATION_REGEX.test(cleanedAlbum)) return true;
    // Écarte les singles (quand le nom de l'album = le titre de la chanson)
    const na = BT.normalizeText(cleanedAlbum);
    const nt = BT.normalizeText(BT.stripTrackDecorations(trackName));
    if (na && nt && (na === nt || (na.length >= 4 && (nt.includes(na) || na.includes(nt))))) return true;
    return false;
  }

  BT.Spotify.extractDisneyFilmInfo = track => {
    const tName = String(track?.name || '');
    const aName = String(track?.album?.name || '');

    // 1. Mention explicite "De \"...\"" / "From \"...\"" dans le titre (prioritaire même sur compilation)
    const quoted = extractQuotedFilmFromTrack(tName);
    if (quoted && quoted.length >= 2 && !DISNEY_COMPILATION_REGEX.test(quoted)) {
      for (const f of DISNEY_FILMS) {
        if (f.re.test(quoted)) return makeFilmResult(f);
      }
      return { display: quoted, primaryFr: quoted, primaryEn: quoted, aliases: [quoted], matched: true };
    }

    // 2. Titre de film connu dans le nom de l'album (hors compilation)
    if (!DISNEY_COMPILATION_REGEX.test(aName)) {
      for (const f of DISNEY_FILMS) {
        if (f.re.test(aName)) return makeFilmResult(f);
      }
    }

    // 3. Index de chansons Disney cultes (fiable même sur "We Love Disney", "Disney 100" ou un single)
    const tBase = BT.stripTrackDecorations(tName);
    for (const s of DISNEY_SONGS) {
      if (s.re.test(tName) || s.re.test(tBase)) {
        const f = findFilmEntryByFr(s.film);
        if (f) return makeFilmResult(f);
      }
    }

    // 4. Titre de film NON ambigu présent dans le nom de la piste (ignore les mots courts comme "Wish", "Soul", "Up", "Cars", "Brave")
    for (const f of DISNEY_FILMS) {
      if (!f.shortAmb && f.re.test(tName)) return makeFilmResult(f);
    }

    // 5. Repli strict sur le nom d'album nettoyé uniquement s'il ne ressemble ni à une compilation ni à un single
    const cleaned = cleanDisneyAlbumToFilm(aName);
    if (!DISNEY_COMPILATION_REGEX.test(aName) && !isGenericNonFilmAlbum(cleaned, tName)) {
      return { display: cleaned, primaryFr: cleaned, primaryEn: cleaned, aliases: [cleaned], matched: true };
    }

    return { display: 'Film Disney (à valider par l’hôte)', primaryFr: '', primaryEn: '', aliases: [], matched: false };
  };

  function cleanDisneyGuess(raw) {
    let s = String(raw || '').trim();
    // Nettoie les tournures orales courantes ("c'est Le Roi Lion", "le film Aladdin", "Disney Frozen")
    s = s.replace(/^(?:c['’]est\s+|je pense [àa]\s+|la chanson (?:est )?(?:de|du|dans)\s+|(?:du|le) film\s+|film\s+|walt disney\s+|disney\s+|de\s+|du\s+)/i, '');
    s = s.replace(/^(?:c['’]est\s+|(?:du|le) film\s+|film\s+)/i, '');
    s = s.replace(/[\.\!\?]+$/g, '').trim();
    return s || String(raw || '').trim();
  }

  BT.Spotify.evaluateDisneyFilm = (guessRaw, alts, filmInfo) => {
    const aliases = filmInfo?.aliases || [];
    const mainClean = cleanDisneyGuess(guessRaw);
    const allAlts = Array.isArray(alts) ? alts.map(cleanDisneyGuess).filter(Boolean) : [];
    if (!mainClean && !allAlts.length) return 'skip';
    if (!aliases.length) return 'miss';

    return BT.evalBest(mainClean, allAlts, c => {
      const nc = BT.normalizeText(c);
      if (!nc) return 'skip';
      let best = 'miss';
      for (const alias of aliases) {
        const st = BT.evaluateSingle(c, alias, false);
        if (st === 'exact') return 'exact';
        if (st === 'close') best = 'close';
        // Tolère un léger écart type "Frozen 1" vs "Frozen"
        const na = BT.normalizeText(alias);
        if (na && nc.replace(/\s+1$/, '') === na) return 'exact';
      }
      return best;
    });
  };


  const TV_SHOWS = [
    // Dessins animés & anime
    { name: 'Pokémon', re: /\bpok[ée]mon\b/i, aliases: ['Pokémon', 'Pokemon', 'Pokémons'] },
    { name: 'Dragon Ball', re: /\bdragon\s*ball(?:\s*(?:z|gt|super|daima))?\b/i, aliases: ['Dragon Ball', 'Dragon Ball Z', 'Dragon Ball GT', 'Dragon Ball Super', 'DBZ'] },
    { name: 'One Piece', re: /\bone\s*piece\b/i, aliases: ['One Piece'] },
    { name: 'Naruto', re: /\bnaruto(?:\s*shippuden)?\b/i, aliases: ['Naruto', 'Naruto Shippuden'] },
    { name: 'Totally Spies!', re: /\btotally\s*spies\b/i, aliases: ['Totally Spies', 'Totally Spies!'] },
    { name: 'Bob l’Éponge', re: /\b(bob\s*l['’]?[ée]ponge|spongebob)\b/i, aliases: ["Bob l'Éponge", 'Bob Leponge', 'SpongeBob', 'Bob'] },
    { name: 'Les Mystérieuses Cités d’Or', re: /\bcit[ée]s?\s*d['’]?or\b/i, aliases: ["Les Mystérieuses Cités d'Or", 'Cités d’Or', 'Cites d or'] },
    { name: 'Inspecteur Gadget', re: /\binspecteur\s*gadget\b/i, aliases: ['Inspecteur Gadget', 'Gadget'] },
    { name: 'Ulysse 31', re: /\bulysse\s*31\b/i, aliases: ['Ulysse 31'] },
    { name: 'Capitaine Flam', re: /\bcapitaine\s*flam\b/i, aliases: ['Capitaine Flam'] },
    { name: 'Goldorak', re: /\bgoldorak\b/i, aliases: ['Goldorak', 'Grendizer', 'UFO Robot Grendizer'] },
    { name: 'Albator', re: /\balbator\b/i, aliases: ['Albator', 'Captain Harlock'] },
    { name: 'Les Simpson', re: /\b(simpsons?|simpson)\b/i, aliases: ['Les Simpson', 'The Simpsons', 'Simpson'] },
    { name: 'Paw Patrol', re: /\b(paw\s*patrol|pat['’]?patrouille)\b/i, aliases: ['Paw Patrol', 'La Pat Patrouille', 'Pat Patrouille'] },
    { name: 'Miraculous', re: /\bmiraculous\b/i, aliases: ['Miraculous', 'Ladybug'] },
    { name: 'Titeuf', re: /\btiteuf\b/i, aliases: ['Titeuf'] },
    { name: 'Oggy et les Cafards', re: /\boggy\b/i, aliases: ['Oggy et les Cafards', 'Oggy'] },
    { name: 'Scooby-Doo', re: /\bscooby[- ]?doo\b/i, aliases: ['Scooby-Doo', 'Scooby Doo'] },
    { name: 'Digimon', re: /\bdigimon\b/i, aliases: ['Digimon'] },
    { name: 'Yu-Gi-Oh!', re: /\byu[- ]?gi[- ]?oh\b/i, aliases: ['Yu-Gi-Oh!', 'Yu-Gi-Oh', 'Yu Gi Oh'] },
    { name: 'Dora l’Exploratrice', re: /\bdora\b/i, aliases: ["Dora l'Exploratrice", 'Dora'] },
    { name: 'Oui-Oui', re: /\boui[- ]?oui\b/i, aliases: ['Oui-Oui', 'Oui Oui'] },
    // Séries TV
    { name: 'Friends', re: /\bfriends\b/i, aliases: ['Friends', "I'll Be There for You"] },
    { name: 'Game of Thrones', re: /\bgame\s*of\s*thrones\b/i, aliases: ['Game of Thrones', 'GOT'] },
    { name: 'Stranger Things', re: /\bstranger\s*things\b/i, aliases: ['Stranger Things'] },
    { name: 'Malcolm', re: /\bmalcolm(?:\s*in\s*the\s*middle)?\b/i, aliases: ['Malcolm', 'Malcolm in the Middle'] },
    { name: 'X-Files', re: /\bx[- ]?files\b/i, aliases: ['X-Files', 'Aux frontières du réel'] },
    { name: 'Buffy contre les vampires', re: /\bbuffy\b/i, aliases: ['Buffy', 'Buffy contre les vampires'] },
    { name: 'Breaking Bad', re: /\bbreaking\s*bad\b/i, aliases: ['Breaking Bad'] },
    { name: 'Peaky Blinders', re: /\bpeaky\s*blinders\b/i, aliases: ['Peaky Blinders'] },
    { name: 'Kaamelott', re: /\bkaamelott\b/i, aliases: ['Kaamelott'] },
    { name: 'Hélène et les Garçons', re: /\bh[ée]l[èe]ne\s*et\s*les\s*gar[çc]ons\b/i, aliases: ['Hélène et les Garçons'] },
    { name: 'Les Feux de l’Amour', re: /\bfeux\s*de\s*l['’]?amour\b/i, aliases: ["Les Feux de l'Amour", 'Feux de l amour'] },
    { name: 'Dr House', re: /\b(dr\.?\s*house|teardrop)\b/i, aliases: ['Dr House', 'House'] },
    { name: 'Sherlock', re: /\bsherlock\b/i, aliases: ['Sherlock'] },
    { name: 'The Walking Dead', re: /\bwalking\s*dead\b/i, aliases: ['The Walking Dead', 'Walking Dead'] },
    { name: 'Lupin', re: /\blupin\b/i, aliases: ['Lupin'] },
    { name: 'Dexter', re: /\bdexter\b/i, aliases: ['Dexter'] },
    { name: 'The Office', re: /\bthe\s*office\b/i, aliases: ['The Office', 'Office'] },
    { name: 'How I Met Your Mother', re: /\bhow\s*i\s*met\s*your\s*mother\b/i, aliases: ['How I Met Your Mother', 'HIMYM'] },
    { name: 'The Big Bang Theory', re: /\bbig\s*bang\s*theory\b/i, aliases: ['The Big Bang Theory', 'Big Bang Theory'] },
    // Émissions TV / jeux / divertissements
    { name: 'Fort Boyard', re: /\bfort\s*boyard\b/i, aliases: ['Fort Boyard'] },
    { name: 'Koh-Lanta', re: /\bkoh[- ]?lanta\b/i, aliases: ['Koh-Lanta', 'Koh Lanta'] },
    { name: 'Questions pour un champion', re: /\bquestions?\s*pour\s*un\s*champion\b/i, aliases: ['Questions pour un champion'] },
    { name: 'Intervilles', re: /\bintervilles\b/i, aliases: ['Intervilles'] },
    { name: 'Télématin', re: /\bt[ée]l[ée]matin\b/i, aliases: ['Télématin', 'Telematin'] },
    { name: 'C’est pas sorcier', re: /\bc['’]?est\s*pas\s*sorcier\b/i, aliases: ["C'est pas sorcier"] },
    { name: 'Top Gear', re: /\btop\s*gear\b/i, aliases: ['Top Gear'] },
    { name: 'Pékin Express', re: /\bp[ée]kin\s*express\b/i, aliases: ['Pékin Express', 'Pekin Express'] },
    { name: 'Des chiffres et des lettres', re: /\bchiffres?\s*et\s*des\s*lettres?\b/i, aliases: ['Des chiffres et des lettres'] },
    { name: 'Plus belle la vie', re: /\bplus\s*belle\s*la\s*vie\b/i, aliases: ['Plus belle la vie'] }
  ];

  function cleanTvTitle(raw) {
    let s = String(raw || '');
    s = s.replace(/\s*[\(\[]([^\)\]]*)[\)\]]/g, '');
    s = s.replace(/\s*[-–—]\s*(g[ée]n[ée]rique|theme|opening|ending|ost|vf|version|remaster(ed)?|live|karaok[eé]).*$/i, '');
    s = s.replace(/\b(g[ée]n[ée]rique\s+(?:de|du|de la|des|d['’])|th[èe]me\s+(?:de|du|de la|des|d['’])|main\s+title|opening\s+theme|ending\s+theme|tv\s+theme)\b/gi, '');
    return s.replace(/[:\-–—\s]+$/g, '').replace(/^[:\-–—\s]+/g, '').replace(/\s+/g, ' ').trim();
  }

  BT.Spotify.extractTargetInfo = (track, targetMode) => {
    if (targetMode === 'disney_film') {
      return BT.Spotify.extractDisneyFilmInfo(track);
    }
    const tName = String(track?.name || '');
    const aName = String(track?.album?.name || '');
    const combined = `${tName} ${aName}`;

    if (targetMode === 'cartoon') {
      for (const s of TV_SHOWS) {
        if (s.re.test(combined)) {
          return { display: s.name, primaryFr: s.name, primaryEn: s.name, aliases: s.aliases.slice(), matched: true };
        }
      }
      const fromTrack = cleanTvTitle(tName);
      const cleanedAlbum = cleanDisneyAlbumToFilm(aName);
      if (fromTrack && fromTrack.length >= 2 && fromTrack.length <= 55 && !DISNEY_COMPILATION_REGEX.test(fromTrack)) {
        return { display: fromTrack, primaryFr: fromTrack, primaryEn: fromTrack, aliases: [fromTrack], matched: true };
      }
      if (cleanedAlbum && cleanedAlbum.length >= 2 && cleanedAlbum.length <= 55 && !DISNEY_COMPILATION_REGEX.test(cleanedAlbum)) {
        return { display: cleanedAlbum, primaryFr: cleanedAlbum, primaryEn: cleanedAlbum, aliases: [cleanedAlbum], matched: true };
      }
      return { display: 'Générique TV (à valider par l’hôte)', primaryFr: '', primaryEn: '', aliases: [], matched: false };
    }

    if (targetMode === 'ad') {
      const cleaned = cleanDisneyAlbumToFilm(aName);
      const candidate = (cleaned && cleaned.length <= 45 && !DISNEY_COMPILATION_REGEX.test(cleaned)) ? cleaned : '';
      return {
        display: candidate ? `${candidate} (à valider par l’hôte)` : 'Marque / Pub (à valider par l’hôte)',
        primaryFr: candidate,
        primaryEn: candidate,
        aliases: candidate ? [candidate] : [],
        matched: false
      };
    }

    return null;
  };

  BT.Spotify.evaluateTargetAnswer = (guessRaw, alts, targetInfo, targetMode) => {
    if (targetMode === 'disney_film') {
      return BT.Spotify.evaluateDisneyFilm(guessRaw, alts, targetInfo);
    }
    if (targetMode === 'cartoon') {
      const g = cleanDisneyGuess(guessRaw);
      const hasAlt = Array.isArray(alts) && alts.some(x => String(x || '').trim());
      if (!g && !hasAlt) return 'skip';
      if (!targetInfo?.aliases?.length) return 'miss';
      return BT.Spotify.evaluateDisneyFilm(guessRaw, alts, targetInfo);
    }
    if (targetMode === 'ad') {
      const g = cleanDisneyGuess(guessRaw);
      const hasAlt = Array.isArray(alts) && alts.some(x => String(x || '').trim());
      if (!g && !hasAlt) return 'skip';
      if (!targetInfo?.aliases?.length) return 'miss';
      return BT.Spotify.evaluateDisneyFilm(guessRaw, alts, targetInfo);
    }
    return BT.Spotify.evaluateDisneyFilm(guessRaw, alts, targetInfo);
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

  function albumMentionsOldEra(albumName, startYear) {
    const years = String(albumName || '').match(/\b(1[6-9]\d{2}|20\d{2})\b/g);
    if (!years) return false;
    return years.some(y => Number(y) < startYear - 5);
  }

  async function pickVerifiedCandidate(items, mode, excludeNoise, wantedOrigin, isDisney, playedIds, onStatus, requireFilmMatch = false, startYear = 1900, blockedArtists = null) {
    const minDur = mode === 'full' ? 10000 : 31000;
    const blocked = blockedArtists || new Set();
    let pool = (items || []).filter(t => t && t.uri && t.id && t.is_playable !== false && t.duration_ms >= minDur && !(t.artists || []).some(a => blocked.has(String(a?.name || '').trim().toLowerCase())));
    if (excludeNoise) {
      pool = pool.filter(t => !NOISE_REGEX.test(t.name || '') && !NOISE_REGEX.test(t.album?.name || ''));
      if (!isDisney) {
        pool = pool.filter(t => !albumMentionsOldEra(t.album?.name || '', startYear));
      }
    }
    const fresh = shuffle(pool.filter(t => !playedIds.has(t.id)));
    const ordered = fresh.length ? fresh : shuffle(pool);

    for (const track of ordered) {
      if (isDisney && requireFilmMatch) {
        const fi = BT.Spotify.extractDisneyFilmInfo(track);
        if (!fi.matched) continue;
      }
      if (!passesFastTextFilter(track, wantedOrigin, isDisney)) continue;
      if (wantedOrigin !== 'all' && onStatus) {
        onStatus(`Vérification artiste via Wikidata (${wantedOrigin === 'fr' ? 'FR' : wantedOrigin === 'en' ? 'Anglo' : 'FR/EN'})…`);
      }
      if (await verifyTrackOriginStrict(track, wantedOrigin, isDisney)) return track;
    }
    return null;
  }

  async function queryAndPick(query, mode, cap, excludeNoise, wantedOrigin, isDisney, playedIds, onStatus, requireFilmMatch = false, startYear = 1900, blockedArtists = null) {
    const first = await BT.Spotify.searchTracks(query, 0);
    if (!first.items?.length || first.total === 0) return null;
    const maxO = Math.max(0, Math.min(first.total, cap) - CONST.MAX_LIMIT);
    const off = maxO > 0 ? Math.floor(Math.random() * (maxO + 1)) : 0;
    if (off > 0) {
      const p = await BT.Spotify.searchTracks(query, off);
      const hit = p.items?.length
        ? await pickVerifiedCandidate(p.items, mode, excludeNoise, wantedOrigin, isDisney, playedIds, onStatus, requireFilmMatch, startYear, blockedArtists)
        : null;
      if (hit) return hit;
    }
    return pickVerifiedCandidate(first.items, mode, excludeNoise, wantedOrigin, isDisney, playedIds, onStatus, requireFilmMatch, startYear, blockedArtists);
  }

  BT.Spotify.findRandomTrack = async ({ startYear, endYear, genre, origin, mode, strategy, excludeNoise, playedIds, blockedArtists = null, onStatus, disneyFilmMode = false }) => {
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
        // Exige un titre de film identifiable sur les 6 premiers essais en mode Disney film
        const requireFilm = Boolean(disneyFilmMode);
        const cand = await queryAndPick(q, mode, cap, excludeNoise, origin, true, playedIds, onStatus, requireFilm, startYear, blockedArtists);
        if (cand) {
          const disneyInfo = BT.Spotify.extractDisneyFilmInfo(cand);
          return {
            track: cand,
            widened: !useYear,
            label: `Disney${disneyFilmMode ? ' • Film' : ''}${labelSuffix}${useYear ? '' : ' (hors plage)'}`,
            disneyInfo
          };
        }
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
        const wc = await queryAndPick(wq, mode, cap, excludeNoise, origin, false, playedIds, onStatus, false, startYear);
        if (wc) return { track: wc, widened: false, label: `${yearRange}${labelSuffix}` };
      }

      const bq = [genrePart, `year:${year}`].filter(Boolean).join(' ');
      if (onStatus) onStatus(`Recherche (${year}${gTag ? ', ' + gTag : ''})…`);
      let cand = await queryAndPick(bq, mode, cap, excludeNoise, origin, false, playedIds, onStatus, false, startYear);

      if (!cand && queryOrigin === 'fr' && gTag !== 'chanson') {
        cand = await queryAndPick(['genre:chanson', `year:${year}`].join(' '), mode, cap, excludeNoise, origin, false, playedIds, onStatus, false, startYear);
      }
      if (cand) return { track: cand, widened: false, label: `${yearRange}${labelSuffix}` };
    }

    return { track: null, widened: false, label: `${yearRange}${labelSuffix}` };
  };
})();
