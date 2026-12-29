(() => {
  'use strict';

  const MAX_PLAYERS = 18;
  const DEFAULT_TARGET_SCORE = 200;
  const MAX_ROUND_SCORE = 171;
  const STORAGE_KEY = 'flip7_score_v1';

  const state = loadState();
  let activeTab = 'play'; // 'play' | 'history'
  let editingPlayerId = null;
  let editingCell = null; // { roundIndex, playerId }
  let calcContext = null; // { mode: 'draft', playerId } | { mode: 'history', roundIndex, playerId }

  const calcState = {
    numbers: new Set(),
    x2: false,
    bonuses: new Set(),
    flip7: false,
  };

  // DOM References
  const dom = {
    headerMeta: document.getElementById('headerMeta'),
    statusBanner: document.getElementById('statusBanner'),
    tabPlay: document.getElementById('tabPlay'),
    tabHistory: document.getElementById('tabHistory'),
    historyCountBadge: document.getElementById('historyCountBadge'),
    panelPlay: document.getElementById('panelPlay'),
    panelHistory: document.getElementById('panelHistory'),
    addPlayerCard: document.getElementById('addPlayerCard'),
    addPlayerForm: document.getElementById('addPlayerForm'),
    playerNameInput: document.getElementById('playerNameInput'),
    addPlayerBtn: document.getElementById('addPlayerBtn'),
    playerLimitInfo: document.getElementById('playerLimitInfo'),
    listToolbar: document.getElementById('listToolbar'),
    roundPill: document.getElementById('roundPill'),
    enteredCountLabel: document.getElementById('enteredCountLabel'),
    sortSeatBtn: document.getElementById('sortSeatBtn'),
    sortRankBtn: document.getElementById('sortRankBtn'),
    emptyState: document.getElementById('emptyState'),
    playerList: document.getElementById('playerList'),
    historyEmpty: document.getElementById('historyEmpty'),
    historyCard: document.getElementById('historyCard'),
    historyTable: document.getElementById('historyTable'),
    undoLastRoundBtn: document.getElementById('undoLastRoundBtn'),
    bottomBar: document.getElementById('bottomBar'),
    bottomBarTitle: document.getElementById('bottomBarTitle'),
    bottomBarSub: document.getElementById('bottomBarSub'),
    finishRoundBtn: document.getElementById('finishRoundBtn'),
    toast: document.getElementById('toast'),

    // Modals
    calcModal: document.getElementById('calcModal'),
    calcModalSub: document.getElementById('calcModalSub'),
    calcFormula: document.getElementById('calcFormula'),
    calcResult: document.getElementById('calcResult'),
    calcNumberCount: document.getElementById('calcNumberCount'),
    calcNumberGrid: document.getElementById('calcNumberGrid'),
    calcModGrid: document.getElementById('calcModGrid'),
    calcBustBtn: document.getElementById('calcBustBtn'),
    calcClearBtn: document.getElementById('calcClearBtn'),
    calcApplyBtn: document.getElementById('calcApplyBtn'),

    editCellModal: document.getElementById('editCellModal'),
    editCellSub: document.getElementById('editCellSub'),
    editCellForm: document.getElementById('editCellForm'),
    editCellInput: document.getElementById('editCellInput'),
    editCellError: document.getElementById('editCellError'),
    editCellCalcBtn: document.getElementById('editCellCalcBtn'),

    editPlayerModal: document.getElementById('editPlayerModal'),
    editPlayerForm: document.getElementById('editPlayerForm'),
    editPlayerNameInput: document.getElementById('editPlayerNameInput'),
    editPlayerError: document.getElementById('editPlayerError'),
    movePlayerUpBtn: document.getElementById('movePlayerUpBtn'),
    movePlayerDownBtn: document.getElementById('movePlayerDownBtn'),
    setDealerBtn: document.getElementById('setDealerBtn'),
    deletePlayerBtn: document.getElementById('deletePlayerBtn'),

    settingsModal: document.getElementById('settingsModal'),
    targetScoreInput: document.getElementById('targetScoreInput'),
    targetScoreError: document.getElementById('targetScoreError'),
    trophyAnimationToggle: document.getElementById('trophyAnimationToggle'),
    wakeLockSettingsSection: document.getElementById('wakeLockSettingsSection'),
    wakeLockToggle: document.getElementById('wakeLockToggle'),
    newGameKeepPlayersBtn: document.getElementById('newGameKeepPlayersBtn'),
    resetAllBtn: document.getElementById('resetAllBtn'),

    rulesModal: document.getElementById('rulesModal'),
    openRulesBtn: document.getElementById('openRulesBtn'),
    openSettingsBtn: document.getElementById('openSettingsBtn'),
    installAppBtn: document.getElementById('installAppBtn'),
    installSettingsSection: document.getElementById('installSettingsSection'),
    installSettingsText: document.getElementById('installSettingsText'),
    installSettingsBtn: document.getElementById('installSettingsBtn'),
    installIosModal: document.getElementById('installIosModal'),
    themeToggleBtn: document.getElementById('themeToggleBtn'),
    themeIconSun: document.getElementById('themeIconSun'),
    themeIconMoon: document.getElementById('themeIconMoon'),
    themeColorMeta: document.querySelector('meta[name="theme-color"]'),
  };

  const darkModeMedia = window.matchMedia('(prefers-color-scheme: dark)');
  const openModalStack = [];
  let modalHistoryDepth = 0;
  let historySyncScheduled = false;
  let isHistoryNavigating = false;
  let historyNavFallbackTimer = null;
  let wakeLockSentinel = null;
  let lastAnimatedWinKey = null;
  let toastTimer = null;
  let deferredInstallPrompt = null;

  // --- State Persistence ---

  function defaultState() {
    return {
      players: [],
      rounds: [],
      draftScores: {},
      dealerIndex: 0,
      targetScore: DEFAULT_TARGET_SCORE,
      sortBy: 'seat',
      theme: 'system',
      skin: 'default',
      trophyAnimation: true,
      keepScreenAwake: false,
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.players) || !Array.isArray(parsed.rounds)) {
        return defaultState();
      }
      const players = parsed.players
        .slice(0, MAX_PLAYERS)
        .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string');
      const targetScore = Number.isInteger(parsed.targetScore) && parsed.targetScore >= 10
        ? parsed.targetScore
        : DEFAULT_TARGET_SCORE;
      const dealerIndex = players.length > 0
        ? Math.max(0, Math.min(Number(parsed.dealerIndex) || 0, players.length - 1))
        : 0;
      const theme = ['system', 'light', 'dark'].includes(parsed.theme) ? parsed.theme : 'system';
      const skin = parsed.skin === 'pink' ? 'pink' : 'default';
      return {
        players,
        rounds: parsed.rounds.filter((r) => r && r.scores && typeof r.scores === 'object'),
        draftScores: parsed.draftScores && typeof parsed.draftScores === 'object' ? parsed.draftScores : {},
        dealerIndex,
        targetScore,
        sortBy: parsed.sortBy === 'rank' ? 'rank' : 'seat',
        theme,
        skin,
        trophyAnimation: parsed.trophyAnimation !== false,
        keepScreenAwake: Boolean(parsed.keepScreenAwake),
      };
    } catch {
      return defaultState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage errors (e.g. private mode quota)
    }
  }

  // --- Theme & Skin ---

  function getEffectiveTheme() {
    if (state.theme === 'dark') return 'dark';
    if (state.theme === 'light') return 'light';
    return darkModeMedia.matches ? 'dark' : 'light';
  }

  function applyTheme() {
    const effective = getEffectiveTheme();
    const skin = state.skin === 'pink' ? 'pink' : 'default';
    document.documentElement.dataset.theme = effective;
    document.documentElement.dataset.skin = skin;

    if (dom.themeColorMeta) {
      const themeColor = skin === 'pink'
        ? (effective === 'dark' ? '#170F14' : '#D63384')
        : (effective === 'dark' ? '#0F1717' : '#1E8C86');
      dom.themeColorMeta.setAttribute('content', themeColor);
    }

    if (dom.themeIconSun && dom.themeIconMoon) {
      dom.themeIconSun.classList.toggle('hidden', effective !== 'dark');
      dom.themeIconMoon.classList.toggle('hidden', effective === 'dark');
    }

    if (dom.themeToggleBtn) {
      const nextLabel = effective === 'dark' ? 'Zum hellen Modus wechseln' : 'Zum dunklen Modus wechseln';
      dom.themeToggleBtn.setAttribute('aria-label', nextLabel);
      dom.themeToggleBtn.setAttribute('title', nextLabel);
    }

    document.querySelectorAll('.theme-seg-btn').forEach((btn) => {
      const active = btn.dataset.themeChoice === state.theme;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    document.querySelectorAll('.skin-seg-btn').forEach((btn) => {
      const active = btn.dataset.skinChoice === skin;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  // --- Helpers ---

  function createId() {
    return 'p_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function sanitizeScoreString(raw) {
    const digits = String(raw || '').replace(/[^0-9]/g, '');
    if (digits === '') return '';
    const num = Math.min(9999, parseInt(digits, 10));
    return String(num);
  }

  function isOverMaxRoundScore(raw) {
    if (raw === undefined || raw === null || raw === '') return false;
    const num = parseInt(String(raw), 10);
    return !Number.isNaN(num) && num > MAX_ROUND_SCORE;
  }

  function getInvalidDraftPlayers() {
    return state.players.filter((p) => isOverMaxRoundScore(state.draftScores[p.id]));
  }

  function updateRoundProgressSummary() {
    const playerCount = state.players.length;
    const enteredCount = state.players.filter((p) => {
      const v = state.draftScores[p.id];
      return v !== undefined && v !== '';
    }).length;
    const invalidCount = getInvalidDraftPlayers().length;

    dom.enteredCountLabel.textContent = `${enteredCount} / ${playerCount} eingetragen`;
    if (invalidCount > 0) {
      dom.bottomBarSub.textContent = `Max. ${MAX_ROUND_SCORE} Pkt. pro Runde`;
      dom.bottomBarSub.classList.add('is-error');
    } else {
      dom.bottomBarSub.classList.remove('is-error');
      const missingCount = playerCount - enteredCount;
      dom.bottomBarSub.textContent = missingCount === 0
        ? 'Alle Spieler eingetragen'
        : `${missingCount} offen (zählen als 0)`;
    }
  }

  function isDuplicatePlayerName(name, excludePlayerId = null) {
    const normalized = name.trim().toLowerCase();
    return state.players.some(
      (p) => p.id !== excludePlayerId && p.name.trim().toLowerCase() === normalized
    );
  }

  function getPlayerTotal(playerId) {
    let sum = 0;
    for (const round of state.rounds) {
      const val = round.scores[playerId];
      if (typeof val === 'number' && !Number.isNaN(val)) {
        sum += val;
      }
    }
    return sum;
  }

  function getPlayerTotalsMap() {
    const map = new Map();
    for (const p of state.players) {
      map.set(p.id, getPlayerTotal(p.id));
    }
    return map;
  }

  function getRanksMap(totalsMap) {
    const sorted = [...state.players].sort((a, b) => totalsMap.get(b.id) - totalsMap.get(a.id));
    const ranks = new Map();
    let prevScore = null;
    let currentRank = 0;
    sorted.forEach((p, idx) => {
      const score = totalsMap.get(p.id);
      if (score !== prevScore) {
        currentRank = idx + 1;
        prevScore = score;
      }
      ranks.set(p.id, currentRank);
    });
    return ranks;
  }

  function getGameOutcome(totalsMap) {
    if (state.players.length === 0 || state.rounds.length === 0) return null;
    let maxScore = -1;
    for (const p of state.players) {
      const total = totalsMap.get(p.id);
      if (total > maxScore) maxScore = total;
    }
    if (maxScore < state.targetScore) return null;
    const leaders = state.players.filter((p) => totalsMap.get(p.id) === maxScore);
    return {
      isTie: leaders.length > 1,
      leaders,
      maxScore,
    };
  }

  function isGameFinished() {
    const outcome = getGameOutcome(getPlayerTotalsMap());
    return Boolean(outcome && !outcome.isTie);
  }

  function hasUnsavedDrafts() {
    return state.players.some((p) => {
      const v = state.draftScores[p.id];
      return v !== undefined && v !== '';
    });
  }

  function showToast(message) {
    dom.toast.textContent = message;
    dom.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      dom.toast.classList.remove('show');
    }, 2400);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // --- Modals ---

  function syncModalHistory() {
    historySyncScheduled = false;
    if (!window.history || typeof window.history.pushState !== 'function') return;
    if (isHistoryNavigating) return;

    const desired = openModalStack.length;
    if (desired > modalHistoryDepth) {
      for (let d = modalHistoryDepth + 1; d <= desired; d += 1) {
        window.history.pushState({ flip7ModalDepth: d }, '');
      }
      modalHistoryDepth = desired;
    } else if (desired < modalHistoryDepth) {
      const delta = desired - modalHistoryDepth;
      modalHistoryDepth = desired;
      isHistoryNavigating = true;
      clearTimeout(historyNavFallbackTimer);
      historyNavFallbackTimer = setTimeout(() => {
        isHistoryNavigating = false;
        scheduleModalHistorySync();
      }, 300);
      window.history.go(delta);
    }
  }

  function scheduleModalHistorySync() {
    if (historySyncScheduled || isHistoryNavigating) return;
    historySyncScheduled = true;
    queueMicrotask(syncModalHistory);
  }

  function openModal(modalEl) {
    const existingIdx = openModalStack.indexOf(modalEl);
    if (existingIdx !== -1) {
      openModalStack.splice(existingIdx, 1);
    }
    openModalStack.push(modalEl);
    modalEl.classList.add('open');
    modalEl.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    scheduleModalHistorySync();
  }

  function closeModal(modalEl, options) {
    const fromPopstate = Boolean(options && options.fromPopstate);
    const idx = openModalStack.indexOf(modalEl);
    if (idx !== -1) {
      openModalStack.splice(idx, 1);
    }
    modalEl.classList.remove('open');
    modalEl.setAttribute('aria-hidden', 'true');
    if (modalEl === dom.settingsModal) {
      dom.targetScoreInput.value = String(state.targetScore);
      dom.targetScoreInput.classList.remove('is-invalid-val');
      dom.targetScoreInput.setAttribute('aria-invalid', 'false');
      dom.targetScoreError.classList.add('hidden');
    }
    const anyOpen = document.querySelector('.modal-backdrop.open');
    if (!anyOpen) {
      document.body.style.overflow = '';
    }
    if (!fromPopstate) {
      scheduleModalHistorySync();
    }
  }

  // --- Card Calculator Logic ---

  function initCalculatorGrid() {
    dom.calcNumberGrid.innerHTML = '';
    for (let n = 0; n <= 12; n++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'card-chip num';
      btn.dataset.num = String(n);
      btn.textContent = String(n);
      dom.calcNumberGrid.appendChild(btn);
    }
  }

  function resetCalcState() {
    calcState.numbers.clear();
    calcState.x2 = false;
    calcState.bonuses.clear();
    calcState.flip7 = false;
  }

  function computeCalcScore() {
    let numberSum = 0;
    for (const n of calcState.numbers) numberSum += n;
    const doubledSum = calcState.x2 ? numberSum * 2 : numberSum;
    let bonusSum = 0;
    for (const b of calcState.bonuses) bonusSum += b;
    const flip7Bonus = calcState.flip7 ? 15 : 0;
    const total = doubledSum + bonusSum + flip7Bonus;

    const parts = [];
    if (calcState.numbers.size > 0) {
      if (calcState.x2) {
        parts.push(`(${numberSum} × 2)`);
      } else {
        parts.push(`${numberSum}`);
      }
    } else if (calcState.x2) {
      parts.push('(0 × 2)');
    }
    if (bonusSum > 0) parts.push(`+${bonusSum}`);
    if (flip7Bonus > 0) parts.push('+15 (Flip 7)');

    const formula = parts.length > 0
      ? `${parts.join(' ')} = ${total}`
      : 'Karten antippen zum Berechnen';

    return { total, formula };
  }

  function renderCalculator() {
    dom.calcNumberCount.textContent = `${calcState.numbers.size} / 7`;
    dom.calcNumberGrid.querySelectorAll('.card-chip').forEach((btn) => {
      const num = Number(btn.dataset.num);
      const selected = calcState.numbers.has(num);
      btn.classList.toggle('selected', selected);
      btn.setAttribute('aria-pressed', String(selected));
    });

    const hasSevenNumbers = calcState.numbers.size === 7;
    dom.calcModGrid.querySelectorAll('.mod-chip').forEach((btn) => {
      const mod = btn.dataset.mod;
      let selected = false;
      if (mod === 'x2') {
        selected = calcState.x2;
      } else if (mod === 'flip7') {
        selected = hasSevenNumbers && calcState.flip7;
        btn.classList.toggle('is-unavailable', !hasSevenNumbers);
        btn.setAttribute('aria-disabled', String(!hasSevenNumbers));
      } else {
        selected = calcState.bonuses.has(Number(mod));
      }
      btn.classList.toggle('selected', selected);
      btn.setAttribute('aria-pressed', String(selected));
    });

    const { total, formula } = computeCalcScore();
    dom.calcFormula.textContent = formula;
    dom.calcResult.textContent = String(total);
  }

  function openCalculator(context) {
    calcContext = context;
    const player = state.players.find((p) => p.id === context.playerId);
    if (!player) return;

    resetCalcState();
    const roundLabel = context.mode === 'history'
      ? `Runde ${context.roundIndex + 1} korrigieren`
      : `Runde ${state.rounds.length + 1}`;
    dom.calcModalSub.textContent = `${player.name} · ${roundLabel}`;
    renderCalculator();
    openModal(dom.calcModal);
  }

  function applyCalculatorValue(value) {
    if (!calcContext) return;
    const scoreStr = String(value);

    if (calcContext.mode === 'draft') {
      state.draftScores[calcContext.playerId] = scoreStr;
      saveState();
      render();
    } else if (calcContext.mode === 'history') {
      const round = state.rounds[calcContext.roundIndex];
      if (round) {
        round.scores[calcContext.playerId] = value;
        if (isGameFinished()) {
          state.draftScores = {};
        }
        saveState();
        render();
        showToast('Rundenpunkte aktualisiert');
      }
    }
    closeModal(dom.calcModal);
    closeModal(dom.editCellModal);
    calcContext = null;
  }

  // --- Rendering ---

  function render() {
    const totalsMap = getPlayerTotalsMap();
    const ranksMap = getRanksMap(totalsMap);
    const outcome = getGameOutcome(totalsMap);
    const playerCount = state.players.length;
    const roundNumber = state.rounds.length + 1;

    // Header meta
    dom.headerMeta.textContent = `${playerCount} / ${MAX_PLAYERS} Spieler · Ziel: ${state.targetScore}`;
    dom.historyCountBadge.textContent = String(state.rounds.length);

    // Add player input state
    const atLimit = playerCount >= MAX_PLAYERS;
    dom.playerNameInput.disabled = atLimit;
    dom.addPlayerBtn.disabled = atLimit;
    dom.playerLimitInfo.textContent = atLimit
      ? `Maximum erreicht (${MAX_PLAYERS} / ${MAX_PLAYERS})`
      : `${playerCount} von ${MAX_PLAYERS} Spielern`;

    // Status Banner (Winner / Tie)
    if (outcome) {
      dom.statusBanner.classList.remove('hidden');
      dom.statusBanner.classList.toggle('tie-banner', outcome.isTie);
      if (outcome.isTie) {
        lastAnimatedWinKey = null;
        delete dom.statusBanner.dataset.renderKey;
        const names = outcome.leaders.map((p) => escapeHtml(p.name)).join(' & ');
        dom.statusBanner.innerHTML = `
          <div class="status-banner-head">
            <div class="status-banner-icon" aria-hidden="true">⚖️</div>
            <div>
              <h2>Gleichstand bei ${outcome.maxScore} Punkten!</h2>
              <p><strong>${names}</strong> liegen gemeinsam vorn. Spielt eine weitere Runde mit allen bis zur Entscheidung.</p>
            </div>
          </div>
        `;
      } else {
        const winner = outcome.leaders[0];
        const winKey = `${winner.id}:${outcome.maxScore}:${state.rounds.length}`;
        const animEnabled = state.trophyAnimation !== false;
        const renderKey = `${winKey}:${winner.name}:${state.targetScore}:${animEnabled}`;

        if (dom.statusBanner.dataset.renderKey !== renderKey) {
          const shouldCelebrate = animEnabled && lastAnimatedWinKey !== winKey;
          if (animEnabled) {
            lastAnimatedWinKey = winKey;
          }
          const badgeClasses = [
            'status-banner-icon',
            'trophy-badge',
            animEnabled ? 'has-trophy-shine' : '',
            shouldCelebrate ? 'is-celebrating' : '',
          ].filter(Boolean).join(' ');

          const sparksHtml = shouldCelebrate
            ? `
              <span class="trophy-sparks" aria-hidden="true">
                <span class="trophy-spark trophy-spark-1"></span>
                <span class="trophy-spark trophy-spark-2"></span>
                <span class="trophy-spark trophy-spark-3"></span>
                <span class="trophy-spark trophy-spark-4"></span>
                <span class="trophy-spark trophy-spark-5"></span>
                <span class="trophy-spark trophy-spark-6"></span>
              </span>
            `
            : '';

          dom.statusBanner.dataset.renderKey = renderKey;
          dom.statusBanner.innerHTML = `
            <div class="status-banner-head">
              <div class="${badgeClasses}" aria-hidden="true">
                <span class="trophy-shine-clip"></span>
                <svg class="trophy-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M8 21h8"/>
                  <path d="M12 17v4"/>
                  <path d="M7 4h10v5a5 5 0 0 1-10 0V4z" fill="currentColor" fill-opacity="0.22"/>
                  <path d="M7 6H4a1 1 0 0 0-1 1v1a4 4 0 0 0 4 4"/>
                  <path d="M17 6h3a1 1 0 0 1 1 1v1a4 4 0 0 1-4 4"/>
                </svg>
                ${sparksHtml}
              </div>
              <div>
                <h2>${escapeHtml(winner.name)} gewinnt mit ${outcome.maxScore} Punkten!</h2>
                <p>Ziel von ${state.targetScore} Punkten erreicht. Du kannst direkt eine neue Partie starten.</p>
              </div>
            </div>
            <div class="status-banner-actions">
              <button type="button" class="btn btn-primary btn-sm" id="bannerNewGameBtn">Neue Partie (gleiche Spieler)</button>
            </div>
          `;
          const btn = document.getElementById('bannerNewGameBtn');
          if (btn) btn.addEventListener('click', startNewGameKeepPlayers);
        }
      }
    } else {
      lastAnimatedWinKey = null;
      delete dom.statusBanner.dataset.renderKey;
      dom.statusBanner.classList.add('hidden');
      dom.statusBanner.innerHTML = '';
    }

    // Tabs visibility
    dom.tabPlay.setAttribute('aria-selected', String(activeTab === 'play'));
    dom.tabHistory.setAttribute('aria-selected', String(activeTab === 'history'));
    dom.panelPlay.classList.toggle('hidden', activeTab !== 'play');
    dom.panelHistory.classList.toggle('hidden', activeTab !== 'history');

    // Sort buttons
    dom.sortSeatBtn.classList.toggle('active', state.sortBy === 'seat');
    dom.sortRankBtn.classList.toggle('active', state.sortBy === 'rank');

    // Play Panel
    const hasPlayers = playerCount > 0;
    const isGameOver = Boolean(outcome && !outcome.isTie);
    const isTiebreaker = Boolean(outcome && outcome.isTie);
    if (dom.addPlayerCard) {
      dom.addPlayerCard.classList.toggle('hidden', isGameOver);
    }
    dom.emptyState.classList.toggle('hidden', hasPlayers);
    dom.listToolbar.classList.toggle('hidden', !hasPlayers);
    dom.bottomBar.classList.toggle('hidden', !hasPlayers || activeTab !== 'play');

    if (hasPlayers) {
      if (isGameOver) {
        const winner = outcome.leaders[0];
        const roundCount = state.rounds.length;
        dom.roundPill.textContent = 'Beendet';
        dom.enteredCountLabel.textContent = `${roundCount} ${roundCount === 1 ? 'Runde' : 'Runden'} gespielt`;
        dom.bottomBarTitle.textContent = 'Partie beendet';
        dom.bottomBarSub.textContent = `${winner.name} gewinnt (${outcome.maxScore} Pkt.)`;
        dom.bottomBarSub.classList.remove('is-error');
        dom.finishRoundBtn.textContent = 'Neue Partie';
      } else {
        dom.roundPill.textContent = isTiebreaker ? 'Zusatzrunde' : `Runde ${roundNumber}`;
        dom.bottomBarTitle.textContent = isTiebreaker
          ? 'Zusatzrunde abschließen'
          : `Runde ${roundNumber} abschließen`;
        dom.finishRoundBtn.textContent = 'Runde speichern';
        updateRoundProgressSummary();
      }

      renderPlayerList(totalsMap, ranksMap, isGameOver);
    } else {
      dom.playerList.innerHTML = '';
    }

    // History Panel
    renderHistory(totalsMap);
  }

  function renderPlayerList(totalsMap, ranksMap, isGameOver = false) {
    const orderedPlayers = state.sortBy === 'rank'
      ? [...state.players].sort((a, b) => {
          const diff = totalsMap.get(b.id) - totalsMap.get(a.id);
          if (diff !== 0) return diff;
          return state.players.indexOf(a) - state.players.indexOf(b);
        })
      : [...state.players];

    const dealerPlayerId = state.players[state.dealerIndex]?.id;
    const maxScore = Math.max(0, ...totalsMap.values());

    const isRankSort = state.sortBy === 'rank';

    dom.playerList.innerHTML = orderedPlayers.map((player, index) => {
      const total = totalsMap.get(player.id) || 0;
      const rank = ranksMap.get(player.id) || 1;
      const seatNumber = index + 1;
      const chipText = isRankSort ? `#${rank}` : `${seatNumber}`;
      const chipLabel = isRankSort ? `Platz ${rank}` : `Spieler ${seatNumber}`;
      const chipClass = isRankSort ? 'rank-chip num' : 'rank-chip is-seat num';
      const draftRaw = state.draftScores[player.id] ?? '';
      const hasDraft = !isGameOver && draftRaw !== '';
      const draftNum = hasDraft ? Number(draftRaw) : 0;
      const isBusted = hasDraft && draftNum === 0;
      const isInvalid = hasDraft && draftNum > MAX_ROUND_SCORE;
      const isLeader = maxScore > 0 && total === maxScore;
      const isDealer = !isGameOver && player.id === dealerPlayerId;
      const pct = Math.min(100, Math.round((total / state.targetScore) * 100));
      const remaining = state.targetScore - total;
      const targetReached = remaining <= 0;
      const targetDiffText = remaining > 0
        ? `noch ${remaining}`
        : remaining === 0
          ? 'Ziel ✓'
          : `Ziel +${Math.abs(remaining)}`;
      const targetDiffTitle = remaining > 0
        ? `Noch ${remaining} Punkte bis zum Ziel (${state.targetScore})`
        : remaining === 0
          ? `Ziel (${state.targetScore}) genau erreicht`
          : `Ziel (${state.targetScore}) um ${Math.abs(remaining)} Punkte übertroffen`;

      const cardClasses = [
        'player-card',
        isLeader ? 'is-leader' : '',
        isGameOver ? 'is-finished' : '',
        hasDraft && !isBusted && !isInvalid ? 'is-entered' : '',
        isBusted ? 'is-busted' : '',
        isInvalid ? 'is-invalid' : '',
      ].filter(Boolean).join(' ');

      const inputClasses = [
        'score-input',
        hasDraft && !isBusted && !isInvalid ? 'has-value' : '',
        isBusted ? 'is-bust-val' : '',
        isInvalid ? 'is-invalid-val' : '',
      ].filter(Boolean).join(' ');

      const deltaHtml = hasDraft && !isInvalid
        ? `<span class="player-preview-delta num ${isBusted ? 'is-zero' : ''}">+${draftNum}</span>`
        : '';

      const dealerHtml = isDealer
        ? `<button type="button" class="dealer-badge" data-action="edit-player" data-player-id="${player.id}" title="Aktueller Kartengeber — tippen zum Ändern">🃏 Geber</button>`
        : '';

      const enterKeyHint = index === orderedPlayers.length - 1 ? 'done' : 'next';

      const controlsHtml = isGameOver
        ? ''
        : `
          <div class="score-controls">
            <div class="score-input-wrap">
              <label for="score_${player.id}" class="sr-only">Punkte für ${escapeHtml(player.name)}</label>
              <input
                id="score_${player.id}"
                type="text"
                inputmode="numeric"
                pattern="[0-9]*"
                enterkeyhint="${enterKeyHint}"
                class="${inputClasses}"
                placeholder="Punkte…"
                value="${escapeHtml(draftRaw)}"
                aria-invalid="${isInvalid}"
                data-player-id="${player.id}"
              >
            </div>
            <button
              type="button"
              class="bust-btn ${isBusted ? 'active' : ''}"
              data-action="bust"
              data-player-id="${player.id}"
              aria-pressed="${isBusted}"
              title="Verzockt (0 Punkte)"
            >
              Verzockt (0)
            </button>
            <button
              type="button"
              class="calc-btn"
              data-action="calc"
              data-player-id="${player.id}"
              aria-label="Karten-Rechner für ${escapeHtml(player.name)}"
              title="Karten-Rechner"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="4" y="2" width="16" height="20" rx="2"/>
                <line x1="8" y1="6" x2="16" y2="6"/>
                <line x1="8" y1="11" x2="8.01" y2="11"/>
                <line x1="12" y1="11" x2="12.01" y2="11"/>
                <line x1="16" y1="11" x2="16.01" y2="11"/>
                <line x1="8" y1="15" x2="8.01" y2="15"/>
                <line x1="12" y1="15" x2="12.01" y2="15"/>
                <line x1="16" y1="15" x2="16.01" y2="15"/>
                <line x1="8" y1="19" x2="12" y2="19"/>
                <line x1="16" y1="19" x2="16.01" y2="19"/>
              </svg>
              <span class="calc-btn-text">Karten</span>
            </button>
            <button
              type="button"
              class="player-menu-btn"
              data-action="edit-player"
              data-player-id="${player.id}"
              aria-label="${escapeHtml(player.name)} bearbeiten"
              title="Spieler bearbeiten"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <circle cx="12" cy="5" r="2"/>
                <circle cx="12" cy="12" r="2"/>
                <circle cx="12" cy="19" r="2"/>
              </svg>
            </button>
          </div>
          <div class="score-error-hint${isInvalid ? '' : ' hidden'}" role="alert">
            Maximal ${MAX_ROUND_SCORE} Punkte pro Runde möglich.
          </div>
        `;

      return `
        <article class="${cardClasses}" data-player-id="${player.id}">
          <div class="player-top">
            <div class="player-identity">
              <span class="${chipClass}" title="${chipLabel}" aria-label="${chipLabel}">${chipText}</span>
              <button type="button" class="player-name-btn" data-action="edit-player" data-player-id="${player.id}" title="Spieler bearbeiten">
                ${escapeHtml(player.name)}
              </button>
              ${dealerHtml}
            </div>
            <div class="player-total-wrap">
              ${deltaHtml}
              <span class="player-total num">${total}</span>
            </div>
          </div>

          <div class="progress-row">
            <div class="progress-track" aria-hidden="true">
              <div class="progress-fill ${targetReached ? 'reached' : ''}" style="width: ${pct}%"></div>
            </div>
            <span class="target-diff num ${targetReached ? 'reached' : ''}" title="${targetDiffTitle}">${targetDiffText}</span>
          </div>
          ${controlsHtml}
        </article>
      `;
    }).join('');
  }

  function renderHistory(totalsMap) {
    const hasRounds = state.rounds.length > 0 && state.players.length > 0;
    dom.historyEmpty.classList.toggle('hidden', hasRounds);
    dom.historyCard.classList.toggle('hidden', !hasRounds);

    if (!hasRounds) {
      dom.historyTable.innerHTML = '';
      return;
    }

    const roundHeaders = state.rounds
      .map((_, i) => `<th class="num">R${i + 1}</th>`)
      .join('');

    const rows = state.players.map((player) => {
      const cells = state.rounds.map((round, roundIndex) => {
        const val = round.scores[player.id];
        const hasVal = typeof val === 'number' && !Number.isNaN(val);
        const display = hasVal ? String(val) : '0';
        const isZero = !hasVal || val === 0;
        return `
          <td>
            <button
              type="button"
              class="history-cell-btn num ${isZero ? 'is-zero' : ''}"
              data-action="edit-cell"
              data-round-index="${roundIndex}"
              data-player-id="${player.id}"
              aria-label="${escapeHtml(player.name)} Runde ${roundIndex + 1}: ${display} Punkte bearbeiten"
            >
              ${display}
            </button>
          </td>
        `;
      }).join('');

      return `
        <tr>
          <td title="${escapeHtml(player.name)}">${escapeHtml(player.name)}</td>
          ${cells}
          <td class="total-col num">${totalsMap.get(player.id) || 0}</td>
        </tr>
      `;
    }).join('');

    dom.historyTable.innerHTML = `
      <thead>
        <tr>
          <th>Spieler</th>
          ${roundHeaders}
          <th class="total-col">Gesamt</th>
        </tr>
      </thead>
      <tbody>
        ${rows}
      </tbody>
    `;
  }

  // --- Actions ---

  function addPlayer(name) {
    if (isGameFinished()) {
      showToast('Partie ist beendet — starte zuerst eine neue Partie');
      return false;
    }
    if (state.players.length >= MAX_PLAYERS) {
      showToast(`Maximal ${MAX_PLAYERS} Spieler möglich`);
      return false;
    }
    const trimmed = name.trim();
    if (!trimmed) return false;
    if (isDuplicatePlayerName(trimmed)) {
      showToast('Ein Spieler mit diesem Namen existiert bereits');
      return false;
    }

    const player = { id: createId(), name: trimmed };
    state.players.push(player);
    // For past rounds, initialize new player to 0
    for (const round of state.rounds) {
      round.scores[player.id] = 0;
    }
    saveState();
    render();
    return true;
  }

  function finishRound() {
    if (state.players.length === 0) return;

    const existingOutcome = getGameOutcome(getPlayerTotalsMap());
    if (existingOutcome && !existingOutcome.isTie) {
      return;
    }

    const invalidPlayers = getInvalidDraftPlayers();
    if (invalidPlayers.length > 0) {
      showToast(`Maximal ${MAX_ROUND_SCORE} Punkte pro Runde möglich`);
      const firstInvalidInput = document.getElementById(`score_${invalidPlayers[0].id}`);
      if (firstInvalidInput) {
        firstInvalidInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
        firstInvalidInput.focus();
        firstInvalidInput.select();
      }
      return;
    }

    if (!hasUnsavedDrafts()) {
      if (!confirm('Es wurden keine Punkte eingetragen. Runde trotzdem mit 0 Punkten für alle speichern?')) {
        return;
      }
    }

    const scores = {};
    for (const p of state.players) {
      const raw = sanitizeScoreString(state.draftScores[p.id]);
      scores[p.id] = raw === '' ? 0 : parseInt(raw, 10);
    }

    state.rounds.push({
      id: createId(),
      scores,
    });
    state.draftScores = {};

    if (state.players.length > 0) {
      state.dealerIndex = (state.dealerIndex + 1) % state.players.length;
    }

    saveState();
    render();

    const totalsMap = getPlayerTotalsMap();
    const outcome = getGameOutcome(totalsMap);
    if (outcome) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      showToast(outcome.isTie ? 'Gleichstand! Zusatzrunde spielen' : `${outcome.leaders[0].name} gewinnt!`);
    } else {
      showToast(`Runde ${state.rounds.length} gespeichert`);
    }
  }

  function undoLastRound() {
    if (state.rounds.length === 0) return;
    if (hasUnsavedDrafts() && !isGameFinished()) {
      if (!confirm('Ungespeicherte Punkte der aktuellen Runde gehen verloren. Letzte Runde wirklich rückgängig machen?')) {
        return;
      }
    }
    const lastRound = state.rounds.pop();
    const restoredDrafts = {};
    for (const p of state.players) {
      const val = lastRound.scores[p.id];
      restoredDrafts[p.id] = typeof val === 'number' ? String(val) : '';
    }
    state.draftScores = restoredDrafts;
    if (state.players.length > 0) {
      state.dealerIndex = (state.dealerIndex - 1 + state.players.length) % state.players.length;
    }
    activeTab = 'play';
    saveState();
    render();
    showToast('Letzte Runde zurückgeholt');
  }

  function startNewGameKeepPlayers() {
    if (!isGameFinished() && (state.rounds.length > 0 || hasUnsavedDrafts())) {
      if (!confirm('Neue Partie mit den gleichen Spielern starten? Alle bisherigen Runden werden zurückgesetzt.')) {
        return;
      }
    }
    state.rounds = [];
    state.draftScores = {};
    state.dealerIndex = 0;
    activeTab = 'play';
    saveState();
    closeModal(dom.settingsModal);
    render();
    showToast('Neue Partie gestartet');
  }

  function resetAll() {
    if (!confirm('Wirklich alles löschen (Spieler, Runden und Einstellungen)?')) {
      return;
    }
    const fresh = defaultState();
    state.players = fresh.players;
    state.rounds = fresh.rounds;
    state.draftScores = fresh.draftScores;
    state.dealerIndex = fresh.dealerIndex;
    state.targetScore = fresh.targetScore;
    state.sortBy = fresh.sortBy;
    state.theme = fresh.theme;
    state.skin = fresh.skin;
    state.trophyAnimation = fresh.trophyAnimation;
    state.keepScreenAwake = fresh.keepScreenAwake;
    activeTab = 'play';
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    applyTheme();
    syncWakeLock();
    closeModal(dom.settingsModal);
    render();
    showToast('Alles zurückgesetzt');
  }

  function clearEditPlayerError() {
    dom.editPlayerNameInput.classList.remove('is-invalid-val');
    dom.editPlayerNameInput.setAttribute('aria-invalid', 'false');
    dom.editPlayerError.textContent = '';
    dom.editPlayerError.classList.add('hidden');
  }

  function showEditPlayerError(message) {
    dom.editPlayerNameInput.classList.add('is-invalid-val');
    dom.editPlayerNameInput.setAttribute('aria-invalid', 'true');
    dom.editPlayerError.textContent = message;
    dom.editPlayerError.classList.remove('hidden');
  }

  function refreshEditPlayerControls(playerId) {
    const idx = state.players.findIndex((p) => p.id === playerId);
    if (idx < 0) return;
    const finished = isGameFinished();
    dom.movePlayerUpBtn.disabled = idx === 0;
    dom.movePlayerDownBtn.disabled = idx === state.players.length - 1;
    dom.setDealerBtn.disabled = finished || idx === state.dealerIndex;
    dom.setDealerBtn.textContent = finished
      ? 'Partie beendet'
      : idx === state.dealerIndex
        ? 'Aktueller Geber ✓'
        : 'Als Geber setzen';
  }

  function openEditPlayer(playerId) {
    const player = state.players.find((p) => p.id === playerId);
    if (!player) return;
    editingPlayerId = playerId;
    dom.editPlayerNameInput.value = player.name;
    clearEditPlayerError();
    refreshEditPlayerControls(playerId);
    openModal(dom.editPlayerModal);
    setTimeout(() => dom.editPlayerNameInput.focus(), 60);
  }

  function openEditCell(roundIndex, playerId) {
    const round = state.rounds[roundIndex];
    const player = state.players.find((p) => p.id === playerId);
    if (!round || !player) return;

    editingCell = { roundIndex, playerId };
    dom.editCellSub.textContent = `${player.name} · Runde ${roundIndex + 1}`;
    const current = round.scores[playerId];
    const currentStr = typeof current === 'number' ? String(current) : '0';
    dom.editCellInput.value = currentStr;
    const isInvalid = isOverMaxRoundScore(currentStr);
    dom.editCellInput.classList.toggle('is-invalid-val', isInvalid);
    dom.editCellInput.setAttribute('aria-invalid', String(isInvalid));
    dom.editCellError.classList.toggle('hidden', !isInvalid);
    openModal(dom.editCellModal);
    setTimeout(() => {
      dom.editCellInput.focus();
      dom.editCellInput.select();
    }, 60);
  }

  // --- Event Listeners ---

  function bindEvents() {
    // Tabs
    dom.tabPlay.addEventListener('click', () => {
      activeTab = 'play';
      render();
    });
    dom.tabHistory.addEventListener('click', () => {
      activeTab = 'history';
      render();
    });

    // Add player form
    dom.addPlayerForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (addPlayer(dom.playerNameInput.value)) {
        dom.playerNameInput.value = '';
        dom.playerNameInput.focus();
      }
    });

    // Quick add buttons
    document.querySelectorAll('.quick-add-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const count = Number(btn.dataset.count) || 4;
        for (let i = 1; i <= count; i++) {
          if (state.players.length >= MAX_PLAYERS) break;
          state.players.push({ id: createId(), name: `Spieler ${state.players.length + 1}` });
        }
        saveState();
        render();
        showToast(`${count} Spieler angelegt — tippe auf Namen zum Umbenennen`);
      });
    });

    // Sort toggle
    dom.sortSeatBtn.addEventListener('click', () => {
      state.sortBy = 'seat';
      saveState();
      render();
    });
    dom.sortRankBtn.addEventListener('click', () => {
      state.sortBy = 'rank';
      saveState();
      render();
    });

    // Player list delegation: input changes
    dom.playerList.addEventListener('input', (e) => {
      const input = e.target.closest('.score-input');
      if (!input) return;
      const playerId = input.dataset.playerId;
      const cleaned = sanitizeScoreString(input.value);
      if (input.value !== cleaned) {
        input.value = cleaned;
      }
      state.draftScores[playerId] = cleaned;
      saveState();

      // Update card visuals in-place without losing input focus
      const card = input.closest('.player-card');
      const hasVal = cleaned !== '';
      const valNum = hasVal ? Number(cleaned) : 0;
      const isBust = hasVal && valNum === 0;
      const isInvalid = hasVal && valNum > MAX_ROUND_SCORE;

      input.classList.toggle('has-value', hasVal && !isBust && !isInvalid);
      input.classList.toggle('is-bust-val', isBust);
      input.classList.toggle('is-invalid-val', isInvalid);
      input.setAttribute('aria-invalid', String(isInvalid));
      card.classList.toggle('is-entered', hasVal && !isBust && !isInvalid);
      card.classList.toggle('is-busted', isBust);
      card.classList.toggle('is-invalid', isInvalid);

      const errorHint = card.querySelector('.score-error-hint');
      if (errorHint) {
        errorHint.classList.toggle('hidden', !isInvalid);
      }

      const bustBtn = card.querySelector('.bust-btn');
      if (bustBtn) {
        bustBtn.classList.toggle('active', isBust);
        bustBtn.setAttribute('aria-pressed', String(isBust));
      }

      const totalWrap = card.querySelector('.player-total-wrap');
      const existingDelta = totalWrap.querySelector('.player-preview-delta');
      if (hasVal && !isInvalid) {
        if (existingDelta) {
          existingDelta.textContent = `+${valNum}`;
          existingDelta.classList.toggle('is-zero', isBust);
        } else {
          const span = document.createElement('span');
          span.className = `player-preview-delta num ${isBust ? 'is-zero' : ''}`;
          span.textContent = `+${valNum}`;
          totalWrap.prepend(span);
        }
      } else if (existingDelta) {
        existingDelta.remove();
      }

      updateRoundProgressSummary();
    });

    // Enter key jumps to next score input
    dom.playerList.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const input = e.target.closest('.score-input');
      if (!input) return;
      e.preventDefault();
      const allInputs = Array.from(dom.playerList.querySelectorAll('.score-input'));
      const idx = allInputs.indexOf(input);
      if (idx >= 0 && idx < allInputs.length - 1) {
        allInputs[idx + 1].focus();
        allInputs[idx + 1].select();
      } else {
        input.blur();
        dom.finishRoundBtn.focus();
      }
    });

    // Player list delegation: button clicks
    dom.playerList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const playerId = btn.dataset.playerId;

      if (action === 'bust') {
        const current = state.draftScores[playerId];
        state.draftScores[playerId] = current === '0' ? '' : '0';
        saveState();
        render();
      } else if (action === 'calc') {
        openCalculator({ mode: 'draft', playerId });
      } else if (action === 'edit-player') {
        openEditPlayer(playerId);
      }
    });

    // Finish round / New game when finished
    dom.finishRoundBtn.addEventListener('click', () => {
      const outcome = getGameOutcome(getPlayerTotalsMap());
      if (outcome && !outcome.isTie) {
        startNewGameKeepPlayers();
        return;
      }
      finishRound();
    });

    // History table delegation
    dom.historyTable.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action="edit-cell"]');
      if (!btn) return;
      openEditCell(Number(btn.dataset.roundIndex), btn.dataset.playerId);
    });

    dom.undoLastRoundBtn.addEventListener('click', undoLastRound);

    // Calculator events
    dom.calcNumberGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('.card-chip');
      if (!btn) return;
      const num = Number(btn.dataset.num);
      if (calcState.numbers.has(num)) {
        calcState.numbers.delete(num);
        if (calcState.numbers.size < 7) {
          calcState.flip7 = false;
        }
      } else {
        if (calcState.numbers.size >= 7) {
          showToast('Maximal 7 verschiedene Zahlenkarten (Flip 7)');
          return;
        }
        calcState.numbers.add(num);
        if (calcState.numbers.size === 7) {
          calcState.flip7 = true;
        }
      }
      renderCalculator();
    });

    dom.calcModGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('.mod-chip');
      if (!btn) return;
      const mod = btn.dataset.mod;
      if (mod === 'x2') {
        calcState.x2 = !calcState.x2;
      } else if (mod === 'flip7') {
        if (calcState.numbers.size < 7) {
          showToast('Flip 7 (+15) gilt erst ab 7 verschiedenen Zahlenkarten');
        } else {
          showToast('Bei 7 verschiedenen Zahlenkarten gilt Flip 7 (+15) automatisch');
        }
        return;
      } else {
        const val = Number(mod);
        if (calcState.bonuses.has(val)) {
          calcState.bonuses.delete(val);
        } else {
          calcState.bonuses.add(val);
        }
      }
      renderCalculator();
    });

    dom.calcBustBtn.addEventListener('click', () => applyCalculatorValue(0));
    dom.calcClearBtn.addEventListener('click', () => {
      resetCalcState();
      renderCalculator();
    });
    dom.calcApplyBtn.addEventListener('click', () => {
      const { total } = computeCalcScore();
      applyCalculatorValue(total);
    });

    // Edit Cell modal
    dom.editCellInput.addEventListener('input', () => {
      const cleaned = sanitizeScoreString(dom.editCellInput.value);
      dom.editCellInput.value = cleaned;
      const isInvalid = isOverMaxRoundScore(cleaned);
      dom.editCellInput.classList.toggle('is-invalid-val', isInvalid);
      dom.editCellInput.setAttribute('aria-invalid', String(isInvalid));
      dom.editCellError.classList.toggle('hidden', !isInvalid);
    });

    dom.editCellForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!editingCell) return;
      const round = state.rounds[editingCell.roundIndex];
      if (!round) return;
      const cleaned = sanitizeScoreString(dom.editCellInput.value);
      if (isOverMaxRoundScore(cleaned)) {
        dom.editCellInput.classList.add('is-invalid-val');
        dom.editCellInput.setAttribute('aria-invalid', 'true');
        dom.editCellError.classList.remove('hidden');
        dom.editCellInput.focus();
        dom.editCellInput.select();
        return;
      }
      round.scores[editingCell.playerId] = cleaned === '' ? 0 : parseInt(cleaned, 10);
      if (isGameFinished()) {
        state.draftScores = {};
      }
      saveState();
      closeModal(dom.editCellModal);
      editingCell = null;
      render();
      showToast('Rundenpunkte aktualisiert');
    });

    dom.editCellCalcBtn.addEventListener('click', () => {
      if (!editingCell) return;
      openCalculator({
        mode: 'history',
        roundIndex: editingCell.roundIndex,
        playerId: editingCell.playerId,
      });
    });

    // Edit Player modal
    dom.editPlayerNameInput.addEventListener('input', () => {
      clearEditPlayerError();
    });

    dom.editPlayerForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const player = state.players.find((p) => p.id === editingPlayerId);
      if (!player) return;
      const trimmed = dom.editPlayerNameInput.value.trim();
      if (!trimmed) {
        showEditPlayerError('Bitte einen Spielernamen eingeben.');
        dom.editPlayerNameInput.focus();
        return;
      }
      if (isDuplicatePlayerName(trimmed, player.id)) {
        showEditPlayerError('Dieser Spielername existiert bereits.');
        dom.editPlayerNameInput.focus();
        dom.editPlayerNameInput.select();
        return;
      }
      player.name = trimmed;
      saveState();
      closeModal(dom.editPlayerModal);
      render();
      showToast('Spielername aktualisiert');
    });

    dom.movePlayerUpBtn.addEventListener('click', () => {
      const idx = state.players.findIndex((p) => p.id === editingPlayerId);
      if (idx <= 0) return;
      const dealerId = state.players[state.dealerIndex]?.id;
      [state.players[idx - 1], state.players[idx]] = [state.players[idx], state.players[idx - 1]];
      state.dealerIndex = Math.max(0, state.players.findIndex((p) => p.id === dealerId));
      saveState();
      render();
      refreshEditPlayerControls(editingPlayerId);
    });

    dom.movePlayerDownBtn.addEventListener('click', () => {
      const idx = state.players.findIndex((p) => p.id === editingPlayerId);
      if (idx < 0 || idx >= state.players.length - 1) return;
      const dealerId = state.players[state.dealerIndex]?.id;
      [state.players[idx], state.players[idx + 1]] = [state.players[idx + 1], state.players[idx]];
      state.dealerIndex = Math.max(0, state.players.findIndex((p) => p.id === dealerId));
      saveState();
      render();
      refreshEditPlayerControls(editingPlayerId);
    });

    dom.setDealerBtn.addEventListener('click', () => {
      if (isGameFinished()) return;
      const idx = state.players.findIndex((p) => p.id === editingPlayerId);
      if (idx < 0) return;
      state.dealerIndex = idx;
      saveState();
      render();
      refreshEditPlayerControls(editingPlayerId);
      showToast(`${state.players[idx].name} ist jetzt Geber`);
    });

    dom.deletePlayerBtn.addEventListener('click', () => {
      const idx = state.players.findIndex((p) => p.id === editingPlayerId);
      if (idx < 0) return;
      const player = state.players[idx];
      if (!confirm(`Spieler „${player.name}“ wirklich entfernen?`)) return;

      const dealerId = state.players[state.dealerIndex]?.id;
      state.players.splice(idx, 1);
      delete state.draftScores[player.id];
      for (const round of state.rounds) {
        delete round.scores[player.id];
      }
      if (state.players.length === 0) {
        state.dealerIndex = 0;
        state.rounds = [];
      } else if (dealerId === player.id) {
        state.dealerIndex = idx % state.players.length;
      } else {
        state.dealerIndex = Math.max(0, state.players.findIndex((p) => p.id === dealerId));
      }
      saveState();
      closeModal(dom.editPlayerModal);
      render();
      showToast(`${player.name} entfernt`);
    });

    // Settings & Rules modals
    dom.openRulesBtn.addEventListener('click', () => openModal(dom.rulesModal));
    dom.openSettingsBtn.addEventListener('click', () => {
      dom.targetScoreInput.value = String(state.targetScore);
      dom.targetScoreInput.classList.remove('is-invalid-val');
      dom.targetScoreInput.setAttribute('aria-invalid', 'false');
      dom.targetScoreError.classList.add('hidden');
      if (dom.trophyAnimationToggle) {
        dom.trophyAnimationToggle.checked = state.trophyAnimation !== false;
      }
      if (dom.wakeLockToggle) {
        dom.wakeLockToggle.checked = Boolean(state.keepScreenAwake);
      }
      applyTheme();
      openModal(dom.settingsModal);
    });

    // Quick theme toggle in header (switches between light & dark)
    if (dom.themeToggleBtn) {
      dom.themeToggleBtn.addEventListener('click', () => {
        const next = getEffectiveTheme() === 'dark' ? 'light' : 'dark';
        state.theme = next;
        saveState();
        applyTheme();
        showToast(next === 'dark' ? 'Dunkler Modus aktiv' : 'Heller Modus aktiv');
      });
    }

    // 3-way theme selector in Options modal (System / Hell / Dunkel)
    document.querySelectorAll('.theme-seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const choice = btn.dataset.themeChoice;
        if (!['system', 'light', 'dark'].includes(choice)) return;
        state.theme = choice;
        saveState();
        applyTheme();
        const labels = { system: 'System-Standard', light: 'Heller Modus', dark: 'Dunkler Modus' };
        showToast(`Darstellung: ${labels[choice]}`);
      });
    });

    // Skin selector in Options modal (Standard / Pink)
    document.querySelectorAll('.skin-seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const choice = btn.dataset.skinChoice;
        if (!['default', 'pink'].includes(choice)) return;
        state.skin = choice;
        saveState();
        applyTheme();
        showToast(choice === 'pink' ? 'Farbschema: Pink' : 'Farbschema: Standard');
      });
    });

    // React live when OS dark/light mode changes while set to System
    if (typeof darkModeMedia.addEventListener === 'function') {
      darkModeMedia.addEventListener('change', () => {
        if (state.theme === 'system') applyTheme();
      });
    }

    function commitTargetScore(showConfirmation = false) {
      const cleaned = sanitizeScoreString(dom.targetScoreInput.value);
      dom.targetScoreInput.value = cleaned;
      const val = parseInt(cleaned, 10);
      const isInvalid = cleaned === '' || Number.isNaN(val) || val < 10;
      dom.targetScoreInput.classList.toggle('is-invalid-val', isInvalid);
      dom.targetScoreInput.setAttribute('aria-invalid', String(isInvalid));
      dom.targetScoreError.classList.toggle('hidden', !isInvalid);
      if (!isInvalid && val !== state.targetScore) {
        state.targetScore = val;
        saveState();
        render();
        if (showConfirmation) {
          showToast(`Zielpunktzahl: ${val}`);
        }
      }
      return !isInvalid;
    }

    dom.targetScoreInput.addEventListener('input', () => {
      const cleaned = sanitizeScoreString(dom.targetScoreInput.value);
      dom.targetScoreInput.value = cleaned;
      const val = parseInt(cleaned, 10);
      const isInvalid = cleaned === '' || Number.isNaN(val) || val < 10;
      dom.targetScoreInput.classList.toggle('is-invalid-val', isInvalid);
      dom.targetScoreInput.setAttribute('aria-invalid', String(isInvalid));
      dom.targetScoreError.classList.toggle('hidden', !isInvalid);
    });

    dom.targetScoreInput.addEventListener('change', () => commitTargetScore(true));
    dom.targetScoreInput.addEventListener('blur', () => commitTargetScore(false));
    dom.targetScoreInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (commitTargetScore(true)) {
          dom.targetScoreInput.blur();
        }
      }
    });

    document.querySelectorAll('.target-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = Number(btn.dataset.target);
        if (val >= 10) {
          state.targetScore = val;
          dom.targetScoreInput.value = String(val);
          dom.targetScoreInput.classList.remove('is-invalid-val');
          dom.targetScoreInput.setAttribute('aria-invalid', 'false');
          dom.targetScoreError.classList.add('hidden');
          saveState();
          render();
          showToast(`Zielpunktzahl: ${val}`);
        }
      });
    });

    if (dom.trophyAnimationToggle) {
      dom.trophyAnimationToggle.addEventListener('change', () => {
        state.trophyAnimation = dom.trophyAnimationToggle.checked;
        if (state.trophyAnimation) {
          lastAnimatedWinKey = null;
        }
        saveState();
        render();
        showToast(state.trophyAnimation ? 'Siegesanimation aktiviert' : 'Siegesanimation deaktiviert');
      });
    }

    if (dom.wakeLockToggle) {
      dom.wakeLockToggle.addEventListener('change', async () => {
        state.keepScreenAwake = dom.wakeLockToggle.checked;
        saveState();
        const active = await syncWakeLock();
        if (state.keepScreenAwake) {
          showToast(active ? 'Display bleibt wach' : 'Display-Sperre konnte nicht aktiviert werden');
        } else {
          showToast('Display-Sperre deaktiviert');
        }
      });
    }

    dom.newGameKeepPlayersBtn.addEventListener('click', startNewGameKeepPlayers);
    dom.resetAllBtn.addEventListener('click', resetAll);

    // Close modal buttons & backdrop clicks
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const modal = document.getElementById(btn.dataset.closeModal);
        if (modal) closeModal(modal);
      });
    });

    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) closeModal(backdrop);
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && openModalStack.length > 0) {
        closeModal(openModalStack[openModalStack.length - 1]);
      }
    });

    // Clean up stale modal history state after reload
    if (
      window.history &&
      window.history.state &&
      typeof window.history.state.flip7ModalDepth === 'number' &&
      window.history.state.flip7ModalDepth > 0
    ) {
      window.history.replaceState(null, '');
    }

    // Mobile back gesture / browser back button closes the topmost open modal
    window.addEventListener('popstate', (e) => {
      const stateDepth =
        e.state && typeof e.state.flip7ModalDepth === 'number'
          ? e.state.flip7ModalDepth
          : 0;
      if (isHistoryNavigating) {
        clearTimeout(historyNavFallbackTimer);
        isHistoryNavigating = false;
        modalHistoryDepth = stateDepth;
        scheduleModalHistorySync();
        return;
      }
      modalHistoryDepth = Math.min(stateDepth, openModalStack.length);
      while (openModalStack.length > stateDepth) {
        closeModal(openModalStack[openModalStack.length - 1], { fromPopstate: true });
      }
    });

    // Warn on accidental reload/close while mid-round inputs are unsaved
    window.addEventListener('beforeunload', (e) => {
      if (hasUnsavedDrafts() && !isGameFinished()) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
  }

  // --- PWA Install & Offline Service Worker ---

  function isStandaloneMode() {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true
    );
  }

  function isIosDevice() {
    const ua = window.navigator.userAgent || '';
    const isTouchMac =
      window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1;
    return /iphone|ipad|ipod/i.test(ua) || isTouchMac;
  }

  function updateInstallUi() {
    if (!dom.installAppBtn || !dom.installSettingsSection) return;

    if (isStandaloneMode()) {
      dom.installAppBtn.classList.add('hidden');
      dom.installSettingsSection.classList.add('hidden');
      return;
    }

    if (deferredInstallPrompt) {
      dom.installAppBtn.classList.remove('hidden');
      dom.installSettingsSection.classList.remove('hidden');
      dom.installSettingsText.textContent =
        'Installiere Flip 7 Score direkt als App für Vollbild-Ansicht und Offline-Nutzung.';
      dom.installSettingsBtn.textContent = 'App installieren';
      dom.installSettingsBtn.classList.remove('hidden');
      return;
    }

    if (isIosDevice()) {
      dom.installAppBtn.classList.remove('hidden');
      dom.installSettingsSection.classList.remove('hidden');
      dom.installSettingsText.textContent =
        'Auf iPhone/iPad in Safari über „Teilen → Zum Home-Bildschirm“ als App hinzufügen.';
      dom.installSettingsBtn.textContent = 'Anleitung anzeigen';
      dom.installSettingsBtn.classList.remove('hidden');
      return;
    }

    // Other mobile/desktop browsers without beforeinstallprompt (e.g. Firefox)
    dom.installAppBtn.classList.add('hidden');
    dom.installSettingsSection.classList.remove('hidden');
    dom.installSettingsText.textContent =
      'Über das Browser-Menü („App installieren“ oder „Zum Startbildschirm hinzufügen“) kannst du Flip 7 Score offline nutzen.';
    dom.installSettingsBtn.classList.add('hidden');
  }

  async function handleInstallClick() {
    if (deferredInstallPrompt) {
      const promptEvent = deferredInstallPrompt;
      deferredInstallPrompt = null;
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice && choice.outcome === 'accepted') {
          if (openModalStack.includes(dom.settingsModal)) {
            closeModal(dom.settingsModal);
          }
          showToast('App wird installiert…');
        }
      } catch {
        // Ignore prompt errors
      }
      updateInstallUi();
      return;
    }

    if (isIosDevice() && dom.installIosModal) {
      if (openModalStack.includes(dom.settingsModal)) {
        closeModal(dom.settingsModal);
      }
      openModal(dom.installIosModal);
    }
  }

  function initPwa() {
    if (dom.installAppBtn) {
      dom.installAppBtn.addEventListener('click', handleInstallClick);
    }
    if (dom.installSettingsBtn) {
      dom.installSettingsBtn.addEventListener('click', handleInstallClick);
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      updateInstallUi();
    });

    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      updateInstallUi();
      showToast('Flip 7 Score wurde installiert');
    });

    const standaloneMedia = window.matchMedia('(display-mode: standalone)');
    if (typeof standaloneMedia.addEventListener === 'function') {
      standaloneMedia.addEventListener('change', updateInstallUi);
    }

    updateInstallUi();

    if ('serviceWorker' in navigator && (window.isSecureContext || location.hostname === 'localhost')) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
          // Service Worker registration failed (e.g., private mode or unsupported origin)
        });
      });
    }
  }

  // --- Screen Wake Lock ---

  function isWakeLockSupported() {
    return Boolean(
      typeof navigator !== 'undefined' &&
      navigator.wakeLock &&
      typeof navigator.wakeLock.request === 'function'
    );
  }

  async function syncWakeLock() {
    if (!isWakeLockSupported()) return false;

    if (!state.keepScreenAwake) {
      if (wakeLockSentinel) {
        const sentinel = wakeLockSentinel;
        wakeLockSentinel = null;
        try {
          await sentinel.release();
        } catch {
          // Ignore release errors
        }
      }
      return false;
    }

    if (document.visibilityState !== 'visible') return false;
    if (wakeLockSentinel && !wakeLockSentinel.released) return true;

    try {
      const sentinel = await navigator.wakeLock.request('screen');
      wakeLockSentinel = sentinel;
      sentinel.addEventListener('release', () => {
        if (wakeLockSentinel === sentinel) {
          wakeLockSentinel = null;
        }
      });
      return true;
    } catch {
      wakeLockSentinel = null;
      return false;
    }
  }

  function initWakeLock() {
    if (!isWakeLockSupported()) {
      if (dom.wakeLockSettingsSection) {
        dom.wakeLockSettingsSection.classList.add('hidden');
      }
      return;
    }

    if (dom.wakeLockSettingsSection) {
      dom.wakeLockSettingsSection.classList.remove('hidden');
    }
    if (dom.wakeLockToggle) {
      dom.wakeLockToggle.checked = Boolean(state.keepScreenAwake);
    }

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && state.keepScreenAwake) {
        syncWakeLock();
      }
    });

    if (state.keepScreenAwake) {
      syncWakeLock();
    }
  }

  // --- Init ---
  initCalculatorGrid();
  applyTheme();
  bindEvents();
  initWakeLock();
  initPwa();
  render();
})();
