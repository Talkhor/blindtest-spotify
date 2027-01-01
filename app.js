(() => {
  'use strict';

  const BT = window.BT;
  const {
    $, CONST, SFX, safeGet, safeSet, getRedirectUri, makeHostPeerId,
    generateRoomCode, getOrCreatePlayerId, formatTime, modeLabel,
    ensurePeerJsLoaded, ensureQrLoaded, evaluateSingle, evaluateArtists,
    evalBest, statusLabel, initVoiceDictation, stopActiveVoice,
    setVoiceMsg, clearVoiceAlts
  } = BT;
  const STORAGE = CONST.STORAGE;

  // ============================================================
  // État global Hôte + Multijoueur
  // ============================================================
  const state = {
    sdkLoaded: false, sdkReady: false, isAuthenticated: false,
    player: null, deviceId: null, currentTrack: null, mode: 'start30',
    activeRangeLabel: '', startPositionMs: 0, snippetDurationMs: 30000,
    isPlaying: false, hasStartedAudio: false, hasEnteredWindow: false,
    roundFinished: false, revealed: false, lastStatePosition: 0,
    lastStateTimestamp: 0, lastTickSec: -1, lastSyncPush: 0,
    isDisneyFilmRound: false, roundTargetMode: 'standard', disneyRoundPoints: 1, currentDisneyInfo: null,
    hostWakeLock: null, hostLayoutMode: safeGet(STORAGE.hostViewMode) || 'auto', isMobileHost: false,
    timerId: null, playedIds: new Set(), blockedArtists: (() => { try { return new Set(JSON.parse(safeGet(STORAGE.blockedArtists) || '[]').map(x => String(x || '').toLowerCase()).filter(Boolean)); } catch (_) { return new Set(); } })(),
    playlists: [], savedPlaylistTracks: {}, history: [], resetArmed: false, resetTimer: null
  };

  const mp = {
    roomOpen: false, roomCode: '',
    roomMode: 'buzzer_then_write', // 'buzzer_then_write' | 'buzzer_oral'
    answerTimeSec: 30,
    hideOnHost: safeGet(STORAGE.hideOnHost) !== '0',
    hostUnmasked: false,
    autoJudge: false,
    wrongPenalty: false,
    allowBuzzAfterEnd: true,
    tickSfx: false,
    peer: null,
    players: {}, // pid -> { id, name, color, conn, online, rttMs, lastSeen, score, hits }
    roundId: 0,
    // 'idle' | 'playing' | 'paused' | 'buzzed_answering' | 'buzzed_review' | 'buzzed_oral' | 'ended' | 'revealed'
    roundStatus: 'idle',
    activeResponderId: null,
    answerDeadlineTs: 0,
    pendingSubmission: null, // { playerId, name, color, title, artist, titleStatus, artistStatus, ts }
    lockedOutIds: new Set(),
    attempts: [],            // historique privé des tentatives de la manche (montré SEULEMENT à la révélation)
    currentRound: { titleWinnerIds: [], artistWinnerIds: [], filmWinnerIds: [], penalties: {} },
    buzzHold: false,
    cleanupTimer: null,
    autoActionTimer: null
  };

  const el = {
    hostView: $('hostView'), joinView: $('joinView'), btnHostWakeLock: $('btnHostWakeLock'), btnHostLayoutMode: $('btnHostLayoutMode'), btnSwitchToJoin: $('btnSwitchToJoin'), btnBackToHost: $('btnBackToHost'),
    hostTopPlayersPill: $('hostTopPlayersPill'), hostTopPlayers: $('hostTopPlayers'),
    hostTopScorePill: $('hostTopScorePill'), hostTopScore: $('hostTopScore'),
    statusBadge: $('statusBadge'), statusBadgeText: $('statusBadgeText'),
    envWarning: $('envWarning'), accountWarning: $('accountWarning'),
    authForm: $('authForm'), authConnected: $('authConnected'), clientIdInput: $('clientIdInput'),
    btnLogin: $('btnLogin'), btnLogout: $('btnLogout'), redirectUriText: $('redirectUriText'), btnCopyUri: $('btnCopyUri'),
    userName: $('userName'), userPlan: $('userPlan'),

    roomStatusBadge: $('roomStatusBadge'), btnOpenRoom: $('btnOpenRoom'), btnCloseRoom: $('btnCloseRoom'),
    roomClosedHint: $('roomClosedHint'), roomOpenBody: $('roomOpenBody'), roomCodeBig: $('roomCodeBig'),
    qrContainer: $('qrContainer'), roomJoinUrl: $('roomJoinUrl'), btnCopyRoomUrl: $('btnCopyRoomUrl'),
    btnOpenTestPlayer: $('btnOpenTestPlayer'), roomModeSelect: $('roomModeSelect'), answerTimeSelect: $('answerTimeSelect'),
    optHideOnHost: $('optHideOnHost'), optAutoJudge: $('optAutoJudge'), optWrongPenalty: $('optWrongPenalty'),
    optBuzzAfterEnd: $('optBuzzAfterEnd'), optSfx: $('optSfx'), optTickSfx: $('optTickSfx'),
    playersCount: $('playersCount'), playersList: $('playersList'),

    playlistSelect: $('playlistSelect'), playlistTargetSelect: $('playlistTargetSelect'), savePlaylistSelect: $('savePlaylistSelect'), btnRefreshPlaylists: $('btnRefreshPlaylists'),
    startYear: $('startYear'), endYear: $('endYear'), originSelect: $('originSelect'),
    genreSelect: $('genreSelect'), poolStrategy: $('poolStrategy'), excludeNoise: $('excludeNoise'),
    disneyModeOptWrap: $('disneyModeOptWrap'), optDisneyFilmOnly: $('optDisneyFilmOnly'), disneyPointsSelect: $('disneyPointsSelect'),
    btnFindPlay: $('btnFindPlay'),

    roundLabel: $('roundLabel'), buzzSpotlight: $('buzzSpotlight'), buzzWinnerDot: $('buzzWinnerDot'),
    buzzKicker: $('buzzKicker'), buzzWinnerName: $('buzzWinnerName'), buzzWinnerMeta: $('buzzWinnerMeta'),
    buzzAnswerArea: $('buzzAnswerArea'), buzzMaskedBanner: $('buzzMaskedBanner'), buzzPlainArea: $('buzzPlainArea'),
    btnToggleHostReveal: $('btnToggleHostReveal'), btnHideHostReveal: $('btnHideHostReveal'),
    buzzSubTitleLabel: $('buzzSubTitleLabel'), buzzSubTitle: $('buzzSubTitle'),
    buzzSubArtistWrap: $('buzzSubArtistWrap'), buzzSubArtist: $('buzzSubArtist'),
    buzzAutoTitleChip: $('buzzAutoTitleChip'), buzzAutoArtistChip: $('buzzAutoArtistChip'),
    btnBuzzTitle: $('btnBuzzTitle'), btnBuzzArtist: $('btnBuzzArtist'), btnBuzzBoth: $('btnBuzzBoth'),
    btnBuzzPartialResume: $('btnBuzzPartialResume'), btnBuzzWrong: $('btnBuzzWrong'), btnBuzzCancel: $('btnBuzzCancel'),
    allLockedBanner: $('allLockedBanner'),

    coverBox: $('coverBox'), coverPlaceholder: $('coverPlaceholder'), coverImg: $('coverImg'), eqAnim: $('eqAnim'),
    timerDisplay: $('timerDisplay'), modePill: $('modePill'), criteriaHintPill: $('criteriaHintPill'),
    progressFill: $('progressFill'), statusLine: $('statusLine'),

    guessForm: $('guessForm'), soloGuessGrid: $('soloGuessGrid'),
    guessTitleLabel: $('guessTitleLabel'), guessTitle: $('guessTitle'),
    guessArtistWrap: $('guessArtistWrap'), guessArtist: $('guessArtist'),
    btnVerify: $('btnVerify'), btnRevealOnlyHost: $('btnRevealOnlyHost'),
    btnPauseResume: $('btnPauseResume'), btnReplay: $('btnReplay'), btnRevealTop: $('btnRevealTop'),
    btnNextTrack: $('btnNextTrack'), volumeSlider: $('volumeSlider'),

    revealPanel: $('revealPanel'), revealVerdict: $('revealVerdict'), soloChips: $('soloChips'),
    verdictTitleChip: $('verdictTitleChip'), verdictArtistChip: $('verdictArtistChip'),
    revealFilmLine: $('revealFilmLine'), revealTitle: $('revealTitle'), revealArtist: $('revealArtist'), revealAlbum: $('revealAlbum'), revealLink: $('revealLink'), btnBlockArtist: $('btnBlockArtist'), btnSaveToPlaylist: $('btnSaveToPlaylist'),
    multiAttemptsWrap: $('multiAttemptsWrap'), multiAttemptsTable: $('multiAttemptsTable'),
    multiBuzzerGrading: $('multiBuzzerGrading'), multiTitleLbl: $('multiTitleLbl'), multiTitleChips: $('multiTitleChips'), multiArtistRow: $('multiArtistRow'), multiArtistChips: $('multiArtistChips'),
    soloScoreToggles: $('soloScoreToggles'), btnToggleTitlePt: $('btnToggleTitlePt'), btnToggleArtistPt: $('btnToggleArtistPt'),
    btnRevealNext: $('btnRevealNext'), hostLeaderboardWrap: $('hostLeaderboardWrap'), hostLeaderboard: $('hostLeaderboard'),
    soloStatsGrid: $('soloStatsGrid'), statScore: $('statScore'), statRounds: $('statRounds'),
    statRate: $('statRate'), statStreak: $('statStreak'), btnResetSession: $('btnResetSession'), historyList: $('historyList'),
    blockedArtistsBox: $('blockedArtistsBox'), blockedArtistsCount: $('blockedArtistsCount'), blockedArtistsChips: $('blockedArtistsChips'), btnClearBlockedArtists: $('btnClearBlockedArtists'),

    // Mobile Player DOM
    pConnBadge: $('pConnBadge'), pConnBadgeText: $('pConnBadgeText'),
    joinFormCard: $('joinFormCard'), joinCodeInput: $('joinCodeInput'), joinNameInput: $('joinNameInput'),
    joinColorPicker: $('joinColorPicker'), joinError: $('joinError'), btnJoinRoom: $('btnJoinRoom'),
    playerRoomCard: $('playerRoomCard'), pMyColorDot: $('pMyColorDot'), pMyName: $('pMyName'),
    pRoomCodeLabel: $('pRoomCodeLabel'), pMyScore: $('pMyScore'), btnLeaveRoom: $('btnLeaveRoom'),
    pStatusBanner: $('pStatusBanner'), pStatusText: $('pStatusText'), pTimer: $('pTimer'), pModeBadge: $('pModeBadge'),
    pFeedbackBanner: $('pFeedbackBanner'), pBuzzerStage: $('pBuzzerStage'), btnBuzz: $('btnBuzz'), pBuzzHint: $('pBuzzHint'),
    pAnswerForm: $('pAnswerForm'), tabWritten: $('tabWritten'), tabVocal: $('tabVocal'),
    pAnswerCountdown: $('pAnswerCountdown'), pVocalBigControls: $('pVocalBigControls'),
    btnBigMicTitle: $('btnBigMicTitle'), btnBigMicArtist: $('btnBigMicArtist'),
    pVocalBtnsRow: $('pVocalBtnsRow'), pGuessTitleLabel: $('pGuessTitleLabel'), pMicTitleBtn: $('pMicTitleBtn'),
    pGuessTitle: $('pGuessTitle'), pGuessArtistWrap: $('pGuessArtistWrap'), pGuessArtist: $('pGuessArtist'),
    btnSubmitAnswer: $('btnSubmitAnswer'), btnPassTurn: $('btnPassTurn'),
    pRevealBox: $('pRevealBox'), pRevealCover: $('pRevealCover'), pRevealOutcome: $('pRevealOutcome'),
    pRevealFilm: $('pRevealFilm'), pRevealTitle: $('pRevealTitle'), pRevealArtist: $('pRevealArtist'), pRevealMeta: $('pRevealMeta'),
    pLeaderboard: $('pLeaderboard'), btnWakeLock: $('btnWakeLock')
  };

  const setBadge = (t, k = '') => { el.statusBadgeText.textContent = t; el.statusBadge.className = 'pill' + (k ? ` ${k}` : ''); };
  const setStatus = (t, k = '') => { el.statusLine.textContent = t; el.statusLine.className = 'status-line' + (k ? ` ${k}` : ''); };
  const setRoomBadge = (t, k = '') => {
    el.roomStatusBadge.className = 'pill' + (k ? ` ${k}` : '');
    const s = el.roomStatusBadge.querySelector('span:last-child');
    if (s) s.textContent = t;
  };
  const getSelectedMode = () => document.querySelector('input[name="playMode"]:checked')?.value || 'start30';
  const chipClass = st => 'chip ' + (st === 'exact' ? 'exact' : st === 'close' ? 'close' : st === 'miss' ? 'miss' : '');

  function getSortedLeaderboard() {
    return Object.values(mp.players)
      .sort((a, b) => (b.score - a.score) || (b.hits - a.hits) || a.name.localeCompare(b.name))
      .map((p, i) => ({ id: p.id, name: p.name, color: p.color, score: p.score, hits: p.hits, online: p.online, rank: i + 1 }));
  }


  function getTargetModeLabel(mode) {
    if (mode === 'cartoon') return 'Générique TV';
    if (mode === 'ad') return 'Marque / Pub';
    if (mode === 'disney_film') return 'Film Disney';
    return 'Titre + Artiste';
  }

  function loadPlaylistTargetModes() {
    try {
      const raw = safeGet(STORAGE.playlistTargetModes);
      const parsed = raw ? JSON.parse(raw) : {};
      return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (_) { return {}; }
  }

  function savePlaylistTargetMode(playlistId, mode) {
    if (!playlistId) return;
    const map = loadPlaylistTargetModes();
    map[playlistId] = mode;
    safeSet(STORAGE.playlistTargetModes, JSON.stringify(map));
  }

  function isDisneyFilmSelected() {
    return el.genreSelect.value === 'disney' && el.optDisneyFilmOnly.checked;
  }

  function getEffectiveTargetMode() {
    if (state.currentTrack && !state.revealed) return state.roundTargetMode || 'standard';
    if (el.playlistSelect.value) return el.playlistTargetSelect.value || 'standard';
    return isDisneyFilmSelected() ? 'disney_film' : 'standard';
  }

  function updateDisneyFilterUI() {
    const isDisney = el.genreSelect.value === 'disney' && !el.playlistSelect.value;
    el.disneyModeOptWrap.classList.toggle('hidden', !isDisney);
    const activeMode = getEffectiveTargetMode();
    const singleTarget = activeMode !== 'standard';

    el.soloGuessGrid.classList.toggle('single', singleTarget);
    el.guessArtistWrap.classList.toggle('hidden', singleTarget);
    if (activeMode === 'cartoon') {
      el.guessTitleLabel.textContent = 'Nom du dessin animé, série ou émission TV';
      el.guessTitle.placeholder = 'Ex : Pokémon, Friends, Fort Boyard...';
    } else if (activeMode === 'ad') {
      el.guessTitleLabel.textContent = 'Marque ou produit de la pub';
      el.guessTitle.placeholder = 'Ex : Haribo, Carglass, Nike...';
    } else if (activeMode === 'disney_film') {
      el.guessTitleLabel.textContent = 'Titre du film Disney (FR ou EN)';
      el.guessTitle.placeholder = 'Ex : Le Roi Lion, Frozen, Vaiana...';
    } else {
      el.guessTitleLabel.textContent = 'Titre';
      el.guessTitle.placeholder = 'Ex : Thriller...';
    }
  }

  function recomputeAllPlayerScores() {
    Object.values(mp.players).forEach(p => { p.score = 0; p.hits = 0; });
    const apply = (tw = [], aw = [], pen = {}, fw = [], fPts = 1) => {
      tw.forEach(id => { if (mp.players[id]) { mp.players[id].score += 1; mp.players[id].hits += 1; } });
      aw.forEach(id => { if (mp.players[id]) { mp.players[id].score += 1; mp.players[id].hits += 1; } });
      fw.forEach(id => { if (mp.players[id]) { mp.players[id].score += Number(fPts || 1); mp.players[id].hits += 1; } });
      Object.entries(pen || {}).forEach(([id, v]) => { if (mp.players[id]) mp.players[id].score -= Number(v || 0); });
    };
    for (let i = state.history.length - 1; i >= 0; i--) {
      const h = state.history[i];
      if (h.isMulti) apply(h.titleWinnerIds, h.artistWinnerIds, h.penalties, h.filmWinnerIds, h.filmPts || 1);
    }
    if (!state.revealed && state.currentTrack && mp.roomOpen) {
      apply(mp.currentRound.titleWinnerIds, mp.currentRound.artistWinnerIds, mp.currentRound.penalties, mp.currentRound.filmWinnerIds, state.disneyRoundPoints);
    }
  }

  function renderLeaderboardInto(ul, lb, highlightId = '') {
    ul.textContent = '';
    if (!lb.length) {
      const li = document.createElement('li'); li.className = 'note'; li.textContent = 'En attente de joueurs…'; ul.appendChild(li); return;
    }
    lb.forEach(e => {
      const li = document.createElement('li'); li.className = 'lb-row' + (e.rank === 1 && e.score > 0 ? ' rank-1' : '');
      if (highlightId && e.id === highlightId) li.style.borderColor = e.color;
      const left = document.createElement('div'); left.className = 'lb-left';
      const rk = document.createElement('span'); rk.className = 'lb-rank'; rk.textContent = e.score > 0 && e.rank <= 3 ? ['🥇', '🥈', '🥉'][e.rank - 1] : `#${e.rank}`;
      const dot = document.createElement('span'); dot.className = 'p-swatch'; dot.style.background = e.color;
      const nm = document.createElement('span'); nm.className = 'lb-name'; nm.textContent = e.name + (e.online ? '' : ' (hors ligne)');
      left.append(rk, dot, nm);
      const sc = document.createElement('span'); sc.className = 'lb-score'; sc.textContent = `${e.score} pt${Math.abs(e.score) > 1 ? 's' : ''}`;
      li.append(left, sc); ul.appendChild(li);
    });
  }

  // ============================================================
  // Spotify Web Playback SDK (Hôte)
  // ============================================================
  window.onSpotifyWebPlaybackSDKReady = () => {
    state.sdkReady = true;
    if (state.isAuthenticated && !state.player) initSpotifyPlayer();
  };

  function loadSpotifySDK() {
    if (state.sdkLoaded || window.Spotify) { if (window.Spotify) state.sdkReady = true; return; }
    state.sdkLoaded = true;
    const s = document.createElement('script'); s.src = 'https://sdk.scdn.co/spotify-player.js'; s.async = true;
    s.onerror = () => { setBadge('SDK bloqué', 'err'); setStatus('SDK Spotify bloqué (bloqueur ou VPN).', 'error'); };
    document.body.appendChild(s);
  }

  async function onAuthenticated() {
    state.isAuthenticated = true;
    el.authForm.classList.add('hidden'); el.authConnected.classList.remove('hidden'); el.btnLogout.classList.remove('hidden');
    el.btnRefreshPlaylists.disabled = false;
    setBadge('Initialisation…', 'warn');
    try {
      const res = await BT.Spotify.apiFetch('https://api.spotify.com/v1/me');
      if (!res.ok) throw new Error(`Profil Spotify inaccessible (HTTP ${res.status}).`);
      const p = await res.json();
      el.userName.textContent = p.display_name || p.id || 'Utilisateur';
      el.userPlan.textContent = p.product ? ` — forfait : ${p.product}` : '';
      if (p.product && p.product !== 'premium') {
        el.accountWarning.textContent = "Compte non Premium : la lecture intégrée risque d'échouer.";
        el.accountWarning.classList.remove('hidden');
      } else el.accountWarning.classList.add('hidden');
    } catch (err) { setStatus(err.message, 'error'); }
    if (state.sdkReady && !state.player) initSpotifyPlayer();
    else { setStatus('Chargement du lecteur Spotify intégré…'); loadSpotifySDK(); }
  }

  function initSpotifyPlayer() {
    if (!window.Spotify || state.player) return;
    const player = new Spotify.Player({
      name: 'BlindTest Spotify Multi',
      getOAuthToken: cb => { BT.Spotify.ensureValidAccessToken().then(t => { if (t) cb(t); }); },
      volume: Number(el.volumeSlider.value)
    });
    player.addListener('ready', ({ device_id }) => {
      state.deviceId = device_id; setBadge('Lecteur prêt', 'ok');
      setStatus('Lecteur prêt ! Ouvre une salle multijoueur ou lance une manche.', 'ok');
      el.btnFindPlay.disabled = false; el.btnRefreshPlaylists.disabled = false;
      loadUserPlaylists().catch(() => {}); updateControlsUI();
    });
    player.addListener('not_ready', () => { state.deviceId = null; setBadge('Hors ligne', 'warn'); el.btnFindPlay.disabled = true; });
    player.addListener('initialization_error', ({ message }) => { setBadge('Erreur SDK', 'err'); setStatus(`Erreur SDK : ${message}`, 'error'); });
    player.addListener('authentication_error', ({ message }) => { setBadge('Erreur auth', 'err'); setStatus(`Erreur auth SDK : ${message}`, 'error'); });
    player.addListener('account_error', ({ message }) => {
      setBadge('Premium requis', 'err');
      el.accountWarning.textContent = `Spotify Premium requis : ${message}`;
      el.accountWarning.classList.remove('hidden');
    });
    player.addListener('playback_error', ({ message }) => setStatus(`Erreur lecture : ${message}`, 'error'));
    player.addListener('player_state_changed', handlePlayerStateChanged);
    player.connect().then(ok => {
      if (!ok) { setBadge('Échec connexion', 'err'); setStatus('Connexion du lecteur Spotify échouée.', 'error'); }
    });
    state.player = player;
  }

  function logout() {
    stopTimer(); stopActiveVoice(); clearAutoActionTimer();
    if (state.player) { try { state.player.disconnect(); } catch (_) {} state.player = null; }
    Object.assign(state, { deviceId: null, isAuthenticated: false, currentTrack: null, isPlaying: false, revealed: false, roundFinished: false });
    Object.assign(mp, { roundStatus: 'idle', activeResponderId: null, pendingSubmission: null, buzzHold: false, answerDeadlineTs: 0 });
    BT.Spotify.clearTokens();
    el.authForm.classList.remove('hidden'); el.authConnected.classList.add('hidden'); el.btnLogout.classList.add('hidden');
    el.accountWarning.classList.add('hidden'); el.revealPanel.classList.add('hidden');
    el.buzzSpotlight.classList.add('hidden'); el.allLockedBanner.classList.add('hidden');
    el.btnFindPlay.disabled = true;
    setBadge('Non connecté'); setStatus('Déconnecté.'); updateControlsUI(); broadcastStateSync();
  }

  // ============================================================
  // Multijoueur PeerJS — Hôte (Buzz → Saisie/Vocal → Arbitrage masqué)
  // ============================================================
  const getRoomJoinUrl = () => `${getRedirectUri()}?room=${encodeURIComponent(mp.roomCode)}`;
  const sendToPlayer = (p, payload) => { if (p?.conn?.open) { try { p.conn.send(payload); } catch (_) {} } };
  const clearAutoActionTimer = () => { if (mp.autoActionTimer) { clearTimeout(mp.autoActionTimer); mp.autoActionTimer = null; } };

  function buildStatePayloadFor(pid) {
    const elapsed = Math.max(0, getEstimatedPositionMs() - state.startPositionMs);
    const rem = state.currentTrack && !state.roundFinished ? Math.max(0, state.snippetDurationMs - elapsed) : 0;
    const activeP = mp.activeResponderId ? mp.players[mp.activeResponderId] : null;

    // IMPORTANT : On ne diffuse JAMAIS la proposition ni le morceau tant que la manche n'est pas révélée !
    let revealData = null;
    if (state.revealed && state.history.length && state.history[0].id === state.currentTrack?.id) {
      const h = state.history[0];
      const wt = (h.titleWinnerIds || []).includes(pid), wa = (h.artistWinnerIds || []).includes(pid);
      const wf = (h.filmWinnerIds || []).includes(pid);
      const pen = (h.penalties || {})[pid] || 0;
      const earned = h.isDisneyFilmMode ? (wf ? Number(h.filmPts || 1) : 0) : ((wt ? 1 : 0) + (wa ? 1 : 0));
      revealData = {
        title: h.title, artist: h.artist, year: h.year, albumName: h.albumName,
        coverUrl: h.coverUrl, roundPts: earned - pen,
        filmTitle: h.isDisneyFilmMode ? h.disneyFilmLabel : ''
      };
    }

    return {
      type: 'STATE_SYNC',
      roomCode: mp.roomCode,
      roomMode: mp.roomMode,
      isDisneyFilmMode: state.isDisneyFilmRound,
      roundTargetMode: state.roundTargetMode,
      disneyPoints: state.disneyRoundPoints,
      roundId: mp.roundId,
      roundStatus: mp.roundStatus,
      remainingMs: rem,
      durationMs: state.snippetDurationMs,
      isPlaying: state.isPlaying && !mp.buzzHold && mp.roundStatus === 'playing',
      allowBuzzAfterEnd: mp.allowBuzzAfterEnd,
      activeResponder: activeP ? { id: activeP.id, name: activeP.name, color: activeP.color } : null,
      answerDeadlineTs: mp.roundStatus === 'buzzed_answering' ? mp.answerDeadlineTs : 0,
      lockedOut: mp.lockedOutIds.has(pid),
      myScore: mp.players[pid]?.score || 0,
      leaderboard: getSortedLeaderboard(),
      reveal: revealData
    };
  }

  function broadcastStateSync() {
    if (!mp.roomOpen) return;
    state.lastSyncPush = performance.now();
    Object.values(mp.players).forEach(p => sendToPlayer(p, buildStatePayloadFor(p.id)));
  }

  function broadcastRoomNotice(text, kind = 'warn', excludeId = '') {
    Object.values(mp.players).forEach(p => {
      if (excludeId && p.id === excludeId) return;
      sendToPlayer(p, { type: 'NOTICE', text, kind });
    });
  }

  function checkAllLockedOut() {
    const online = Object.values(mp.players).filter(p => p.online);
    const allLocked = mp.roomOpen && state.currentTrack && !state.revealed && online.length > 0 && online.every(p => mp.lockedOutIds.has(p.id));
    el.allLockedBanner.classList.toggle('hidden', !allLocked);
  }

  function renderHostPlayers() {
    const all = Object.values(mp.players), online = all.filter(p => p.online).length;
    el.playersCount.textContent = `${online} / ${all.length}`;
    el.hostTopPlayers.textContent = String(online);
    el.hostTopPlayersPill.classList.toggle('hidden', !mp.roomOpen);
    el.hostTopScorePill.classList.toggle('hidden', mp.roomOpen);

    el.playersList.textContent = '';
    if (!all.length) {
      const sp = document.createElement('span'); sp.className = 'note'; sp.textContent = 'En attente des téléphones…'; el.playersList.appendChild(sp);
    } else {
      all.forEach(p => {
        const isLocked = mp.lockedOutIds.has(p.id) && !state.revealed;
        const isActive = mp.activeResponderId === p.id && !state.revealed;
        const chip = document.createElement('div');
        chip.className = 'player-chip' + (p.online ? '' : ' offline') + (isLocked ? ' locked' : '') + (isActive ? ' active' : '');
        const dot = document.createElement('span'); dot.className = 'p-swatch'; dot.style.background = p.color;
        const nm = document.createElement('strong'); nm.textContent = p.name;
        const ping = document.createElement('span'); ping.className = 'p-ping';
        ping.textContent = !p.online ? 'hors ligne' : isActive ? 'a la main' : isLocked ? 'bloqué' : (p.rttMs != null ? `~${p.rttMs} ms` : 'prêt');
        const kick = document.createElement('button'); kick.type = 'button'; kick.className = 'p-kick'; kick.textContent = '×';
        kick.title = `Retirer ${p.name}`; kick.addEventListener('click', () => kickPlayer(p.id));
        chip.append(dot, nm, ping, kick); el.playersList.appendChild(chip);
      });
    }

    const hasLb = mp.roomOpen || all.length > 0;
    el.hostLeaderboardWrap.classList.toggle('hidden', !hasLb);
    el.soloStatsGrid.classList.toggle('hidden', hasLb);
    if (hasLb) renderLeaderboardInto(el.hostLeaderboard, getSortedLeaderboard());
    checkAllLockedOut();
  }

  function renderBuzzSpotlight() {
    const activeP = mp.activeResponderId ? mp.players[mp.activeResponderId] : null;
    const activeStates = ['buzzed_answering', 'buzzed_review', 'buzzed_oral'];
    if (!activeP || !activeStates.includes(mp.roundStatus)) {
      el.buzzSpotlight.classList.add('hidden');
      return;
    }

    el.buzzSpotlight.classList.remove('hidden');
    el.buzzSpotlight.style.borderColor = activeP.color;
    el.buzzWinnerDot.style.background = activeP.color;
    el.buzzWinnerName.textContent = activeP.name;

    if (mp.roundStatus === 'buzzed_answering') {
      el.buzzKicker.textContent = 'A buzzé — saisie / dictée en cours';
      const remSec = mp.answerDeadlineTs > 0 ? Math.max(0, Math.ceil((mp.answerDeadlineTs - Date.now()) / 1000)) : 0;
      el.buzzWinnerMeta.textContent = mp.answerDeadlineTs > 0 ? `Pause • ${remSec} s restantes` : 'Pause • Délai illimité';
      el.buzzAnswerArea.classList.add('hidden');
    } else if (mp.roundStatus === 'buzzed_review') {
      el.buzzKicker.textContent = 'Réponse soumise (masquée aux autres)';
      el.buzzWinnerMeta.textContent = 'En attente de validation';
      el.buzzAnswerArea.classList.remove('hidden');

      const masked = mp.hideOnHost && !mp.hostUnmasked;
      el.buzzMaskedBanner.classList.toggle('hidden', !masked);
      el.buzzPlainArea.classList.toggle('hidden', masked);
      el.btnHideHostReveal.classList.toggle('hidden', !mp.hideOnHost);

      const isFilm = state.isDisneyFilmRound;
      el.buzzSubTitleLabel.textContent = isFilm ? 'Film' : 'Titre';
      el.buzzSubArtistWrap.classList.toggle('hidden', isFilm);
      el.buzzAutoArtistChip.classList.toggle('hidden', isFilm);

      if (mp.pendingSubmission) {
        const expectedInfo = isFilm ? (state.currentDisneyInfo || BT.Spotify.extractDisneyFilmInfo(state.currentTrack)) : null;
        el.buzzSubTitle.textContent = mp.pendingSubmission.title || '—';
        el.buzzSubArtist.textContent = mp.pendingSubmission.artist || '—';
        if (isFilm && expectedInfo) {
          el.buzzAutoTitleChip.textContent = expectedInfo.matched
            ? `Film : ${BT.statusLabel(mp.pendingSubmission.titleStatus)} (attendu : ${expectedInfo.display})`
            : 'Film non identifié auto — valide manuellement';
        } else {
          el.buzzAutoTitleChip.textContent = `${isFilm ? 'Film' : 'Titre'} : ${BT.statusLabel(mp.pendingSubmission.titleStatus)}`;
        }
        el.buzzAutoTitleChip.className = chipClass(mp.pendingSubmission.titleStatus);
        el.buzzAutoArtistChip.textContent = `Artiste : ${BT.statusLabel(mp.pendingSubmission.artistStatus)}`;
        el.buzzAutoArtistChip.className = chipClass(mp.pendingSubmission.artistStatus);
      }
    } else {
      el.buzzKicker.textContent = state.isDisneyFilmRound ? 'A la main — titre du film Disney (oral)' : 'A la main (réponse orale)';
      el.buzzWinnerMeta.textContent = 'Lecture en pause';
      el.buzzAnswerArea.classList.add('hidden');
    }

    if (state.isDisneyFilmRound) {
      const pts = state.disneyRoundPoints;
      el.btnBuzzTitle.classList.add('hidden');
      el.btnBuzzArtist.classList.add('hidden');
      el.btnBuzzPartialResume.classList.add('hidden');
      el.btnBuzzBoth.textContent = `Film exact (+${pts} pt${pts > 1 ? 's' : ''}) & révéler`;
    } else {
      el.btnBuzzTitle.classList.remove('hidden');
      el.btnBuzzArtist.classList.remove('hidden');
      el.btnBuzzBoth.textContent = 'Les deux (+2) & révéler';
      const hasT = mp.currentRound.titleWinnerIds.includes(activeP.id);
      const hasA = mp.currentRound.artistWinnerIds.includes(activeP.id);
      el.btnBuzzTitle.textContent = hasT ? 'Titre ✓ (+1)' : 'Titre (+1)';
      el.btnBuzzTitle.className = hasT ? 'btn-primary btn-small' : 'btn-secondary btn-small';
      el.btnBuzzArtist.textContent = hasA ? 'Artiste ✓ (+1)' : 'Artiste (+1)';
      el.btnBuzzArtist.className = hasA ? 'btn-primary btn-small' : 'btn-secondary btn-small';
      el.btnBuzzPartialResume.classList.toggle('hidden', !(hasT || hasA) || (hasT && hasA));
    }
    el.btnBuzzWrong.textContent = mp.wrongPenalty ? 'Mauvaise réponse (-1 pt & bloquer)' : 'Mauvaise réponse (bloquer & reprendre)';
  }

  async function openRoom(retries = 0) {
    SFX.unlock();
    if (mp.roomOpen && mp.peer) return;
    el.btnOpenRoom.disabled = true;
    setRoomBadge('Ouverture…', 'warn');
    try { await ensurePeerJsLoaded(); } catch (err) {
      setRoomBadge('Erreur PeerJS', 'err'); setStatus(err.message, 'error'); el.btnOpenRoom.disabled = false; return;
    }

    const code = generateRoomCode(5);
    const peer = new window.Peer(makeHostPeerId(code), { debug: 0, config: { iceServers: CONST.ICE_SERVERS } });

    peer.on('open', () => {
      mp.peer = peer; mp.roomCode = code; mp.roomOpen = true;
      mp.roomMode = el.roomModeSelect.value;
      mp.answerTimeSec = Number(el.answerTimeSelect.value || 30);

      const url = getRoomJoinUrl();
      el.roomCodeBig.textContent = code; el.roomJoinUrl.textContent = url;
      el.roomClosedHint.classList.add('hidden'); el.roomOpenBody.classList.remove('hidden');
      el.btnOpenRoom.classList.add('hidden'); el.btnCloseRoom.classList.remove('hidden');
      setRoomBadge(`Salle ${code}`, 'ok'); renderQrCode(url);

      if (mp.cleanupTimer) clearInterval(mp.cleanupTimer);
      mp.cleanupTimer = setInterval(() => {
        if (!mp.roomOpen) return;
        let changed = false; const now = Date.now();
        Object.values(mp.players).forEach(p => {
          if (p.online && now - p.lastSeen > 15000) { p.online = false; changed = true; }
        });
        if (changed) { renderHostPlayers(); broadcastStateSync(); }
      }, 5000);

      recomputeAllPlayerScores(); renderHostPlayers(); updateControlsUI();
      setStatus(`Salle ${code} ouverte ! Les joueurs buzzent d'abord puis écrivent/dictent en secret.`, 'ok');
    });

    peer.on('connection', conn => {
      conn.on('data', msg => handleIncomingHostMessage(conn, msg));
      conn.on('close', () => {
        if (conn.playerId && mp.players[conn.playerId]?.conn === conn) {
          mp.players[conn.playerId].online = false; renderHostPlayers(); broadcastStateSync();
        }
      });
      conn.on('error', () => {
        if (conn.playerId && mp.players[conn.playerId]?.conn === conn) {
          mp.players[conn.playerId].online = false; renderHostPlayers();
        }
      });
    });

    peer.on('disconnected', () => {
      if (mp.roomOpen && !peer.destroyed) {
        setRoomBadge('Reconnexion…', 'warn');
        setTimeout(() => { if (mp.roomOpen && peer.disconnected && !peer.destroyed) try { peer.reconnect(); } catch (_) {} }, 1500);
      }
    });

    peer.on('error', err => {
      if (err.type === 'unavailable-id' && retries < 3) { try { peer.destroy(); } catch (_) {} openRoom(retries + 1); return; }
      setRoomBadge(`Erreur (${err.type})`, 'err'); setStatus(`Erreur PeerJS : ${err.type}.`, 'error'); el.btnOpenRoom.disabled = false;
    });
  }

  async function renderQrCode(url) {
    el.qrContainer.textContent = 'QR…';
    if (!(await ensureQrLoaded())) { el.qrContainer.textContent = 'QR indisponible — copie le lien'; return; }
    el.qrContainer.textContent = '';
    try {
      new window.QRCode(el.qrContainer, {
        text: url, width: 136, height: 136, colorDark: '#0b0e13', colorLight: '#ffffff',
        correctLevel: window.QRCode.CorrectLevel.M
      });
    } catch (_) { el.qrContainer.textContent = 'Copie le lien ci-contre'; }
  }

  function handleIncomingHostMessage(conn, msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'JOIN') {
      const pid = String(msg.playerId || '').slice(0, 40) || `p_${Date.now()}`;
      const name = String(msg.name || 'Joueur').trim().slice(0, 18) || 'Joueur';
      const color = CONST.PLAYER_COLORS.includes(msg.color) ? msg.color : CONST.PLAYER_COLORS[0];
      const prev = mp.players[pid];
      if (prev?.conn && prev.conn !== conn) { try { prev.conn.close(); } catch (_) {} }
      conn.playerId = pid;
      mp.players[pid] = {
        id: pid, name, color, conn, online: true,
        rttMs: prev?.rttMs ?? null, lastSeen: Date.now(),
        score: prev?.score ?? 0, hits: prev?.hits ?? 0
      };
      recomputeAllPlayerScores();
      sendToPlayer(mp.players[pid], { type: 'JOIN_OK', playerId: pid, name, color });
      renderHostPlayers();
      sendToPlayer(mp.players[pid], buildStatePayloadFor(pid));
      broadcastStateSync();
      return;
    }

    const pid = conn.playerId, player = pid ? mp.players[pid] : null;
    if (!player) return;
    player.lastSeen = Date.now(); player.online = true;

    if (msg.type === 'REQUEST_SYNC') { sendToPlayer(player, buildStatePayloadFor(pid)); return; }
    if (msg.type === 'PING') {
      if (Number.isFinite(msg.lastRtt)) player.rttMs = Math.max(1, Math.min(9999, Math.round(msg.lastRtt)));
      sendToPlayer(player, { type: 'PONG', clientTs: msg.clientTs, hostTs: Date.now() });
      renderHostPlayers();
      return;
    }
    if (msg.type === 'LEAVE') {
      player.online = false; try { conn.close(); } catch (_) {} renderHostPlayers(); broadcastStateSync(); return;
    }
    if (msg.type === 'BUZZ') { processIncomingBuzz(player, msg.roundId); return; }
    if (msg.type === 'PASS_TURN') {
      if (msg.roundId === mp.roundId && mp.activeResponderId === pid && mp.roundStatus === 'buzzed_answering') {
        rejectCurrentResponder(false, `${player.name} a passé.`);
      }
      return;
    }
    if (msg.type === 'SUBMIT_ANSWER') {
      processSubmittedAnswer(player, msg);
    }
  }

  function processIncomingBuzz(player, roundId) {
    if (roundId !== mp.roundId || !state.currentTrack || state.revealed) return;
    if (mp.activeResponderId) return; // Quelqu'un d'autre a déjà la main !
    if (mp.lockedOutIds.has(player.id)) return; // Déjà éliminé sur cette manche !
    if (mp.roundStatus === 'idle' || mp.roundStatus === 'paused') return;
    if (state.roundFinished && !mp.allowBuzzAfterEnd) return;

    clearAutoActionTimer();
    const now = performance.now();
    state.lastStatePosition = getEstimatedPositionMs();
    state.lastStateTimestamp = now;
    state.isPlaying = false;
    mp.buzzHold = true;
    mp.activeResponderId = player.id;
    mp.pendingSubmission = null;
    mp.hostUnmasked = false;

    if (mp.roomMode === 'buzzer_then_write') {
      mp.roundStatus = 'buzzed_answering';
      mp.answerDeadlineTs = mp.answerTimeSec > 0 ? Date.now() + mp.answerTimeSec * 1000 : 0;
      setStatus(`BUZZ ! ${player.name} a la main et saisit sa réponse (autres joueurs bloqués).`, 'ok');
    } else {
      mp.roundStatus = 'buzzed_oral';
      mp.answerDeadlineTs = 0;
      setStatus(`BUZZ ! ${player.name} a la main à l'oral.`, 'ok');
    }

    if (state.player) state.player.pause().catch(() => {});
    SFX.buzz();
    sendToPlayer(player, { type: 'BUZZ_WIN', deadlineTs: mp.answerDeadlineTs });
    renderBuzzSpotlight(); renderHostPlayers(); updateControlsUI(); broadcastStateSync();
  }

  function processSubmittedAnswer(player, msg) {
    if (msg.roundId !== mp.roundId || !state.currentTrack || state.revealed) return;
    if (mp.roundStatus !== 'buzzed_answering' || mp.activeResponderId !== player.id) return;

    const clean = arr => Array.isArray(arr) ? arr.map(x => String(x || '').trim().slice(0, 80)).filter(Boolean).slice(0, 5) : [];
    const title = String(msg.title || '').trim().slice(0, 80);
    const artist = String(msg.artist || '').trim().slice(0, 80);
    if (!title && !artist) return;

    const titleAlts = clean(msg.titleAlts).length ? clean(msg.titleAlts) : (title ? [title] : []);
    const artistAlts = clean(msg.artistAlts).length ? clean(msg.artistAlts) : (artist ? [artist] : []);

    // Mode Disney : seul le titre du film compte (FR ou EN accepté)
    if (state.isDisneyFilmRound) {
      const filmInfo = state.currentDisneyInfo || BT.Spotify.extractDisneyFilmInfo(state.currentTrack);
      const fs = BT.Spotify.evaluateDisneyFilm(title, titleAlts, filmInfo);
      const fOk = fs === 'exact' || fs === 'close';
      const pts = state.disneyRoundPoints;

      mp.answerDeadlineTs = 0;
      mp.pendingSubmission = { playerId: player.id, name: player.name, color: player.color, title, artist: '', titleStatus: fs, artistStatus: 'skip', isDisneyFilm: true, ts: Date.now() };
      mp.roundStatus = 'buzzed_review';
      mp.hostUnmasked = !mp.hideOnHost;

      renderBuzzSpotlight(); renderHostPlayers(); broadcastStateSync();
      setStatus(`${player.name} a proposé un film — arbitrage en cours (masqué aux autres joueurs).`, 'ok');

      if (mp.autoJudge && filmInfo.matched) {
        if (fOk) {
          if (!mp.currentRound.filmWinnerIds.includes(player.id)) mp.currentRound.filmWinnerIds.push(player.id);
          SFX.win();
          sendToPlayer(player, { type: 'NOTICE', text: `Bravo ! Bon film (+${pts} pt${pts > 1 ? 's' : ''}) !`, kind: 'ok' });
          mp.attempts.push({ name: player.name, color: player.color, title, artist: '', isDisneyFilm: true, outcome: `Bon film (+${pts} pt${pts > 1 ? 's' : ''})` });
          revealCurrentTrack(false);
        } else {
          mp.autoActionTimer = setTimeout(() => {
            rejectCurrentResponder(true, `${player.name} : mauvais film (auto).`);
          }, 900);
        }
      }
      return;
    }

    const ts = evalBest(title, titleAlts, c => evaluateSingle(c, state.currentTrack.name, true));
    const as = evalBest(artist, artistAlts, c => evaluateArtists(c, state.currentTrack.artists));
    const tOk = ts === 'exact' || ts === 'close';
    const aOk = as === 'exact' || as === 'close';

    mp.answerDeadlineTs = 0;
    mp.pendingSubmission = { playerId: player.id, name: player.name, color: player.color, title, artist, titleStatus: ts, artistStatus: as, isDisneyFilm: false, ts: Date.now() };
    mp.roundStatus = 'buzzed_review';
    mp.hostUnmasked = !mp.hideOnHost;

    // Pré-sélectionne les toggles selon l'analyse auto (l'hôte peut toujours corriger)
    if (tOk && !mp.currentRound.titleWinnerIds.includes(player.id)) mp.currentRound.titleWinnerIds.push(player.id);
    if (aOk && !mp.currentRound.artistWinnerIds.includes(player.id)) mp.currentRound.artistWinnerIds.push(player.id);
    recomputeAllPlayerScores();

    renderBuzzSpotlight(); renderHostPlayers(); broadcastStateSync();
    setStatus(`${player.name} a envoyé sa réponse — arbitrage en cours (masquée aux autres joueurs).`, 'ok');

    // Arbitrage automatique optionnel pour les 2/2 nets et les 0/2 nets
    if (mp.autoJudge) {
      if (tOk && aOk) {
        SFX.win();
        sendToPlayer(player, { type: 'NOTICE', text: 'Bravo ! Titre et artiste corrects (+2 pts) !', kind: 'ok' });
        mp.attempts.push({ name: player.name, color: player.color, title, artist, outcome: 'Bonne réponse (+2 pts)' });
        revealCurrentTrack(false);
      } else if (!tOk && !aOk) {
        mp.autoActionTimer = setTimeout(() => {
          rejectCurrentResponder(true, `${player.name} : mauvaise réponse (auto).`);
        }, 900);
      }
    }
  }

  function awardBuzz(kind) {
    const pid = mp.activeResponderId;
    if (!pid) return;
    clearAutoActionTimer();
    const p = mp.players[pid];
    const toggle = arr => { const i = arr.indexOf(pid); if (i >= 0) arr.splice(i, 1); else arr.push(pid); };

    if (kind === 'title') { toggle(mp.currentRound.titleWinnerIds); SFX.win(); }
    else if (kind === 'artist') { toggle(mp.currentRound.artistWinnerIds); SFX.win(); }
    else if (kind === 'both') {
      if (state.isDisneyFilmRound) {
        const pts = state.disneyRoundPoints;
        if (!mp.currentRound.filmWinnerIds.includes(pid)) mp.currentRound.filmWinnerIds.push(pid);
        if (mp.pendingSubmission) {
          mp.attempts.push({ name: p?.name || 'Joueur', color: p?.color || '#1db954', title: mp.pendingSubmission.title, artist: '', isDisneyFilm: true, outcome: `Bon film (+${pts} pt${pts > 1 ? 's' : ''})` });
        }
        SFX.win(); recomputeAllPlayerScores(); renderHostPlayers(); revealCurrentTrack(false);
        return;
      }
      if (!mp.currentRound.titleWinnerIds.includes(pid)) mp.currentRound.titleWinnerIds.push(pid);
      if (!mp.currentRound.artistWinnerIds.includes(pid)) mp.currentRound.artistWinnerIds.push(pid);
      if (mp.pendingSubmission) {
        mp.attempts.push({ name: p?.name || 'Joueur', color: p?.color || '#1db954', title: mp.pendingSubmission.title, artist: mp.pendingSubmission.artist, outcome: 'Validée (+2 pts)' });
      }
      SFX.win(); recomputeAllPlayerScores(); renderHostPlayers(); revealCurrentTrack(false);
      return;
    }

    recomputeAllPlayerScores(); renderBuzzSpotlight(); renderHostPlayers(); broadcastStateSync();
  }

  async function acceptPartialAndResume() {
    const pid = mp.activeResponderId;
    if (!pid) return;
    clearAutoActionTimer();
    const p = mp.players[pid];
    const pts = (mp.currentRound.titleWinnerIds.includes(pid) ? 1 : 0) + (mp.currentRound.artistWinnerIds.includes(pid) ? 1 : 0);
    if (mp.pendingSubmission) {
      mp.attempts.push({ name: p?.name || 'Joueur', color: p?.color || '#1db954', title: mp.pendingSubmission.title, artist: mp.pendingSubmission.artist, outcome: `Partielle (+${pts} pt)` });
    }
    mp.lockedOutIds.add(pid);
    sendToPlayer(p, { type: 'NOTICE', text: `+${pts} pt enregistré — bloqué pour la suite de la manche.`, kind: 'ok' });
    broadcastRoomNotice(`${p?.name || 'Un joueur'} a marqué +${pts} pt ! La manche continue — buzzers réouverts.`, 'warn', pid);
    await resumeAfterBuzz(`${p?.name || 'Joueur'} a marqué +${pts} pt — reprise pour les autres joueurs !`);
  }

  async function rejectCurrentResponder(applyPenaltyIfEnabled = true, statusMsg = '') {
    const pid = mp.activeResponderId;
    if (!pid) return;
    clearAutoActionTimer();
    const p = mp.players[pid];

    // Retire d'éventuels points pré-cochés auto pour cette tentative rejetée
    mp.currentRound.titleWinnerIds = mp.currentRound.titleWinnerIds.filter(id => id !== pid);
    mp.currentRound.artistWinnerIds = mp.currentRound.artistWinnerIds.filter(id => id !== pid);
    mp.currentRound.filmWinnerIds = mp.currentRound.filmWinnerIds.filter(id => id !== pid);

    if (mp.pendingSubmission) {
      mp.attempts.push({
        name: p?.name || 'Joueur', color: p?.color || '#ef4444',
        title: mp.pendingSubmission.title, artist: mp.pendingSubmission.artist,
        isDisneyFilm: Boolean(mp.pendingSubmission.isDisneyFilm),
        outcome: mp.pendingSubmission.isDisneyFilm ? 'Mauvais film (masqué)' : 'Mauvaise réponse (masquée)'
      });
    } else if (mp.roomMode === 'buzzer_then_write' || mp.roomMode === 'buzzer_oral') {
      mp.attempts.push({ name: p?.name || 'Joueur', color: p?.color || '#ef4444', title: '—', artist: '—', outcome: statusMsg || 'Passé / Temps écoulé' });
    }

    if (applyPenaltyIfEnabled && mp.wrongPenalty) {
      mp.currentRound.penalties[pid] = (mp.currentRound.penalties[pid] || 0) + 1;
    }

    // Élimine définitivement ce joueur pour la manche en cours
    mp.lockedOutIds.add(pid);
    SFX.wrong();

    const privText = (applyPenaltyIfEnabled && mp.wrongPenalty)
      ? 'Mauvaise réponse (-1 pt) — tu ne peux plus essayer sur ce morceau.'
      : 'Mauvaise réponse — tu ne peux plus essayer sur ce morceau.';
    sendToPlayer(p, { type: 'NOTICE', text: privText, kind: 'error' });

    // IMPORTANT : Les autres joueurs ne voient NI la réponse saisie, NI le titre réel !
    broadcastRoomNotice('Mauvaise réponse ! Buzzers réouverts — à vous de jouer !', 'warn', pid);

    recomputeAllPlayerScores();
    await resumeAfterBuzz(statusMsg || `Mauvaise réponse de ${p?.name || 'joueur'} (masquée & bloqué) — reprise !`);
  }

  async function resumeAfterBuzz(message = 'Reprise — buzzers réouverts !') {
    clearAutoActionTimer();
    mp.activeResponderId = null;
    mp.pendingSubmission = null;
    mp.answerDeadlineTs = 0;
    mp.buzzHold = false;
    mp.hostUnmasked = false;

    if (state.roundFinished) {
      mp.roundStatus = 'ended';
      setStatus(message + ' (Extrait déjà terminé.)');
    } else {
      mp.roundStatus = 'playing';
      state.lastStateTimestamp = performance.now();
      state.isPlaying = true;
      if (state.player) {
        try {
          if (state.hasStartedAudio) await state.player.resume();
          else await playTrackAtStart();
        } catch (_) {}
      }
      setStatus(message, 'ok');
    }

    renderBuzzSpotlight(); renderHostPlayers(); updateControlsUI(); broadcastStateSync();
  }

  async function cancelBuzzWithoutLockout() {
    const pid = mp.activeResponderId;
    if (!pid) return;
    mp.currentRound.titleWinnerIds = mp.currentRound.titleWinnerIds.filter(id => id !== pid);
    mp.currentRound.artistWinnerIds = mp.currentRound.artistWinnerIds.filter(id => id !== pid);
    mp.currentRound.filmWinnerIds = mp.currentRound.filmWinnerIds.filter(id => id !== pid);
    recomputeAllPlayerScores();
    await resumeAfterBuzz('Buzz annulé — lecture reprise.');
  }

  function kickPlayer(pid) {
    const p = mp.players[pid]; if (!p) return;
    sendToPlayer(p, { type: 'KICKED' });
    if (p.conn) { try { p.conn.close(); } catch (_) {} }
    delete mp.players[pid];
    mp.lockedOutIds.delete(pid);
    if (mp.activeResponderId === pid) resumeAfterBuzz('Le joueur actif a été retiré — reprise.');
    else { recomputeAllPlayerScores(); renderBuzzSpotlight(); renderHostPlayers(); broadcastStateSync(); }
  }

  function closeRoom() {
    if (mp.cleanupTimer) { clearInterval(mp.cleanupTimer); mp.cleanupTimer = null; }
    clearAutoActionTimer();
    Object.values(mp.players).forEach(p => {
      sendToPlayer(p, { type: 'ROOM_CLOSED' });
      if (p.conn) { try { p.conn.close(); } catch (_) {} }
    });
    if (mp.peer) { try { mp.peer.destroy(); } catch (_) {} mp.peer = null; }
    Object.assign(mp, {
      roomOpen: false, roomCode: '', players: {}, activeResponderId: null,
      pendingSubmission: null, lockedOutIds: new Set(), attempts: [], buzzHold: false, answerDeadlineTs: 0
    });
    if (mp.roundStatus.startsWith('buzzed')) mp.roundStatus = state.roundFinished ? 'ended' : 'playing';
    el.roomOpenBody.classList.add('hidden'); el.roomClosedHint.classList.remove('hidden');
    el.btnOpenRoom.classList.remove('hidden'); el.btnOpenRoom.disabled = false; el.btnCloseRoom.classList.add('hidden');
    el.buzzSpotlight.classList.add('hidden'); el.allLockedBanner.classList.add('hidden');
    setRoomBadge('Fermée (mode solo)'); renderHostPlayers(); updateControlsUI();
  }

  // ============================================================
  // Lecture, décompte synchronisé & révélation
  // ============================================================
  const startTimer = () => { stopTimer(); state.timerId = setInterval(tickTimer, 100); };
  const stopTimer = () => { if (state.timerId) { clearInterval(state.timerId); state.timerId = null; } };

  function getEstimatedPositionMs() {
    if (!state.hasStartedAudio) return state.startPositionMs;
    return (state.isPlaying && !mp.buzzHold)
      ? state.lastStatePosition + (performance.now() - state.lastStateTimestamp)
      : state.lastStatePosition;
  }

  function tickTimer() {
    // Vérifie le délai de réponse après buzz
    if (mp.roomOpen && mp.roundStatus === 'buzzed_answering' && mp.answerDeadlineTs > 0) {
      const remAns = Math.max(0, Math.ceil((mp.answerDeadlineTs - Date.now()) / 1000));
      el.buzzWinnerMeta.textContent = `Pause • ${remAns} s restantes`;
      if (Date.now() >= mp.answerDeadlineTs) {
        rejectCurrentResponder(true, "Temps écoulé pour écrire — joueur bloqué, reprise !");
        return;
      }
    }

    if (!state.currentTrack || state.roundFinished) return;
    const elapsed = Math.max(0, getEstimatedPositionMs() - state.startPositionMs);
    const rem = Math.max(0, state.snippetDurationMs - elapsed);
    el.timerDisplay.textContent = formatTime(rem, true);
    el.progressFill.style.width = `${state.snippetDurationMs > 0 ? Math.min(100, (elapsed / state.snippetDurationMs) * 100).toFixed(1) : 0}%`;

    const sec = Math.ceil(rem / 1000);
    if (mp.tickSfx && state.isPlaying && !mp.buzzHold && sec <= 5 && sec >= 1 && sec !== state.lastTickSec) {
      state.lastTickSec = sec; SFX.tick();
    }
    if (mp.roomOpen && !state.revealed && performance.now() - state.lastSyncPush > 1500) {
      broadcastStateSync();
    }
    if (state.hasStartedAudio && state.isPlaying && !mp.buzzHold && rem <= 0) finishSnippet();
  }

  function handlePlayerStateChanged(pState) {
    if (!pState || !state.currentTrack || pState.track_window?.current_track?.id !== state.currentTrack.id) return;
    if (mp.buzzHold && !pState.paused) { state.player.pause().catch(() => {}); return; }
    const pos = pState.position, paused = pState.paused;
    if (paused && pos === 0 && state.hasEnteredWindow && !state.roundFinished && state.isPlaying && !mp.buzzHold) {
      finishSnippet(); return;
    }
    const inWin = state.mode === 'end30' ? pos >= Math.max(0, state.startPositionMs - 2500) : true;
    if (inWin) { state.hasEnteredWindow = true; state.lastStatePosition = pos; state.lastStateTimestamp = performance.now(); }
    else if (!paused) { state.lastStatePosition = state.startPositionMs; state.lastStateTimestamp = performance.now(); }
    if (!paused && inWin && !state.roundFinished) state.hasStartedAudio = true;
    state.isPlaying = !paused;
    if (!mp.buzzHold && !state.revealed && !state.roundFinished) {
      const nx = paused ? (state.hasStartedAudio ? 'paused' : 'playing') : 'playing';
      if (mp.roundStatus !== nx) { mp.roundStatus = nx; broadcastStateSync(); }
    }
    updateControlsUI(); tickTimer();
  }

  function finishSnippet() {
    if (state.roundFinished) return;
    state.roundFinished = true; state.isPlaying = false; stopTimer();
    el.timerDisplay.textContent = '00:00'; el.progressFill.style.width = '100%';
    if (!state.revealed && !mp.activeResponderId) mp.roundStatus = 'ended';
    setStatus(state.revealed ? 'Extrait terminé.' : (mp.roomOpen ? 'Temps écoulé ! Les buzzers restent actifs si autorisé, ou clique sur Révéler.' : 'Temps écoulé ! Valide ou révèle.'));
    if (state.player) state.player.pause().catch(() => {});
    updateControlsUI(); broadcastStateSync();
  }

  async function playTrackAtStart(retried = false) {
    const res = await BT.Spotify.apiFetch(`https://api.spotify.com/v1/me/player/play?device_id=${encodeURIComponent(state.deviceId)}`, {
      method: 'PUT', body: JSON.stringify({ uris: [state.currentTrack.uri], position_ms: state.startPositionMs })
    });
    if (res.status === 404 && !retried) { await new Promise(r => setTimeout(r, 700)); return playTrackAtStart(true); }
    if (!res.ok && res.status !== 204) {
      const d = await res.json().catch(() => ({}));
      throw new Error(`Lecture impossible : ${d?.error?.message || 'HTTP ' + res.status}`);
    }
  }

  function updateControlsUI() {
    const hasTrack = Boolean(state.currentTrack);
    const canSolo = hasTrack && !state.revealed && !mp.roomOpen;
    el.guessForm.classList.toggle('hidden', mp.roomOpen);
    el.guessTitle.disabled = !canSolo; el.guessArtist.disabled = !canSolo;
    el.btnVerify.disabled = !canSolo; el.btnRevealOnlyHost.disabled = !canSolo;
    el.guessForm.querySelectorAll('.btn-mic').forEach(b => { b.disabled = !canSolo; });
    el.btnPauseResume.disabled = !hasTrack || state.roundFinished || mp.buzzHold;
    el.btnPauseResume.textContent = state.isPlaying ? 'Pause' : 'Reprendre';
    el.btnReplay.disabled = !hasTrack; el.btnRevealTop.disabled = !hasTrack || state.revealed;
    el.btnNextTrack.disabled = !state.deviceId; el.btnRevealNext.disabled = !state.deviceId;
    el.eqAnim.classList.toggle('hidden', !state.isPlaying);
  }

  function resetMysteryUI() {
    el.coverImg.classList.add('hidden'); el.coverImg.removeAttribute('src');
    el.coverPlaceholder.classList.remove('hidden'); el.coverBox.classList.add('mystery-active');
    el.revealPanel.classList.add('hidden'); el.buzzSpotlight.classList.add('hidden');
    el.allLockedBanner.classList.add('hidden');
    el.guessTitle.value = ''; el.guessArtist.value = '';
    clearVoiceAlts(['guessTitle', 'guessArtist']); setVoiceMsg('solo', '');
    el.timerDisplay.textContent = formatTime(state.snippetDurationMs, true); el.progressFill.style.width = '0%';
    el.modePill.textContent = modeLabel(state.mode);
    el.criteriaHintPill.textContent = state.activeRangeLabel; el.criteriaHintPill.classList.remove('hidden');
    el.roundLabel.textContent = `Manche #${state.history.length + 1}`;
  }

  async function startRandomRound() {
    SFX.unlock(); stopActiveVoice(); clearAutoActionTimer();
    if (!state.deviceId) { setStatus('Lecteur Spotify non prêt.', 'error'); return; }
    if (state.player?.activateElement) { try { await state.player.activateElement(); } catch (_) {} }

    const curY = new Date().getFullYear();
    let sy = Number(el.startYear.value), ey = Number(el.endYear.value);
    if (!Number.isInteger(sy) || !Number.isInteger(ey) || sy < 1900 || ey > curY) {
      setStatus(`Entre des années valides entre 1900 et ${curY}.`, 'error'); return;
    }
    if (sy > ey) { [sy, ey] = [ey, sy]; el.startYear.value = String(sy); el.endYear.value = String(ey); }

    const mode = getSelectedMode();
    el.btnFindPlay.disabled = true; el.btnNextTrack.disabled = true; el.btnRevealNext.disabled = true;
    stopTimer();

    try {
      const selectedPlaylistId = el.playlistSelect.value;
      const effectiveTargetMode = selectedPlaylistId
        ? (el.playlistTargetSelect.value || 'standard')
        : (isDisneyFilmSelected() ? 'disney_film' : 'standard');
      const isSingleTarget = effectiveTargetMode !== 'standard';
      let result;
      if (selectedPlaylistId) {
        const plObj = state.playlists.find(p => p.id === selectedPlaylistId);
        const plTrack = await BT.Spotify.fetchPlaylistCandidates(selectedPlaylistId, {
          mode,
          excludeNoise: el.excludeNoise.checked,
          startYear: sy,
          isDisney: effectiveTargetMode === 'disney_film',
          playedIds: state.playedIds,
          blockedArtists: state.blockedArtists,
          onStatus: msg => setStatus(msg)
        });
        result = {
          track: plTrack,
          widened: false,
          label: plObj ? `Playlist : ${plObj.name}` : 'Playlist',
          disneyInfo: plTrack && isSingleTarget ? BT.Spotify.extractTargetInfo(plTrack, effectiveTargetMode) : null
        };
      } else {
        result = await BT.Spotify.findRandomTrack({
          startYear: sy, endYear: ey,
          genre: el.genreSelect.value,
          origin: el.originSelect.value,
          mode,
          strategy: el.poolStrategy.value,
          excludeNoise: el.excludeNoise.checked,
          playedIds: state.playedIds,
          blockedArtists: state.blockedArtists,
          disneyFilmMode: effectiveTargetMode === 'disney_film',
          onStatus: msg => setStatus(msg)
        });
      }
      if (!result.track) {
        setStatus("Aucun morceau trouvé avec ces filtres. Élargis la plage d'années ou passe l'origine sur « Toutes ».", 'error');
        return;
      }

      const track = result.track;
      state.playedIds.add(track.id); state.currentTrack = track; state.mode = mode;
      state.roundTargetMode = effectiveTargetMode;
      state.isDisneyFilmRound = isSingleTarget;
      state.disneyRoundPoints = isSingleTarget ? Number(el.disneyPointsSelect.value || 1) : 1;
      state.currentDisneyInfo = isSingleTarget
        ? (result.disneyInfo || BT.Spotify.extractTargetInfo(track, effectiveTargetMode))
        : null;
      state.activeRangeLabel = result.label;
      if (mode === 'start30') { state.startPositionMs = 0; state.snippetDurationMs = Math.min(30000, track.duration_ms); }
      else if (mode === 'end30') { state.startPositionMs = Math.max(0, track.duration_ms - 30000); state.snippetDurationMs = Math.min(30000, track.duration_ms); }
      else { state.startPositionMs = 0; state.snippetDurationMs = track.duration_ms; }

      Object.assign(state, {
        isPlaying: false, hasStartedAudio: false, hasEnteredWindow: false, roundFinished: false,
        revealed: false, lastTickSec: -1, lastStatePosition: state.startPositionMs, lastStateTimestamp: performance.now()
      });
      Object.assign(mp, {
        roundId: mp.roundId + 1, roundStatus: 'playing', activeResponderId: null, answerDeadlineTs: 0,
        pendingSubmission: null, lockedOutIds: new Set(), attempts: [], buzzHold: false, hostUnmasked: false,
        currentRound: { titleWinnerIds: [], artistWinnerIds: [], filmWinnerIds: [], penalties: {} }
      });

      recomputeAllPlayerScores(); resetMysteryUI(); updateDisneyFilterUI(); renderHostPlayers(); updateControlsUI(); broadcastStateSync();
      setStatus('Démarrage de la lecture…');
      await playTrackAtStart();
      startTimer(); broadcastStateSync();
      setStatus(
        mp.roomOpen
          ? (state.isDisneyFilmRound ? 'Écoute en cours — buzze pour donner le titre du film Disney !' : 'Écoute en cours — buzzers armés !')
          : (state.isDisneyFilmRound ? 'Écoute en cours — écris ou dicte juste le titre du film Disney (FR ou EN) !' : "Écoute en cours — trouve le titre et l'artiste !"),
        'ok'
      );
      if (!mp.roomOpen) el.guessTitle.focus();
    } catch (err) { setStatus(err.message, 'error'); }
    finally { el.btnFindPlay.disabled = !state.deviceId; updateControlsUI(); }
  }

  async function togglePauseResume() {
    if (!state.player || !state.currentTrack || state.roundFinished || mp.buzzHold) return;
    try { if (state.player.activateElement) await state.player.activateElement(); await state.player.togglePlay(); }
    catch (err) { setStatus(`Erreur pause/reprise : ${err.message}`, 'error'); }
  }

  async function replaySnippet() {
    if (!state.currentTrack || !state.deviceId) return;
    clearAutoActionTimer();
    try {
      if (state.player?.activateElement) await state.player.activateElement();
      Object.assign(state, {
        roundFinished: false, hasStartedAudio: false, hasEnteredWindow: false, lastTickSec: -1,
        lastStatePosition: state.startPositionMs, lastStateTimestamp: performance.now()
      });
      mp.buzzHold = false; mp.activeResponderId = null; mp.pendingSubmission = null; mp.answerDeadlineTs = 0;
      if (!state.revealed) mp.roundStatus = 'playing';
      renderBuzzSpotlight(); el.timerDisplay.textContent = formatTime(state.snippetDurationMs, true); el.progressFill.style.width = '0%';
      startTimer(); await playTrackAtStart(); setStatus('Extrait relancé.', 'ok'); updateControlsUI(); broadcastStateSync();
    } catch (err) { setStatus(err.message, 'error'); }
  }

  function revealCurrentTrack(withSoloGuess) {
    const track = state.currentTrack; if (!track || state.revealed) return;
    stopActiveVoice(); clearAutoActionTimer();
    state.revealed = true; mp.buzzHold = false; mp.activeResponderId = null; mp.pendingSubmission = null; mp.answerDeadlineTs = 0; mp.roundStatus = 'revealed';
    el.buzzSpotlight.classList.add('hidden'); el.allLockedBanner.classList.add('hidden');

    const artistsText = (track.artists || []).map(a => a.name).join(', ') || 'Artiste inconnu';
    const albumName = track.album?.name || 'Album inconnu', releaseDate = track.album?.release_date || 'Date inconnue';
    const coverUrl = track.album?.images?.[0]?.url || '';
    const isFilmMode = Boolean(state.isDisneyFilmRound);
    const filmInfo = isFilmMode ? (state.currentDisneyInfo || BT.Spotify.extractDisneyFilmInfo(track)) : null;
    const entry = {
      id: track.id, title: track.name || 'Titre inconnu', artist: artistsText, albumName, releaseDate,
      durationMs: track.duration_ms, year: /^\d{4}/.test(releaseDate) ? releaseDate.slice(0, 4) : '',
      mode: state.mode, coverUrl, spotifyUrl: track.external_urls?.spotify || '',
      isMulti: mp.roomOpen,
      isDisneyFilmMode: isFilmMode,
      disneyFilmLabel: filmInfo ? filmInfo.display : '',
      filmPts: isFilmMode ? Number(state.disneyRoundPoints || 1) : 1,
      maxPts: isFilmMode ? Number(state.disneyRoundPoints || 1) : 2,
      titleWinnerIds: [], artistWinnerIds: [], filmWinnerIds: [], penalties: {},
      attempts: [...mp.attempts], titleStatus: 'skip', artistStatus: 'skip', titlePt: 0, artistPt: 0
    };

    if (entry.isMulti) {
      entry.titleWinnerIds = [...mp.currentRound.titleWinnerIds];
      entry.artistWinnerIds = [...mp.currentRound.artistWinnerIds];
      entry.filmWinnerIds = [...mp.currentRound.filmWinnerIds];
      entry.penalties = { ...mp.currentRound.penalties };
    } else if (isFilmMode) {
      const gf = withSoloGuess ? el.guessTitle.value.trim() : '';
      entry.titleStatus = withSoloGuess ? BT.Spotify.evaluateTargetAnswer(gf, BT.fieldAlts.guessTitle, filmInfo, state.roundTargetMode) : 'skip';
      entry.titlePt = (entry.titleStatus === 'exact' || entry.titleStatus === 'close') ? 1 : 0;
      entry.artistStatus = 'skip';
      entry.artistPt = 0;
    } else {
      const gt = withSoloGuess ? el.guessTitle.value.trim() : '', ga = withSoloGuess ? el.guessArtist.value.trim() : '';
      entry.titleStatus = withSoloGuess ? evalBest(gt, BT.fieldAlts.guessTitle, c => evaluateSingle(c, track.name, true)) : 'skip';
      entry.artistStatus = withSoloGuess ? evalBest(ga, BT.fieldAlts.guessArtist, c => evaluateArtists(c, track.artists)) : 'skip';
      entry.titlePt = (entry.titleStatus === 'exact' || entry.titleStatus === 'close') ? 1 : 0;
      entry.artistPt = (entry.artistStatus === 'exact' || entry.artistStatus === 'close') ? 1 : 0;
    }

    mp.currentRound = { titleWinnerIds: [], artistWinnerIds: [], filmWinnerIds: [], penalties: {} };
    mp.attempts = [];
    state.history.unshift(entry);

    el.coverBox.classList.remove('mystery-active');
    if (coverUrl) { el.coverImg.src = coverUrl; el.coverImg.classList.remove('hidden'); el.coverPlaceholder.classList.add('hidden'); }
    el.revealFilmLine.textContent = entry.isDisneyFilmMode ? `🎬 ${getTargetModeLabel(state.roundTargetMode)} : ${entry.disneyFilmLabel}` : '';
    el.revealFilmLine.classList.toggle('hidden', !entry.isDisneyFilmMode);
    el.revealTitle.textContent = entry.title; el.revealArtist.textContent = entry.artist;
    el.revealAlbum.textContent = `${albumName} • Sortie : ${releaseDate} • Durée : ${formatTime(track.duration_ms)}`;
    if (entry.spotifyUrl) { el.revealLink.href = entry.spotifyUrl; el.revealLink.classList.remove('hidden'); } else el.revealLink.classList.add('hidden');
    el.btnBlockArtist.textContent = '🚫 Exclure cet artiste'; el.btnBlockArtist.disabled = false;
    updateSavePlaylistButtonUI();

    recomputeAllPlayerScores(); renderRevealPanel(entry); el.revealPanel.classList.remove('hidden');
    renderHostPlayers(); refreshStatsAndHistory(); updateControlsUI(); updateDisneyFilterUI(); broadcastStateSync();
  }

  function renderRevealPanel(entry) {
    const solo = !entry.isMulti;
    el.soloChips.classList.toggle('hidden', !solo);
    el.soloScoreToggles.classList.toggle('hidden', !solo);
    el.multiBuzzerGrading.classList.toggle('hidden', solo);
    el.multiAttemptsWrap.classList.toggle('hidden', solo || !entry.attempts?.length);

    if (solo) {
      if (entry.isDisneyFilmMode) {
        const fp = Number(entry.filmPts || 1);
        const won = entry.titlePt === 1;
        el.verdictTitleChip.textContent = `Film : ${won ? '✓ ' : ''}${statusLabel(entry.titleStatus)}`;
        el.verdictTitleChip.className = chipClass(entry.titleStatus);
        el.verdictArtistChip.classList.add('hidden');
        el.btnToggleArtistPt.classList.add('hidden');
        el.revealVerdict.textContent = won
          ? `Film trouvé ! (+${fp} pt${fp > 1 ? 's' : ''})`
          : (entry.titleStatus === 'skip' ? 'Réponse révélée' : 'Film manqué (+0 pt)');
        el.revealVerdict.className = 'verdict-banner ' + (won ? 'win' : (entry.titleStatus === 'skip' ? 'neutral' : 'miss'));
        el.btnToggleTitlePt.classList.toggle('active', won);
        el.btnToggleTitlePt.textContent = won ? `Film ✓ (+${fp})` : `Film +${fp}`;
        return;
      }
      el.verdictArtistChip.classList.remove('hidden');
      el.btnToggleArtistPt.classList.remove('hidden');
      const pts = entry.titlePt + entry.artistPt;
      el.verdictTitleChip.textContent = `Titre : ${entry.titlePt ? '✓ ' : ''}${statusLabel(entry.titleStatus)}`;
      el.verdictTitleChip.className = chipClass(entry.titleStatus);
      el.verdictArtistChip.textContent = `Artiste : ${entry.artistPt ? '✓ ' : ''}${statusLabel(entry.artistStatus)}`;
      el.verdictArtistChip.className = chipClass(entry.artistStatus);
      el.revealVerdict.textContent = pts === 2 ? 'Carton plein ! (+2 pts)' : pts === 1 ? 'Moitié trouvé ! (+1 pt)' : (entry.titleStatus === 'skip' && entry.artistStatus === 'skip' ? 'Réponse révélée' : 'Manqué (+0 pt)');
      el.revealVerdict.className = 'verdict-banner ' + (pts === 2 ? 'win' : pts === 1 ? 'partial' : (entry.titleStatus === 'skip' && entry.artistStatus === 'skip' ? 'neutral' : 'miss'));
      el.btnToggleTitlePt.classList.toggle('active', entry.titlePt === 1); el.btnToggleTitlePt.textContent = entry.titlePt ? 'Titre ✓ (+1)' : 'Titre +1';
      el.btnToggleArtistPt.classList.toggle('active', entry.artistPt === 1); el.btnToggleArtistPt.textContent = entry.artistPt ? 'Artiste ✓ (+1)' : 'Artiste +1';
      return;
    }

    el.revealVerdict.className = 'verdict-banner neutral';
    el.revealVerdict.textContent = entry.isDisneyFilmMode ? 'Film révélé — ajuste le gagnant si besoin :' : 'Réponse révélée — ajuste les points si besoin :';

    if (entry.attempts?.length) {
      el.multiAttemptsTable.textContent = '';
      entry.attempts.forEach(a => {
        const tr = document.createElement('tr');
        const tdN = document.createElement('td');
        const wrap = document.createElement('div'); wrap.style.cssText = 'display:flex;align-items:center;gap:6px;font-weight:700;';
        const d = document.createElement('span'); d.className = 'p-swatch'; d.style.background = a.color;
        wrap.append(d, document.createTextNode(a.name)); tdN.appendChild(wrap);
        const tdP = document.createElement('td'); tdP.style.color = 'var(--muted)';
        tdP.textContent = (entry.isDisneyFilmMode || a.isDisneyFilm) ? (a.title || '—') : `${a.title || '—'} / ${a.artist || '—'}`;
        const tdO = document.createElement('td'); tdO.textContent = a.outcome;
        tr.append(tdN, tdP, tdO); el.multiAttemptsTable.appendChild(tr);
      });
    }

    const buildRow = (box, arr) => {
      box.textContent = '';
      Object.values(mp.players).forEach(p => {
        const active = arr.includes(p.id), b = document.createElement('button');
        b.type = 'button'; b.className = 'toggle-btn' + (active ? ' active' : '');
        const d = document.createElement('span'); d.className = 'p-swatch'; d.style.background = p.color;
        b.append(d, document.createTextNode((active ? '✓ ' : '') + p.name));
        b.addEventListener('click', () => {
          const i = arr.indexOf(p.id); if (i >= 0) arr.splice(i, 1); else arr.push(p.id);
          recomputeAllPlayerScores(); renderRevealPanel(entry); renderHostPlayers(); refreshStatsAndHistory(); broadcastStateSync();
        });
        box.appendChild(b);
      });
    };

    if (entry.isDisneyFilmMode) {
      const fp = Number(entry.filmPts || 1);
      el.multiTitleLbl.textContent = `Film (+${fp} pt${fp > 1 ? 's' : ''}) :`;
      el.multiArtistRow.classList.add('hidden');
      buildRow(el.multiTitleChips, entry.filmWinnerIds);
    } else {
      el.multiTitleLbl.textContent = 'Titre (+1) :';
      el.multiArtistRow.classList.remove('hidden');
      buildRow(el.multiTitleChips, entry.titleWinnerIds);
      buildRow(el.multiArtistChips, entry.artistWinnerIds);
    }
  }

  function toggleSoloPoint(field) {
    if (!state.revealed || !state.history.length || state.history[0].isMulti) return;
    const h = state.history[0];
    if (field === 'title') { h.titlePt = h.titlePt ? 0 : 1; h.titleStatus = h.titlePt ? 'exact' : 'miss'; }
    else { h.artistPt = h.artistPt ? 0 : 1; h.artistStatus = h.artistPt ? 'exact' : 'miss'; }
    renderRevealPanel(h); refreshStatsAndHistory();
  }

  function refreshStatsAndHistory() {
    const solo = state.history.filter(h => !h.isMulti);
    const maxP = solo.reduce((s, h) => s + Number(h.maxPts || 2), 0);
    const earnedOf = h => h.isDisneyFilmMode ? (h.titlePt ? Number(h.filmPts || 1) : 0) : (h.titlePt + h.artistPt);
    const tot = solo.reduce((s, h) => s + earnedOf(h), 0);
    let streak = 0; for (const h of solo) { if (earnedOf(h) >= 1) streak++; else break; }
    el.hostTopScore.textContent = `${tot} / ${maxP}`; el.statScore.textContent = `${tot} / ${maxP}`;
    el.statRounds.textContent = String(state.history.length);
    el.statRate.textContent = maxP ? `${Math.round((tot / maxP) * 100)} %` : '—';
    el.statStreak.textContent = String(streak);

    el.historyList.textContent = '';
    if (!state.history.length) {
      const li = document.createElement('li'); li.className = 'note'; li.textContent = 'Les morceaux révélés apparaîtront ici.'; el.historyList.appendChild(li); return;
    }
    state.history.slice(0, 25).forEach(item => {
      const li = document.createElement('li'); li.className = 'history-item';
      const left = document.createElement('div'); left.className = 'history-left';
      if (item.coverUrl) { const im = document.createElement('img'); im.className = 'history-thumb'; im.src = item.coverUrl; im.alt = ''; left.appendChild(im); }
      const info = document.createElement('div'); info.className = 'history-info';
      const t = document.createElement('div'); t.className = 'history-title'; t.textContent = item.title;
      const m = document.createElement('div'); m.className = 'history-meta';
      m.textContent = `${item.isDisneyFilmMode ? '🎬 ' + item.disneyFilmLabel + ' • ' : ''}${item.artist}${item.year ? ' (' + item.year + ')' : ''} • ${modeLabel(item.mode)}`;
      info.append(t, m); left.appendChild(info);
      const right = document.createElement('div'); right.className = 'history-right';
      const b = document.createElement('span');
      if (item.isMulti) {
        b.className = 'pts-badge pts-multi';
        if (item.isDisneyFilmMode) {
          const nF = (item.filmWinnerIds || []).map(id => mp.players[id]?.name).filter(Boolean);
          b.textContent = nF.length ? `Film : ${nF.join(', ')}` : '0 pt';
        } else {
          const nT = (item.titleWinnerIds || []).map(id => mp.players[id]?.name).filter(Boolean);
          const nA = (item.artistWinnerIds || []).map(id => mp.players[id]?.name).filter(Boolean);
          b.textContent = [nT.length ? `T: ${nT.join(', ')}` : '', nA.length ? `A: ${nA.join(', ')}` : ''].filter(Boolean).join(' • ') || '0 pt';
        }
      } else {
        const p = earnedOf(item), mpMax = Number(item.maxPts || 2);
        const clsPts = p === 0 ? 0 : (p >= mpMax ? 2 : 1);
        b.className = `pts-badge pts-${clsPts}`;
        b.textContent = `${p} / ${mpMax}`;
      }
      right.appendChild(b);
      if (item.spotifyUrl) { const a = document.createElement('a'); a.href = item.spotifyUrl; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = 'Spotify ↗'; right.appendChild(a); }
      li.append(left, right); el.historyList.appendChild(li);
    });
  }


  function saveBlockedArtists() {
    safeSet(STORAGE.blockedArtists, JSON.stringify(Array.from(state.blockedArtists)));
  }

  function renderBlockedArtists() {
    const list = Array.from(state.blockedArtists).sort();
    el.blockedArtistsBox.classList.toggle('hidden', !list.length);
    el.blockedArtistsCount.textContent = String(list.length);
    el.blockedArtistsChips.textContent = '';
    list.forEach(name => {
      const chip = document.createElement('span');
      chip.className = 'blocked-chip';
      const txt = document.createElement('span');
      txt.textContent = name;
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.textContent = '×';
      rm.title = `Réautoriser ${name}`;
      rm.addEventListener('click', () => {
        state.blockedArtists.delete(name);
        saveBlockedArtists();
        renderBlockedArtists();
      });
      chip.append(txt, rm);
      el.blockedArtistsChips.appendChild(chip);
    });
  }

  async function loadUserPlaylists() {
    if (!state.isAuthenticated) return;
    el.btnRefreshPlaylists.disabled = true;
    try {
      const pls = await BT.Spotify.listUserPlaylists(20);
      state.playlists = pls;
      const prevVal = el.playlistSelect.value;
      el.playlistSelect.textContent = '';
      const defOpt = document.createElement('option');
      defOpt.value = '';
      defOpt.textContent = 'Mode recherche automatique (critères ci-dessous)';
      el.playlistSelect.appendChild(defOpt);
      pls.forEach(pl => {
        const opt = document.createElement('option');
        opt.value = pl.id;
        opt.textContent = `${pl.name} (${pl.total} titres)`;
        el.playlistSelect.appendChild(opt);
      });
      el.playlistSelect.disabled = false;
      if (prevVal && pls.some(p => p.id === prevVal)) el.playlistSelect.value = prevVal;

      const prevSave = el.savePlaylistSelect.value || safeGet(STORAGE.savePlaylistId) || '';
      el.savePlaylistSelect.textContent = '';
      const defSaveOpt = document.createElement('option');
      defSaveOpt.value = '';
      defSaveOpt.textContent = 'Aucune playlist de sauvegarde sélectionnée';
      el.savePlaylistSelect.appendChild(defSaveOpt);
      pls.forEach(pl => {
        const opt = document.createElement('option');
        opt.value = pl.id;
        opt.textContent = `${pl.name} (${pl.total} titres)`;
        el.savePlaylistSelect.appendChild(opt);
      });
      el.savePlaylistSelect.disabled = false;
      if (prevSave && pls.some(p => p.id === prevSave)) {
        el.savePlaylistSelect.value = prevSave;
        safeSet(STORAGE.savePlaylistId, prevSave);
      }

      const map = loadPlaylistTargetModes();
      if (el.playlistSelect.value && map[el.playlistSelect.value]) el.playlistTargetSelect.value = map[el.playlistSelect.value];
      updateDisneyFilterUI();
      updateSavePlaylistButtonUI();
    } catch (err) {
      setStatus(err.message, 'error');
    } finally {
      el.btnRefreshPlaylists.disabled = !state.isAuthenticated;
    }
  }


  function getSavedSetForPlaylist(playlistId) {
    if (!playlistId) return null;
    if (!state.savedPlaylistTracks[playlistId]) state.savedPlaylistTracks[playlistId] = new Set();
    return state.savedPlaylistTracks[playlistId];
  }

  function updateSavePlaylistButtonUI() {
    const track = state.currentTrack;
    const plId = el.savePlaylistSelect.value;
    if (!track || !state.revealed || !plId || !state.isAuthenticated) {
      el.btnSaveToPlaylist.disabled = true;
      el.btnSaveToPlaylist.textContent = !state.revealed && track ? '➕ Ajouter (après révélation)' : '➕ Ajouter à ma playlist';
      return;
    }
    const savedSet = getSavedSetForPlaylist(plId);
    const already = Boolean(savedSet && (savedSet.has(track.id) || (track.uri && savedSet.has(track.uri))));
    if (already) {
      el.btnSaveToPlaylist.disabled = true;
      el.btnSaveToPlaylist.textContent = 'Ajouté à la playlist ✓';
    } else {
      el.btnSaveToPlaylist.disabled = false;
      const plObj = state.playlists.find(p => p.id === plId);
      el.btnSaveToPlaylist.textContent = plObj ? `➕ Ajouter à « ${plObj.name} »` : '➕ Ajouter à ma playlist';
    }
  }

  async function saveCurrentTrackToPlaylist() {
    const track = state.currentTrack;
    const plId = el.savePlaylistSelect.value;
    if (!track?.uri) return;
    if (!plId) {
      setStatus('Choisis d’abord une playlist de sauvegarde dans la section 3.', 'error');
      return;
    }
    el.btnSaveToPlaylist.disabled = true;
    const prevTxt = el.btnSaveToPlaylist.textContent;
    el.btnSaveToPlaylist.textContent = 'Ajout en cours…';
    try {
      await BT.Spotify.addTrackToPlaylist(plId, track.uri);
      const savedSet = getSavedSetForPlaylist(plId);
      if (savedSet) {
        savedSet.add(track.id);
        savedSet.add(track.uri);
      }
      const plObj = state.playlists.find(p => p.id === plId);
      updateSavePlaylistButtonUI();
      setStatus(`Morceau ajouté à « ${plObj?.name || 'playlist'} » ✓`, 'ok');
    } catch (err) {
      el.btnSaveToPlaylist.disabled = false;
      el.btnSaveToPlaylist.textContent = prevTxt;
      setStatus(err.message, 'error');
    }
  }

  function blockCurrentTrackArtists() {
    const track = state.currentTrack;
    const artists = (track?.artists || []).map(a => String(a?.name || '').trim().toLowerCase()).filter(Boolean);
    if (!artists.length) return;
    artists.forEach(a => state.blockedArtists.add(a));
    saveBlockedArtists();
    renderBlockedArtists();
    el.btnBlockArtist.textContent = 'Artiste exclu ✓';
    el.btnBlockArtist.disabled = true;
    setStatus(`Exclu : ${artists.join(', ')} (ne ressortira plus).`, 'ok');
  }

  function handleResetSession() {
    if (!state.resetArmed) {
      state.resetArmed = true; el.btnResetSession.textContent = 'Confirmer ?';
      state.resetTimer = setTimeout(() => { state.resetArmed = false; el.btnResetSession.textContent = 'Réinitialiser'; }, 3000);
      return;
    }
    clearTimeout(state.resetTimer); state.resetArmed = false; el.btnResetSession.textContent = 'Réinitialiser';
    state.history = []; state.playedIds.clear(); mp.attempts = [];
    mp.currentRound = { titleWinnerIds: [], artistWinnerIds: [], filmWinnerIds: [], penalties: {} };
    recomputeAllPlayerScores(); renderHostPlayers(); refreshStatsAndHistory(); broadcastStateSync();
  }

  // ============================================================
  // Client Téléphone (Buzz → Écrit / Vocal secret)
  // ============================================================
  const pc = {
    peer: null, conn: null, roomCode: '', playerId: getOrCreatePlayerId(),
    name: safeGet(STORAGE.playerName) || '',
    color: safeGet(STORAGE.playerColor) || CONST.PLAYER_COLORS[Math.floor(Math.random() * CONST.PLAYER_COLORS.length)],
    answerTab: 'written', joined: false, pingTimer: null, reconnectTimer: null,
    localTimer: null, noticeTimer: null, lastRtt: null, lastSync: null,
    lastSyncPerf: 0, lastRoundId: -1, wasAnswering: false, manualLeave: false, wakeLock: null
  };

  const setPlayerBadge = (t, k = '') => { el.pConnBadgeText.textContent = t; el.pConnBadge.className = 'pill' + (k ? ` ${k}` : ''); };
  const showJoinError = msg => { el.joinError.textContent = msg || ''; el.joinError.classList.toggle('hidden', !msg); };

  function showPlayerNotice(text, kind = 'warn') {
    if (pc.noticeTimer) clearTimeout(pc.noticeTimer);
    el.pFeedbackBanner.textContent = text;
    el.pFeedbackBanner.className = 'banner' + (kind === 'error' ? ' error' : kind === 'ok' ? ' ok' : '');
    el.pFeedbackBanner.classList.remove('hidden');
    pc.noticeTimer = setTimeout(() => { el.pFeedbackBanner.classList.add('hidden'); }, 4500);
  }

  function initColorPicker() {
    el.joinColorPicker.textContent = '';
    CONST.PLAYER_COLORS.forEach(hex => {
      const b = document.createElement('button'); b.type = 'button';
      b.className = 'color-dot-btn' + (pc.color === hex ? ' selected' : '');
      b.style.background = hex; b.setAttribute('aria-label', hex);
      b.addEventListener('click', () => {
        pc.color = hex;
        el.joinColorPicker.querySelectorAll('.color-dot-btn').forEach(x => x.classList.remove('selected'));
        b.classList.add('selected');
      });
      el.joinColorPicker.appendChild(b);
    });
  }

  async function requestWakeLock() {
    if (!('wakeLock' in navigator)) { el.btnWakeLock.textContent = 'Veille : standard'; return; }
    try {
      if (pc.wakeLock) return; pc.wakeLock = await navigator.wakeLock.request('screen');
      el.btnWakeLock.textContent = 'Écran allumé ✓';
      pc.wakeLock.addEventListener('release', () => { pc.wakeLock = null; el.btnWakeLock.textContent = 'Écran allumé : auto'; });
    } catch (_) { el.btnWakeLock.textContent = 'Écran allumé : off'; }
  }

  function updateAnswerTabUI() {
    el.tabWritten.classList.toggle('active', pc.answerTab === 'written');
    el.tabVocal.classList.toggle('active', pc.answerTab === 'vocal');
    el.pVocalBigControls.classList.toggle('hidden', pc.answerTab !== 'vocal');
    el.pAnswerForm.querySelectorAll('.p-inline-mic').forEach(b => {
      b.classList.toggle('hidden', pc.answerTab !== 'written' || !BT.hasSpeechRec);
    });
  }

  async function joinRoomAsPlayer(isReconnect = false) {
    SFX.unlock(); showJoinError('');
    const code = el.joinCodeInput.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const name = el.joinNameInput.value.trim().slice(0, 18);
    if (code.length < 4) { showJoinError('Entre le code de salle.'); return; }
    if (!name) { showJoinError('Entre ton pseudo.'); el.joinNameInput.focus(); return; }
    pc.roomCode = code; pc.name = name; pc.manualLeave = false;
    safeSet(STORAGE.playerName, name); safeSet(STORAGE.playerColor, pc.color);
    el.btnJoinRoom.disabled = true; setPlayerBadge(isReconnect ? 'Reconnexion…' : 'Connexion…', 'warn');

    try { await ensurePeerJsLoaded(); } catch (err) {
      showJoinError(err.message); setPlayerBadge('Erreur PeerJS', 'err'); el.btnJoinRoom.disabled = false; return;
    }
    cleanupPlayerPeer(false);
    const peer = new window.Peer({ debug: 0, config: { iceServers: CONST.ICE_SERVERS } });
    pc.peer = peer;

    peer.on('open', () => {
      const conn = peer.connect(makeHostPeerId(code), { reliable: true });
      pc.conn = conn;
      conn.on('open', () => conn.send({ type: 'JOIN', playerId: pc.playerId, name: pc.name, color: pc.color }));
      conn.on('data', handlePlayerMsg);
      conn.on('close', () => { if (!pc.manualLeave) { setPlayerBadge('Déconnecté', 'warn'); scheduleReconnect(); } });
      conn.on('error', () => { if (!pc.manualLeave) { setPlayerBadge('Liaison perdue', 'err'); scheduleReconnect(); } });
    });

    peer.on('error', err => {
      el.btnJoinRoom.disabled = false;
      if (err.type === 'peer-unavailable') { showJoinError(`Salle "${code}" introuvable. Vérifie le code et l'écran Hôte.`); setPlayerBadge('Introuvable', 'err'); }
      else if (err.type === 'network') { showJoinError('Erreur réseau PeerJS : ton Wi-Fi ou DNS bloque 0.peerjs.com. Essaie en 4G/5G ou sans VPN.'); setPlayerBadge('Bloqué Wi-Fi', 'err'); }
      else { showJoinError(`Erreur (${err.type}). Essaie sans VPN ou en 4G/5G.`); setPlayerBadge('Erreur', 'err'); if (pc.joined && !pc.manualLeave) scheduleReconnect(); }
    });
  }

  function scheduleReconnect() {
    if (pc.reconnectTimer || pc.manualLeave || !pc.roomCode) return;
    pc.reconnectTimer = setTimeout(() => { pc.reconnectTimer = null; if (!pc.manualLeave && (!pc.conn || !pc.conn.open)) joinRoomAsPlayer(true); }, 2500);
  }

  function cleanupPlayerPeer(resetJoined = true) {
    [pc.pingTimer, pc.localTimer].forEach(t => t && clearInterval(t));
    if (pc.reconnectTimer) clearTimeout(pc.reconnectTimer);
    pc.pingTimer = pc.localTimer = pc.reconnectTimer = null;
    if (pc.conn) { try { pc.conn.close(); } catch (_) {} pc.conn = null; }
    if (pc.peer) { try { pc.peer.destroy(); } catch (_) {} pc.peer = null; }
    if (resetJoined) pc.joined = false;
  }

  function leaveRoomAsPlayer() {
    pc.manualLeave = true; stopActiveVoice();
    if (pc.conn?.open) { try { pc.conn.send({ type: 'LEAVE' }); } catch (_) {} }
    cleanupPlayerPeer(true);
    if (pc.wakeLock) { try { pc.wakeLock.release(); } catch (_) {} pc.wakeLock = null; }
    el.playerRoomCard.classList.add('hidden'); el.joinFormCard.classList.remove('hidden');
    el.btnJoinRoom.disabled = false; setPlayerBadge('Hors ligne');
  }

  function handlePlayerMsg(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'JOIN_OK') {
      pc.joined = true; el.btnJoinRoom.disabled = false;
      el.joinFormCard.classList.add('hidden'); el.playerRoomCard.classList.remove('hidden');
      el.pMyColorDot.style.background = pc.color; el.pMyName.textContent = pc.name; el.pRoomCodeLabel.textContent = pc.roomCode;
      setPlayerBadge('Connecté', 'ok'); requestWakeLock();
      if (pc.pingTimer) clearInterval(pc.pingTimer);
      pc.pingTimer = setInterval(() => { if (pc.conn?.open) pc.conn.send({ type: 'PING', clientTs: Date.now(), lastRtt: pc.lastRtt }); }, 4000);
      pc.conn.send({ type: 'PING', clientTs: Date.now(), lastRtt: pc.lastRtt });
      pc.conn.send({ type: 'REQUEST_SYNC' });
      if (pc.localTimer) clearInterval(pc.localTimer);
      pc.localTimer = setInterval(() => {
        const s = pc.lastSync;
        if (!s || !s.roundId) { el.pTimer.textContent = '--:--'; return; }
        let rem = Number(s.remainingMs || 0);
        if (s.isPlaying && s.roundStatus === 'playing') rem = Math.max(0, rem - (performance.now() - pc.lastSyncPerf));
        el.pTimer.textContent = formatTime(rem, true);
        if (s.roundStatus === 'buzzed_answering' && s.activeResponder?.id === pc.playerId && s.answerDeadlineTs > 0) {
          const left = Math.max(0, Math.ceil((s.answerDeadlineTs - Date.now()) / 1000));
          el.pAnswerCountdown.textContent = `(${left} s)`;
        } else el.pAnswerCountdown.textContent = '';
      }, 150);
      return;
    }
    if (msg.type === 'PONG') { pc.lastRtt = Math.max(1, Date.now() - Number(msg.clientTs || Date.now())); setPlayerBadge(`~${pc.lastRtt} ms`, 'ok'); return; }
    if (msg.type === 'BUZZ_WIN') { if (navigator.vibrate) navigator.vibrate([90, 40, 120]); return; }
    if (msg.type === 'NOTICE') {
      if (msg.kind === 'error' && navigator.vibrate) navigator.vibrate([220]);
      showPlayerNotice(msg.text, msg.kind);
      return;
    }
    if (msg.type === 'KICKED') { leaveRoomAsPlayer(); showJoinError("Retiré de la salle par l'hôte."); return; }
    if (msg.type === 'ROOM_CLOSED') { leaveRoomAsPlayer(); showJoinError("Salle fermée par l'hôte."); return; }
    if (msg.type === 'STATE_SYNC') { pc.lastSync = msg; pc.lastSyncPerf = performance.now(); applyPlayerSync(msg); }
  }

  function applyPlayerSync(s) {
    if (s.roundId !== pc.lastRoundId) {
      pc.lastRoundId = s.roundId; pc.wasAnswering = false; stopActiveVoice();
      el.pGuessTitle.value = ''; el.pGuessArtist.value = '';
      clearVoiceAlts(['pGuessTitle', 'pGuessArtist']);
      el.pFeedbackBanner.classList.add('hidden');
      setVoiceMsg('player', BT.hasSpeechRec ? '' : 'Utilise le micro du clavier pour dicter.');
    }

    const isFilmMode = Boolean(s.isDisneyFilmMode);
    el.pMyScore.textContent = String(s.myScore || 0);
    el.pModeBadge.textContent = isFilmMode
      ? (s.roomMode === 'buzzer_oral' ? 'Disney • Oral' : 'Disney • Film')
      : (s.roomMode === 'buzzer_oral' ? 'Buzz oral' : 'Buzz → Réponse');

    const tMode = s.roundTargetMode || (isFilmMode ? 'disney_film' : 'standard');
    if (tMode === 'cartoon') {
      el.pGuessTitleLabel.textContent = 'Nom du dessin animé, série ou émission TV';
      el.pGuessTitle.placeholder = 'Ex : Pokémon, Friends, Fort Boyard...';
    } else if (tMode === 'ad') {
      el.pGuessTitleLabel.textContent = 'Marque ou produit de la pub';
      el.pGuessTitle.placeholder = 'Ex : Haribo, Carglass, Nike...';
    } else {
      el.pGuessTitleLabel.textContent = isFilmMode ? 'Titre du film Disney (FR ou EN)' : 'Titre du morceau';
      el.pGuessTitle.placeholder = isFilmMode ? 'Ex : Le Roi Lion, Frozen, Vaiana...' : 'Titre...';
    }
    el.pGuessArtistWrap.classList.toggle('hidden', isFilmMode);
    el.btnBigMicArtist.classList.toggle('hidden', isFilmMode || !BT.hasSpeechRec);
    el.pVocalBtnsRow.classList.toggle('single', isFilmMode);
    el.pMicTitleBtn.title = tMode === 'cartoon' ? 'Dicter le générique TV' : tMode === 'ad' ? 'Dicter la marque' : (isFilmMode ? 'Dicter le film' : 'Dicter le titre');
    el.btnBigMicTitle.dataset.idle = el.pMicTitleBtn.title;
    if (!el.btnBigMicTitle.classList.contains('listening')) {
      el.btnBigMicTitle.textContent = '';
      const ico = document.createElement('span'); ico.className = 'ico'; ico.textContent = '🎙️';
      const lbl = document.createElement('span'); lbl.textContent = el.btnBigMicTitle.dataset.idle;
      el.btnBigMicTitle.append(ico, lbl);
    }

    const responder = s.activeResponder;
    const isMeResponder = Boolean(responder && responder.id === pc.playerId);
    const isMyWriteTurn = s.roundStatus === 'buzzed_answering' && isMeResponder;

    // Efface le formulaire si on vient de reprendre la main sur un nouveau buzz
    if (isMyWriteTurn && !pc.wasAnswering) {
      el.pGuessTitle.value = ''; el.pGuessArtist.value = '';
      clearVoiceAlts(['pGuessTitle', 'pGuessArtist']);
      pc.answerTab = 'written';
      updateAnswerTabUI();
      setTimeout(() => { try { el.pGuessTitle.focus(); } catch (_) {} }, 80);
    }
    if (!isMyWriteTurn) stopActiveVoice();
    pc.wasAnswering = isMyWriteTurn;

    el.pBuzzerStage.classList.toggle('hidden', isMyWriteTurn);
    el.pAnswerForm.classList.toggle('hidden', !isMyWriteTurn);
    el.pStatusBanner.className = 'player-status-banner';
    el.btnBuzz.className = 'buzz-btn';

    if (s.roundStatus === 'idle') {
      el.pStatusText.textContent = 'En attente du lancement du morceau…';
      el.btnBuzz.disabled = true; el.btnBuzz.textContent = 'PRÊT';
      el.pBuzzHint.textContent = "Buzze dès que tu reconnais la chanson.";
    } else if (s.roundStatus === 'revealed') {
      el.pStatusText.textContent = 'Manche terminée — prochain titre bientôt !';
      el.btnBuzz.disabled = true; el.btnBuzz.textContent = 'FIN'; el.pBuzzHint.textContent = '';
    } else if (isMyWriteTurn) {
      el.pStatusBanner.className = 'player-status-banner win';
      el.pStatusText.textContent = isFilmMode ? 'TOUS BLOQUÉS — Donne juste le titre du film Disney !' : 'TOUS LES AUTRES SONT BLOQUÉS — Écris ou dicte ta réponse !';
    } else if (s.roundStatus === 'buzzed_review' && isMeResponder) {
      el.pStatusBanner.className = 'player-status-banner win';
      el.pStatusText.textContent = 'Réponse envoyée — validation en cours…';
      el.btnBuzz.className = 'buzz-btn winner'; el.btnBuzz.disabled = true; el.btnBuzz.textContent = 'ENVOYÉ';
      el.pBuzzHint.textContent = "L'hôte vérifie ta réponse en secret.";
    } else if (s.roundStatus === 'buzzed_oral' && isMeResponder) {
      el.pStatusBanner.className = 'player-status-banner win';
      el.pStatusText.textContent = "TU AS LA MAIN ! Réponds à l'oral.";
      el.btnBuzz.className = 'buzz-btn winner'; el.btnBuzz.disabled = true; el.btnBuzz.textContent = 'TOI !';
      el.pBuzzHint.textContent = "L'hôte valide ta réponse.";
    } else if (responder && !isMeResponder) {
      el.pStatusBanner.className = 'player-status-banner late';
      el.pStatusText.textContent = s.roundStatus === 'buzzed_review'
        ? `Vérification de la réponse de ${responder.name}…`
        : `${responder.name} a buzzé en premier — bloqué.`;
      el.btnBuzz.className = 'buzz-btn locked'; el.btnBuzz.disabled = true; el.btnBuzz.textContent = 'BLOQUÉ';
      el.pBuzzHint.textContent = "Si c'est une mauvaise réponse, le buzzer se réactive !";
    } else if (s.lockedOut) {
      el.pStatusBanner.className = 'player-status-banner wrong';
      el.pStatusText.textContent = 'Mauvaise réponse — tu ne peux plus essayer sur ce morceau.';
      el.btnBuzz.className = 'buzz-btn locked'; el.btnBuzz.disabled = true; el.btnBuzz.textContent = 'ÉLIMINÉ';
      el.pBuzzHint.textContent = 'Patiente jusqu’au prochain titre.';
    } else if (s.roundStatus === 'playing' || (s.roundStatus === 'ended' && s.allowBuzzAfterEnd)) {
      el.pStatusText.textContent = s.roundStatus === 'ended' ? 'Extrait terminé — tu peux encore buzzer !' : 'Écoute… BUZZE pour bloquer les autres et répondre !';
      el.btnBuzz.className = 'buzz-btn armed'; el.btnBuzz.disabled = false; el.btnBuzz.textContent = 'BUZZ';
      el.pBuzzHint.textContent = isFilmMode ? 'Buzze pour donner uniquement le titre du film.' : 'Met la musique en pause et ouvre ton formulaire secret.';
    } else {
      el.pStatusText.textContent = s.roundStatus === 'paused' ? "Lecture en pause par l'hôte." : 'Temps écoulé !';
      el.btnBuzz.disabled = true; el.btnBuzz.textContent = 'STOP'; el.pBuzzHint.textContent = '';
    }

    if (s.reveal) {
      el.pRevealBox.classList.remove('hidden');
      const pts = Number(s.reveal.roundPts || 0);
      el.pRevealOutcome.textContent = pts > 0 ? `Bien joué ! +${pts} pt${pts > 1 ? 's' : ''}` : pts < 0 ? `${pts} pt` : 'Manche révélée';
      el.pRevealOutcome.style.color = pts > 0 ? '#86efac' : pts < 0 ? '#fca5a5' : '#bfdbfe';
      el.pRevealFilm.textContent = s.reveal.filmTitle ? `🎬 Film : ${s.reveal.filmTitle}` : '';
      el.pRevealFilm.classList.toggle('hidden', !s.reveal.filmTitle);
      el.pRevealTitle.textContent = s.reveal.title || '—';
      el.pRevealArtist.textContent = s.reveal.artist || '—';
      el.pRevealMeta.textContent = `${s.reveal.albumName || ''}${s.reveal.year ? ' (' + s.reveal.year + ')' : ''}`;
      if (s.reveal.coverUrl) { el.pRevealCover.src = s.reveal.coverUrl; el.pRevealCover.classList.remove('hidden'); }
      else el.pRevealCover.classList.add('hidden');
    } else el.pRevealBox.classList.add('hidden');

    renderLeaderboardInto(el.pLeaderboard, s.leaderboard || [], pc.playerId);
  }

  function triggerPlayerBuzz(e) {
    if (e) { if (e.type === 'pointerdown' && e.pointerType === 'mouse' && e.button !== 0) return; e.preventDefault(); }
    if (el.btnBuzz.disabled || !pc.conn?.open || !pc.lastSync) return;
    SFX.unlock(); if (navigator.vibrate) navigator.vibrate(65);
    pc.conn.send({ type: 'BUZZ', roundId: pc.lastSync.roundId });
  }


  function detectIsMobileDevice() {
    if (navigator.userAgentData && typeof navigator.userAgentData.mobile === 'boolean') {
      if (navigator.userAgentData.mobile) return true;
    }
    const narrow = window.matchMedia && window.matchMedia('(max-width: 768px)').matches;
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    return Boolean(narrow || (coarse && navigator.maxTouchPoints > 0 && window.innerWidth <= 900));
  }

  function applyHostLayoutMode() {
    const mode = state.hostLayoutMode || 'auto';
    const isMob = mode === 'mobile' ? true : mode === 'desktop' ? false : detectIsMobileDevice();
    state.isMobileHost = isMob;
    document.body.classList.toggle('host-mobile', isMob);
    const lbl = mode === 'auto' ? `Affichage : Auto (${isMob ? 'Mobile' : 'PC'})` : mode === 'mobile' ? 'Affichage : Mobile' : 'Affichage : PC';
    el.btnHostLayoutMode.textContent = lbl;
    el.btnHostWakeLock.classList.toggle('hidden', !isMob);
    if (isMob && !el.hostView.classList.contains('hidden')) {
      requestHostWakeLock();
    }
  }

  async function requestHostWakeLock() {
    if (!('wakeLock' in navigator)) {
      el.btnHostWakeLock.textContent = 'Veille : standard';
      return;
    }
    try {
      if (state.hostWakeLock) return;
      state.hostWakeLock = await navigator.wakeLock.request('screen');
      el.btnHostWakeLock.textContent = 'Écran allumé ✓';
      state.hostWakeLock.addEventListener('release', () => {
        state.hostWakeLock = null;
        el.btnHostWakeLock.textContent = 'Écran allumé : auto';
      });
    } catch (_) {
      el.btnHostWakeLock.textContent = 'Écran allumé : off';
    }
  }

  function releaseHostWakeLock() {
    if (state.hostWakeLock) {
      try { state.hostWakeLock.release(); } catch (_) {}
      state.hostWakeLock = null;
    }
  }

  const switchView = toJoin => {
    el.hostView.classList.toggle('hidden', toJoin);
    el.joinView.classList.toggle('hidden', !toJoin);
    if (toJoin) releaseHostWakeLock();
    else if (state.isMobileHost) requestHostWakeLock();
  };

  // ============================================================
  // Initialisation
  // ============================================================
  async function boot() {
    const curY = new Date().getFullYear();
    el.startYear.max = String(curY); el.endYear.max = String(curY);
    el.endYear.value = String(curY);
    el.redirectUriText.textContent = getRedirectUri();
    el.clientIdInput.value = safeGet(STORAGE.clientId) || CONST.DEFAULT_CLIENT_ID;
    el.optHideOnHost.checked = mp.hideOnHost;

    initVoiceDictation(); initColorPicker(); el.joinNameInput.value = pc.name;
    applyHostLayoutMode();
    el.btnHostWakeLock.addEventListener('click', requestHostWakeLock);
    el.btnHostLayoutMode.addEventListener('click', () => {
      const order = ['auto', 'mobile', 'desktop'];
      const next = order[(order.indexOf(state.hostLayoutMode) + 1) % order.length];
      state.hostLayoutMode = next;
      safeSet(STORAGE.hostViewMode, next);
      applyHostLayoutMode();
      if (!state.isMobileHost) releaseHostWakeLock();
    });
    window.addEventListener('resize', () => {
      if (state.hostLayoutMode === 'auto') applyHostLayoutMode();
    });

    // Événements Téléphone
    el.btnSwitchToJoin.addEventListener('click', () => switchView(true));
    el.btnBackToHost.addEventListener('click', () => { if (pc.joined) leaveRoomAsPlayer(); switchView(false); });
    el.btnJoinRoom.addEventListener('click', () => joinRoomAsPlayer(false));
    el.joinCodeInput.addEventListener('keydown', e => { if (e.key === 'Enter') joinRoomAsPlayer(false); });
    el.joinNameInput.addEventListener('keydown', e => { if (e.key === 'Enter') joinRoomAsPlayer(false); });
    el.btnLeaveRoom.addEventListener('click', leaveRoomAsPlayer);
    el.btnBuzz.addEventListener('pointerdown', triggerPlayerBuzz);
    el.btnWakeLock.addEventListener('click', requestWakeLock);

    [el.tabWritten, el.tabVocal].forEach(tb => {
      tb.addEventListener('click', () => { stopActiveVoice(); pc.answerTab = tb.dataset.tab; updateAnswerTabUI(); });
    });

    el.btnPassTurn.addEventListener('click', () => {
      stopActiveVoice();
      if (pc.conn?.open && pc.lastSync) pc.conn.send({ type: 'PASS_TURN', roundId: pc.lastSync.roundId });
    });

    el.pAnswerForm.addEventListener('submit', e => {
      e.preventDefault(); stopActiveVoice();
      if (!pc.conn?.open || !pc.lastSync) return;
      const title = el.pGuessTitle.value.trim(), artist = el.pGuessArtist.value.trim();
      const isFilm = Boolean(pc.lastSync.isDisneyFilmMode);
      if (isFilm ? !title : (!title && !artist)) { setVoiceMsg('player', isFilm ? 'Saisis ou dicte le titre du film.' : 'Saisis ou dicte au moins un titre ou un artiste.', 'err'); return; }
      pc.conn.send({
        type: 'SUBMIT_ANSWER', roundId: pc.lastSync.roundId, title, artist,
        titleAlts: BT.fieldAlts.pGuessTitle.length ? BT.fieldAlts.pGuessTitle : (title ? [title] : []),
        artistAlts: BT.fieldAlts.pGuessArtist.length ? BT.fieldAlts.pGuessArtist : (artist ? [artist] : [])
      });
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && state.isMobileHost && !el.hostView.classList.contains('hidden')) {
        requestHostWakeLock();
      }
      if (document.visibilityState === 'visible' && pc.joined && !pc.manualLeave) {
        requestWakeLock();
        if (!pc.conn?.open) scheduleReconnect();
        else pc.conn.send({ type: 'REQUEST_SYNC' });
      }
    });

    const params = new URLSearchParams(location.search), roomParam = params.get('room');
    if (roomParam) {
      el.joinCodeInput.value = roomParam.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      switchView(true);
      return;
    }

    if (location.protocol === 'file:') {
      el.envWarning.textContent = 'Fichier ouvert en local (file://) : héberge sur GitHub Pages (HTTPS) pour Spotify.';
      el.envWarning.classList.remove('hidden');
    } else if (location.hostname === 'localhost') {
      el.envWarning.textContent = `Spotify refuse "localhost" : ouvre http://127.0.0.1:${location.port || '8000'}${location.pathname}`;
      el.envWarning.classList.remove('hidden');
    }

    // Événements Hôte
    const copyText = async (txt, btn, label) => {
      try { await navigator.clipboard.writeText(txt); btn.textContent = 'Copié ✓'; setTimeout(() => { btn.textContent = label; }, 1400); }
      catch (_) { setStatus('Copie manuelle requise.', 'error'); }
    };
    el.btnLogin.addEventListener('click', () => { BT.Spotify.startLogin().catch(err => setStatus(err.message, 'error')); });
    el.btnLogout.addEventListener('click', logout);
    el.btnCopyUri.addEventListener('click', () => copyText(getRedirectUri(), el.btnCopyUri, 'Copier'));
    el.btnCopyRoomUrl.addEventListener('click', () => copyText(getRoomJoinUrl(), el.btnCopyRoomUrl, 'Copier'));
    el.btnOpenTestPlayer.addEventListener('click', () => { if (mp.roomOpen) window.open(getRoomJoinUrl(), '_blank', 'noopener,noreferrer'); });
    el.btnOpenRoom.addEventListener('click', () => openRoom(0));
    el.btnCloseRoom.addEventListener('click', closeRoom);

    el.roomModeSelect.addEventListener('change', () => { mp.roomMode = el.roomModeSelect.value; broadcastStateSync(); });
    el.answerTimeSelect.addEventListener('change', () => { mp.answerTimeSec = Number(el.answerTimeSelect.value || 30); });
    el.optHideOnHost.addEventListener('change', () => {
      mp.hideOnHost = el.optHideOnHost.checked;
      safeSet(STORAGE.hideOnHost, mp.hideOnHost ? '1' : '0');
      mp.hostUnmasked = !mp.hideOnHost;
      renderBuzzSpotlight();
    });
    el.optAutoJudge.addEventListener('change', () => { mp.autoJudge = el.optAutoJudge.checked; });
    el.optWrongPenalty.addEventListener('change', () => { mp.wrongPenalty = el.optWrongPenalty.checked; renderBuzzSpotlight(); });
    el.optBuzzAfterEnd.addEventListener('change', () => { mp.allowBuzzAfterEnd = el.optBuzzAfterEnd.checked; broadcastStateSync(); });
    el.optSfx.addEventListener('change', () => { SFX.enabled = el.optSfx.checked; });
    el.optTickSfx.addEventListener('change', () => { mp.tickSfx = el.optTickSfx.checked; });

    el.btnToggleHostReveal.addEventListener('click', () => { mp.hostUnmasked = true; renderBuzzSpotlight(); });
    el.btnHideHostReveal.addEventListener('click', () => { mp.hostUnmasked = false; renderBuzzSpotlight(); });

    el.btnFindPlay.addEventListener('click', startRandomRound);
    el.btnNextTrack.addEventListener('click', startRandomRound);
    el.btnRevealNext.addEventListener('click', startRandomRound);
    el.btnPauseResume.addEventListener('click', togglePauseResume);
    el.btnReplay.addEventListener('click', replaySnippet);
    el.btnRevealTop.addEventListener('click', () => revealCurrentTrack(false));

    el.btnBuzzTitle.addEventListener('click', () => awardBuzz('title'));
    el.btnBuzzArtist.addEventListener('click', () => awardBuzz('artist'));
    el.btnBuzzBoth.addEventListener('click', () => awardBuzz('both'));
    el.btnBuzzPartialResume.addEventListener('click', acceptPartialAndResume);
    el.btnBuzzWrong.addEventListener('click', () => rejectCurrentResponder(true));
    el.btnBuzzCancel.addEventListener('click', cancelBuzzWithoutLockout);

    el.guessForm.addEventListener('submit', e => { e.preventDefault(); revealCurrentTrack(true); });
    el.btnRevealOnlyHost.addEventListener('click', () => revealCurrentTrack(false));
    el.btnToggleTitlePt.addEventListener('click', () => toggleSoloPoint('title'));
    el.btnToggleArtistPt.addEventListener('click', () => toggleSoloPoint('artist'));
    el.btnRefreshPlaylists.addEventListener('click', () => { loadUserPlaylists(); });
    el.playlistSelect.addEventListener('change', () => {
      const map = loadPlaylistTargetModes();
      if (el.playlistSelect.value && map[el.playlistSelect.value]) {
        el.playlistTargetSelect.value = map[el.playlistSelect.value];
      }
      updateDisneyFilterUI();
    });
    el.playlistTargetSelect.addEventListener('change', () => {
      if (el.playlistSelect.value) savePlaylistTargetMode(el.playlistSelect.value, el.playlistTargetSelect.value);
      updateDisneyFilterUI();
    });
    el.savePlaylistSelect.addEventListener('change', () => {
      safeSet(STORAGE.savePlaylistId, el.savePlaylistSelect.value || '');
      updateSavePlaylistButtonUI();
    });
    el.btnSaveToPlaylist.addEventListener('click', saveCurrentTrackToPlaylist);
    el.btnBlockArtist.addEventListener('click', blockCurrentTrackArtists);
    el.btnClearBlockedArtists.addEventListener('click', () => { state.blockedArtists.clear(); saveBlockedArtists(); renderBlockedArtists(); });
    el.btnResetSession.addEventListener('click', handleResetSession);
    renderBlockedArtists();
    el.volumeSlider.addEventListener('input', () => { if (state.player) state.player.setVolume(Number(el.volumeSlider.value)).catch(() => {}); });

    // Adapte un indice utile quand on choisit Disney
    el.genreSelect.addEventListener('change', () => {
      if (el.genreSelect.value === 'disney') {
        el.startYear.value = '1950';
        el.endYear.value = String(curY);
      }
      updateDisneyFilterUI();
    });
    el.optDisneyFilmOnly.addEventListener('change', updateDisneyFilterUI);
    el.disneyPointsSelect.addEventListener('change', () => {
      if (state.currentTrack && !state.revealed && state.isDisneyFilmRound) {
        state.disneyRoundPoints = Number(el.disneyPointsSelect.value || 1);
        renderBuzzSpotlight(); broadcastStateSync();
      }
    });
    updateDisneyFilterUI();

    document.addEventListener('keydown', e => {
      const tag = (document.activeElement?.tagName || '').toLowerCase();
      if (['input', 'select', 'textarea', 'button'].includes(tag) || el.hostView.classList.contains('hidden')) return;
      if (e.code === 'Space' && state.currentTrack && !state.roundFinished && !mp.buzzHold) { e.preventDefault(); togglePauseResume(); }
      else if (e.code === 'KeyR' && state.currentTrack && !state.revealed) { e.preventDefault(); revealCurrentTrack(false); }
    });

    const oauthError = params.get('error'), code = params.get('code'), retState = params.get('state');
    if (oauthError) {
      history.replaceState({}, document.title, getRedirectUri());
      setBadge('Auth refusée', 'err'); setStatus(`Autorisation Spotify refusée : ${oauthError}`, 'error'); return;
    }
    if (code) {
      try {
        setBadge('Échange token…', 'warn');
        await BT.Spotify.exchangeCodeForToken(code, retState);
        history.replaceState({}, document.title, getRedirectUri());
        await onAuthenticated();
      } catch (err) {
        history.replaceState({}, document.title, getRedirectUri());
        setBadge('Erreur auth', 'err'); setStatus(err.message, 'error');
      }
      return;
    }
    if (await BT.Spotify.ensureValidAccessToken()) await onAuthenticated();
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
