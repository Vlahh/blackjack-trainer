(function () {
  'use strict';

  const Strategy = window.BlackjackStrategy;
  const EngineMod = window.BlackjackEngine;
  const Audio = window.BlackjackAudio;

  const STORAGE_KEY = 'blackjack_trainer_v1';

  const DEFAULT_SETTINGS = {
    strictMode: false,
    showCorrect: true,
    sound: true,
    decks: 6,
    das: true,
    surrender: true,
    dealerHitsSoft17: false,
    european: false,
    dealFocus: 'all',
  };

  function loadPersisted() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  function savePersisted() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          settings: state.settings,
          bankroll: engine.bankroll,
          stats: {
            total: state.stats.total,
            correct: state.stats.correct,
            mistakes: state.stats.mistakes,
            hints: state.stats.hints,
            streak: state.stats.streak,
          },
        })
      );
    } catch (e) {
      // Ignore storage quota / private mode errors
    }
  }

  const persisted = loadPersisted();

  const state = {
    settings: Object.assign({}, DEFAULT_SETTINGS, persisted && persisted.settings),
    stagedBet: 25,
    stats: Object.assign(
      { total: 0, correct: 0, mistakes: 0, hints: 0, streak: 0 },
      persisted && persisted.stats
    ),
    mistakeLog: [],
    hintActive: false,
    hintedAction: null,
    decisionKeyRecorded: null,
    decisionKeyHinted: null,
    coach: {
      tone: 'idle', // 'idle' | 'hint' | 'correct' | 'mistake'
      icon: '♣',
      headline: 'Place your bet and press Deal to begin',
      detail: 'Press Hint anytime during a hand to see the exact basic strategy play.',
      code: null,
      chartFocus: null, // { section, rowKey, dealerKey, summary }
      shake: false,
    },
    roundResult: null, // null | { tone, icon, headline, detail }
    dealerTimer: null,
    cardUidCounter: 1,
    animatedCardUids: new Set(),
    prevDealerHoleRevealed: false,
    dealerHoleDomRef: null,
  };

  Audio.setEnabled(state.settings.sound);
  if (
    state.settings.dealFocus !== 'all' &&
    state.settings.dealFocus !== 'pairs' &&
    state.settings.dealFocus !== 'soft'
  ) {
    state.settings.dealFocus = 'all';
  }

  const startingBankroll =
    persisted && typeof persisted.bankroll === 'number' && persisted.bankroll >= 0
      ? persisted.bankroll
      : 1000;

  const engine = new EngineMod.BlackjackEngine(
    {
      decks: state.settings.decks,
      das: state.settings.das,
      surrender: state.settings.surrender,
      dealerHitsSoft17: state.settings.dealerHitsSoft17,
      european: state.settings.european,
      dealFocus: state.settings.dealFocus,
    },
    startingBankroll
  );

  if (engine.bankroll < state.stagedBet) {
    state.stagedBet = engine.bankroll >= 5 ? Math.floor(engine.bankroll / 5) * 5 : Math.floor(engine.bankroll);
  }

  // DOM References
  const el = {
    rulesSummary: document.getElementById('rulesSummary'),
    feltRuleText: document.getElementById('feltRuleText'),
    shoeCountText: document.getElementById('shoeCountText'),
    dealModeToggle: document.getElementById('dealModeToggle'),
    bankrollValue: document.getElementById('bankrollValue'),
    accuracyValue: document.getElementById('accuracyValue'),
    streakValue: document.getElementById('streakValue'),
    mistakesValue: document.getElementById('mistakesValue'),
    openMistakesBtn: document.getElementById('openMistakesBtn'),
    openChartBtn: document.getElementById('openChartBtn'),
    openSettingsBtn: document.getElementById('openSettingsBtn'),

    dealerScore: document.getElementById('dealerScore'),
    dealerCards: document.getElementById('dealerCards'),
    playerHands: document.getElementById('playerHands'),

    roundResultBanner: document.getElementById('roundResultBanner'),
    roundResultIcon: document.getElementById('roundResultIcon'),
    roundResultHeadline: document.getElementById('roundResultHeadline'),
    roundResultDetail: document.getElementById('roundResultDetail'),

    coachBanner: document.getElementById('coachBanner'),
    coachIcon: document.getElementById('coachIcon'),
    coachHeadline: document.getElementById('coachHeadline'),
    coachDetail: document.getElementById('coachDetail'),
    coachActions: document.getElementById('coachActions'),
    coachViewChartBtn: document.getElementById('coachViewChartBtn'),

    bettingPanel: document.getElementById('bettingPanel'),
    actionPanel: document.getElementById('actionPanel'),
    stagedBetValue: document.getElementById('stagedBetValue'),
    betClearBtn: document.getElementById('betClearBtn'),
    betHalfBtn: document.getElementById('betHalfBtn'),
    betDoubleBtn: document.getElementById('betDoubleBtn'),
    dealBtn: document.getElementById('dealBtn'),
    dealBtnLabel: document.getElementById('dealBtnLabel'),
    refillBtn: document.getElementById('refillBtn'),

    btnHit: document.getElementById('btnHit'),
    btnStand: document.getElementById('btnStand'),
    btnDouble: document.getElementById('btnDouble'),
    btnSplit: document.getElementById('btnSplit'),
    btnSurrender: document.getElementById('btnSurrender'),
    btnHint: document.getElementById('btnHint'),

    chartModal: document.getElementById('chartModal'),
    strategyChartContainer: document.getElementById('strategyChartContainer'),
    chartFocusSubtitle: document.getElementById('chartFocusSubtitle'),
    chartActiveCallout: document.getElementById('chartActiveCallout'),
    legendRH: document.getElementById('legendRH'),
    legendRS: document.getElementById('legendRS'),
    legendRP: document.getElementById('legendRP'),

    mistakesModal: document.getElementById('mistakesModal'),
    mistakesList: document.getElementById('mistakesList'),
    mistakesSubtitle: document.getElementById('mistakesSubtitle'),
    clearStatsBtn: document.getElementById('clearStatsBtn'),

    settingsModal: document.getElementById('settingsModal'),
    optStrictMode: document.getElementById('optStrictMode'),
    optShowCorrect: document.getElementById('optShowCorrect'),
    optSound: document.getElementById('optSound'),
    optDealFocus: document.getElementById('optDealFocus'),
    optDecks: document.getElementById('optDecks'),
    optDas: document.getElementById('optDas'),
    optSurrender: document.getElementById('optSurrender'),
    optH17: document.getElementById('optH17'),
    optEuropean: document.getElementById('optEuropean'),
    resetBankrollBtn: document.getElementById('resetBankrollBtn'),
    resetStatsSettingsBtn: document.getElementById('resetStatsSettingsBtn'),
  };

  function formatMoney(val) {
    const abs = Math.abs(val);
    const hasCents = Math.abs(abs - Math.round(abs)) > 0.001;
    const formatted = abs.toLocaleString('en-US', {
      minimumFractionDigits: hasCents ? 2 : 0,
      maximumFractionDigits: hasCents ? 2 : 0,
    });
    return (val < 0 ? '-$' : '$') + formatted;
  }

  function ensureCardUids() {
    for (let i = 0; i < engine.dealerCards.length; i++) {
      if (!engine.dealerCards[i]._uid) {
        engine.dealerCards[i]._uid = 'c' + state.cardUidCounter++;
      }
    }
    for (let h = 0; h < engine.hands.length; h++) {
      const cards = engine.hands[h].cards;
      for (let c = 0; c < cards.length; c++) {
        if (!cards[c]._uid) {
          cards[c]._uid = 'c' + state.cardUidCounter++;
        }
      }
    }
  }

  function currentDecisionKey() {
    if (engine.phase !== 'player') return null;
    const hand = engine.getActiveHand();
    if (!hand) return null;
    const uids = hand.cards.map(function (c) { return c._uid; }).join(',');
    return engine.activeHandIndex + ':' + uids;
  }

  function setCoach(opts) {
    state.coach = Object.assign(
      {
        tone: 'idle',
        icon: '♣',
        headline: '',
        detail: '',
        code: null,
        chartFocus: null,
        shake: false,
      },
      opts
    );
  }

  function clearHint() {
    state.hintActive = false;
    state.hintedAction = null;
  }

  function stopDealerTimer() {
    if (state.dealerTimer) {
      clearTimeout(state.dealerTimer);
      state.dealerTimer = null;
    }
  }

  // ---- Betting & Deal ----
  function addChip(amount) {
    if (engine.phase !== 'betting' && engine.phase !== 'settled') return;
    if (engine.bankroll < 1) return;
    Audio.playChip();
    const maxBet = Math.floor(engine.bankroll);
    state.stagedBet = Math.min(maxBet, state.stagedBet + amount);
    renderControls();
  }

  function dealNewHand() {
    if (engine.phase !== 'betting' && engine.phase !== 'settled') return;
    if (state.stagedBet <= 0 || state.stagedBet > engine.bankroll) return;

    stopDealerTimer();
    clearHint();
    state.decisionKeyRecorded = null;
    state.decisionKeyHinted = null;
    state.prevDealerHoleRevealed = false;
    state.animatedCardUids.clear();
    state.roundResult = null;

    const res = engine.startRound(state.stagedBet);
    if (!res.ok) return;

    ensureCardUids();
    Audio.playCard();

    if (res.immediateResolution) {
      if (res.playerBlackjack && res.dealerBlackjack) {
        state.roundResult = {
          tone: 'push',
          icon: '＝',
          headline: 'Both have Blackjack — Push',
          detail: 'Bet returned',
        };
      } else if (res.playerBlackjack) {
        Audio.playWin();
        const net = engine.hands[0].net;
        state.roundResult = {
          tone: 'blackjack',
          icon: '★',
          headline: 'Blackjack! You win ' + formatMoney(net),
          detail: 'Natural 21 pays 3 to 2',
        };
      } else {
        state.roundResult = {
          tone: 'lose',
          icon: '♠',
          headline: 'Dealer has Blackjack (' + formatMoney(engine.hands[0].net) + ')',
          detail: 'Dealer peeked natural 21',
        };
      }
      setCoach({
        tone: 'idle',
        icon: '♠',
        headline: 'No strategy decision needed this hand',
        detail: 'Press Space or Deal Again to play the next hand.',
      });
      syncStagedBetAfterRound();
    } else if (res.pendingDealerBlackjackCheck) {
      state.roundResult = {
        tone: 'info',
        icon: '★',
        headline: 'Blackjack! Checking dealer draw...',
        detail: 'European (ENHC) second card check',
      };
      setCoach({
        tone: 'idle',
        icon: '♠',
        headline: 'No strategy decision needed this hand',
        detail: 'Waiting for dealer draw to check for Push vs 3:2 Blackjack.',
      });
    } else {
      const reshuffleNote = engine.justReshuffled ? 'Fresh shoe shuffled. ' : '';
      setCoach({
        tone: 'idle',
        icon: '♠',
        headline: 'Your turn — choose your play',
        detail: reshuffleNote + 'Click Hint (?) anytime if you want to see the basic strategy play.',
      });
    }

    savePersisted();
    renderAll();

    if (engine.phase === 'dealer') {
      runDealerSequence();
    }
  }

  function syncStagedBetAfterRound() {
    const maxBet = Math.floor(engine.bankroll);
    if (maxBet <= 0) {
      state.stagedBet = 0;
    } else if (state.stagedBet > maxBet || state.stagedBet <= 0) {
      state.stagedBet = Math.min(engine.lastBet, maxBet);
      if (state.stagedBet <= 0) state.stagedBet = Math.min(25, maxBet);
    }
  }

  // ---- Hint ----
  function handleHint() {
    if (engine.phase !== 'player') return;
    const rec = engine.getCurrentRecommendation();
    if (!rec) return;

    const dKey = currentDecisionKey();
    if (state.decisionKeyHinted !== dKey) {
      state.decisionKeyHinted = dKey;
      state.stats.hints += 1;
    }

    state.hintActive = true;
    state.hintedAction = rec.action;
    Audio.playHint();

    setCoach({
      tone: 'hint',
      icon: '?',
      headline: 'Correct play: ' + rec.actionLabel,
      detail: rec.reason,
      code: rec.code,
      chartFocus: {
        section: rec.section,
        rowKey: rec.rowKey,
        dealerKey: rec.dealerKey,
        summary: rec.handLabel + ' vs Dealer ' + rec.dealerLabel + ' → ' + rec.actionLabel + ' (' + rec.code + ')',
      },
    });

    savePersisted();
    renderAll();
  }

  // ---- Player Action ----
  function handlePlayerAction(action) {
    if (engine.phase !== 'player') return;
    const avail = engine.getAvailableActions(engine.activeHandIndex);
    if (!avail[action]) return;

    const rec = engine.getCurrentRecommendation();
    const dKey = currentDecisionKey();
    const alreadyHinted = state.decisionKeyHinted === dKey;
    const alreadyRecorded = state.decisionKeyRecorded === dKey;
    const isCorrect = !rec || action === rec.action;

    if (!isCorrect) {
      Audio.playMistake();

      if (!alreadyRecorded) {
        state.decisionKeyRecorded = dKey;
        state.stats.total += 1;
        state.stats.mistakes += 1;
        state.stats.streak = 0;

        const hand = engine.getActiveHand();
        state.mistakeLog.unshift({
          handCards: hand.cards.map(function (c) { return c.rank + c.suit; }).join(' '),
          handLabel: rec.handLabel,
          dealerCard: engine.dealerCards[0].rank + engine.dealerCards[0].suit,
          dealerLabel: rec.dealerLabel,
          chosenAction: Strategy.ACTION_LABELS[action],
          correctAction: rec.actionLabel,
          code: rec.code,
          reason: rec.reason,
          section: rec.section,
          rowKey: rec.rowKey,
          dealerKey: rec.dealerKey,
        });
        if (state.mistakeLog.length > 60) {
          state.mistakeLog.pop();
        }
      }

      const strictNote = state.settings.strictMode
        ? ' Strict Mode is on — choose ' + rec.actionLabel + ' to continue.'
        : '';

      setCoach({
        tone: 'mistake',
        icon: '✕',
        headline:
          'Mistake: You chose ' +
          Strategy.ACTION_LABELS[action] +
          ' — Correct play is ' +
          rec.actionLabel,
        detail: rec.reason + strictNote,
        code: rec.code,
        chartFocus: {
          section: rec.section,
          rowKey: rec.rowKey,
          dealerKey: rec.dealerKey,
          summary:
            rec.handLabel +
            ' vs Dealer ' +
            rec.dealerLabel +
            ' → ' +
            rec.actionLabel +
            ' (' +
            rec.code +
            ')',
        },
        shake: true,
      });

      if (state.settings.strictMode) {
        // Highlight correct move and shake wrong button without executing
        state.hintActive = true;
        state.hintedAction = rec.action;
        savePersisted();
        renderAll();
        flashWrongButton(action);
        return;
      }
    } else if (rec) {
      if (!alreadyRecorded) {
        state.decisionKeyRecorded = dKey;
        if (!alreadyHinted) {
          state.stats.total += 1;
          state.stats.correct += 1;
          state.stats.streak += 1;
        }
      }

      if (state.settings.showCorrect) {
        Audio.playCorrect();
        setCoach({
          tone: 'correct',
          icon: '✓',
          headline:
            (alreadyHinted ? 'Played hinted move: ' : 'Correct! ') +
            rec.actionLabel +
            ' on ' +
            rec.handLabel +
            ' vs ' +
            rec.dealerLabel,
          detail: rec.reason,
          code: rec.code,
          chartFocus: {
            section: rec.section,
            rowKey: rec.rowKey,
            dealerKey: rec.dealerKey,
            summary:
              rec.handLabel +
              ' vs Dealer ' +
              rec.dealerLabel +
              ' → ' +
              rec.actionLabel +
              ' (' +
              rec.code +
              ')',
          },
        });
      } else {
        setCoach({
          tone: 'idle',
          icon: '♠',
          headline: 'Your turn — choose your play',
          detail: 'Click Hint (?) anytime if you want to see the basic strategy play.',
        });
      }
    }

    // Execute the chosen action
    clearHint();
    const result = engine.applyAction(action);
    if (!result.ok) return;

    ensureCardUids();
    if (action === 'hit' || action === 'double' || action === 'split') {
      Audio.playCard();
    }

    savePersisted();
    renderAll();

    if (engine.phase === 'dealer') {
      runDealerSequence();
    }
  }

  function flashWrongButton(action) {
    const map = {
      hit: el.btnHit,
      stand: el.btnStand,
      double: el.btnDouble,
      split: el.btnSplit,
      surrender: el.btnSurrender,
    };
    const btn = map[action];
    if (!btn) return;
    btn.classList.remove('is-wrong-flash');
    void btn.offsetWidth;
    btn.classList.add('is-wrong-flash');
  }

  // ---- Dealer Sequence ----
  function runDealerSequence() {
    stopDealerTimer();
    state.dealerTimer = setTimeout(function step() {
      const res = engine.stepDealer();
      ensureCardUids();
      if (res.drew || res.revealed) {
        Audio.playCard();
      }

      if (res.done) {
        state.dealerTimer = null;
        onRoundSettled();
        renderAll();
      } else {
        renderAll();
        state.dealerTimer = setTimeout(step, 380);
      }
    }, 320);
  }

  function onRoundSettled() {
    syncStagedBetAfterRound();

    const totalNet = engine.hands.reduce(function (sum, h) {
      return sum + h.net;
    }, 0);
    if (totalNet > 0) {
      Audio.playWin();
    }

    // Round outcome renders in its own dedicated banner so Strategy Coach feedback
    // (Correct / Mistake) NEVER gets overwritten or vanishes!
    const dEval = EngineMod.evaluateHand(engine.dealerCards, false);
    const allBusted = engine.hands.every(function (h) { return h.outcome === 'bust'; });
    const allSurrendered = engine.hands.every(function (h) { return h.outcome === 'surrender'; });
    const onlyPlayerBJ = engine.hands.length === 1 && engine.hands[0].outcome === 'blackjack';

    const dealerSummary = dEval.isBlackjack
      ? 'Dealer drew Blackjack'
      : allBusted
        ? 'Player busted'
        : allSurrendered
          ? 'Hand surrendered'
          : dEval.isBust
            ? 'Dealer busted (' + dEval.total + ')'
            : 'Dealer finished with ' + dEval.total;

    if (onlyPlayerBJ) {
      state.roundResult = {
        tone: 'blackjack',
        icon: '★',
        headline: 'Blackjack! You win ' + formatMoney(totalNet),
        detail: dealerSummary,
      };
    } else if (totalNet > 0) {
      state.roundResult = {
        tone: 'win',
        icon: '★',
        headline: 'You won ' + formatMoney(totalNet) + '!',
        detail: dealerSummary,
      };
    } else if (totalNet === 0) {
      state.roundResult = {
        tone: 'push',
        icon: '＝',
        headline: 'Push — bet returned',
        detail: dealerSummary,
      };
    } else {
      state.roundResult = {
        tone: 'lose',
        icon: '♠',
        headline: 'You lost ' + formatMoney(Math.abs(totalNet)),
        detail: dealerSummary,
      };
    }

    savePersisted();
  }

  // ---- Rendering ----
  function renderAll() {
    renderHeaderAndStats();
    renderDealer();
    renderPlayerHands();
    renderRoundResult();
    renderCoach();
    renderControls();
  }

  function renderRoundResult() {
    const r = state.roundResult;
    if (!r) {
      el.roundResultBanner.hidden = true;
      return;
    }
    el.roundResultBanner.hidden = false;
    el.roundResultBanner.className = 'round-result-pill result-' + r.tone;
    el.roundResultIcon.textContent = r.icon;
    el.roundResultHeadline.textContent = r.headline;
    el.roundResultDetail.textContent = r.detail;
  }

  function renderHeaderAndStats() {
    const r = engine.rules;
    const parts = [
      r.decks + (r.decks === 1 ? ' Deck' : ' Decks'),
      r.dealerHitsSoft17 ? 'H17' : 'S17',
      r.european ? 'European (ENHC)' : 'US Peek',
      r.das ? 'DAS' : 'No DAS',
      r.surrender ? 'Surrender' : 'No Surrender',
    ];
    if (r.dealFocus === 'pairs') {
      parts.push('Deal: Pairs');
    } else if (r.dealFocus === 'soft') {
      parts.push('Deal: With Ace');
    }
    el.rulesSummary.textContent = parts.join(' · ');
    el.feltRuleText.textContent =
      (r.dealerHitsSoft17 ? 'DEALER HITS SOFT 17' : 'DEALER STANDS ON ALL 17s') +
      (r.european ? ' · NO HOLE CARD' : '');
    el.shoeCountText.textContent = engine.shoe.length + ' cards left';
    syncDealModeToggle();

    el.bankrollValue.textContent = formatMoney(engine.bankroll);
    if (state.stats.total > 0) {
      const pct = Math.round((state.stats.correct / state.stats.total) * 100);
      el.accuracyValue.textContent = pct + '%';
      el.accuracyValue.title =
        state.stats.correct +
        ' correct out of ' +
        state.stats.total +
        ' unassisted decisions (' +
        state.stats.hints +
        ' hints used)';
    } else {
      el.accuracyValue.textContent = '—';
      el.accuracyValue.title = 'No decisions recorded yet';
    }
    el.streakValue.textContent = String(state.stats.streak);
    el.mistakesValue.textContent = String(state.stats.mistakes);
    el.openMistakesBtn.classList.toggle('has-mistakes', state.stats.mistakes > 0);
  }

  function createCardElement(card, faceDown) {
    const isRed = card.suit === '♥' || card.suit === '♦';
    const wrapper = document.createElement('div');
    wrapper.className = 'playing-card';
    if (faceDown) wrapper.classList.add('is-face-down');

    if (card._uid && !state.animatedCardUids.has(card._uid)) {
      wrapper.classList.add('card-enter');
      state.animatedCardUids.add(card._uid);
    }

    const inner = document.createElement('div');
    inner.className = 'card-inner';

    const front = document.createElement('div');
    front.className = 'card-face card-front' + (isRed ? ' is-red' : '');
    front.innerHTML =
      '<div class="card-corner">' +
        '<span class="card-rank">' + card.rank + '</span>' +
        '<span class="card-suit-sm">' + card.suit + '</span>' +
      '</div>' +
      '<div class="card-center-pip">' + card.suit + '</div>' +
      '<div class="card-corner card-corner-bottom">' +
        '<span class="card-rank">' + card.rank + '</span>' +
        '<span class="card-suit-sm">' + card.suit + '</span>' +
      '</div>';

    const back = document.createElement('div');
    back.className = 'card-face card-back';

    inner.appendChild(front);
    inner.appendChild(back);
    wrapper.appendChild(inner);
    return wrapper;
  }

  function renderDealer() {
    el.dealerCards.innerHTML = '';
    if (engine.dealerCards.length === 0) {
      el.dealerScore.hidden = true;
      el.dealerCards.innerHTML = '<div class="empty-slot-placeholder">Dealer cards</div>';
      return;
    }

    el.dealerScore.hidden = false;
    el.dealerScore.className = 'score-badge';

    if (engine.dealerHoleRevealed) {
      const dEval = EngineMod.evaluateHand(engine.dealerCards, false);
      if (dEval.isBlackjack) {
        el.dealerScore.textContent = 'BJ';
        el.dealerScore.classList.add('score-bj');
      } else if (dEval.isBust) {
        el.dealerScore.textContent = dEval.total + ' Bust';
        el.dealerScore.classList.add('score-bust');
      } else {
        el.dealerScore.textContent = String(dEval.total);
      }
    } else {
      const upVal = Strategy.cardNumericValue(engine.dealerCards[0].rank);
      el.dealerScore.textContent = engine.dealerCards[0].rank === 'A' ? '11' : String(upVal);
    }

    const justRevealed = engine.dealerHoleRevealed && !state.prevDealerHoleRevealed;

    for (let i = 0; i < engine.dealerCards.length; i++) {
      const card = engine.dealerCards[i];
      const isHole = i === 1;
      const startFaceDown = isHole && (!engine.dealerHoleRevealed || justRevealed);
      const cardEl = createCardElement(card, startFaceDown);
      el.dealerCards.appendChild(cardEl);

      if (isHole && justRevealed) {
        // Trigger smooth 3D CSS flip on next frame
        requestAnimationFrame(function () {
          requestAnimationFrame(function () {
            cardEl.classList.remove('is-face-down');
          });
        });
      }
    }

    state.prevDealerHoleRevealed = engine.dealerHoleRevealed;
  }

  function formatPlayerScore(ev, isActive) {
    if (ev.isBlackjack) return { text: 'Blackjack', cls: 'score-bj' };
    if (ev.isBust) return { text: ev.total + ' Bust', cls: 'score-bust' };
    if (ev.isSoft && isActive && ev.total < 21) {
      return { text: (ev.total - 10) + ' / ' + ev.total, cls: '' };
    }
    return { text: String(ev.total), cls: '' };
  }

  function formatOutcomePill(hand) {
    if (!hand.outcome) return null;
    if (hand.outcome === 'blackjack') {
      return { text: 'Blackjack +' + formatMoney(hand.net), cls: 'outcome-blackjack' };
    }
    if (hand.outcome === 'win') {
      return { text: 'Win +' + formatMoney(hand.net), cls: 'outcome-win' };
    }
    if (hand.outcome === 'push') {
      return { text: 'Push', cls: 'outcome-push' };
    }
    if (hand.outcome === 'surrender') {
      return { text: 'Surrender ' + formatMoney(hand.net), cls: 'outcome-surrender' };
    }
    if (hand.outcome === 'bust') {
      return { text: 'Bust ' + formatMoney(hand.net), cls: 'outcome-bust' };
    }
    return { text: 'Lose ' + formatMoney(hand.net), cls: 'outcome-lose' };
  }

  function renderPlayerHands() {
    el.playerHands.innerHTML = '';
    el.playerHands.classList.toggle('many-hands', engine.hands.length >= 3);

    if (engine.hands.length === 0) {
      el.playerHands.innerHTML = '<div class="empty-slot-placeholder">Your hand</div>';
      return;
    }

    for (let i = 0; i < engine.hands.length; i++) {
      const hand = engine.hands[i];
      const ev = EngineMod.evaluateHand(hand.cards, hand.isFromSplit);
      const isActive = engine.phase === 'player' && i === engine.activeHandIndex;
      const isDimmed = engine.phase === 'player' && engine.hands.length > 1 && !isActive;

      const box = document.createElement('div');
      box.className = 'player-hand-box';
      if (isActive) box.classList.add('is-active');
      if (isDimmed) box.classList.add('is-dimmed');

      if (isActive && engine.hands.length > 1) {
        const pointer = document.createElement('div');
        pointer.className = 'active-pointer';
        pointer.textContent = 'Hand ' + (i + 1) + ' of ' + engine.hands.length;
        box.appendChild(pointer);
      }

      const cardsRow = document.createElement('div');
      cardsRow.className = 'cards-row';
      for (let c = 0; c < hand.cards.length; c++) {
        cardsRow.appendChild(createCardElement(hand.cards[c], false));
      }
      box.appendChild(cardsRow);

      const meta = document.createElement('div');
      meta.className = 'hand-meta-row';

      const scoreInfo = formatPlayerScore(ev, isActive);
      const scoreBadge = document.createElement('span');
      scoreBadge.className = 'score-badge' + (scoreInfo.cls ? ' ' + scoreInfo.cls : '');
      scoreBadge.textContent = scoreInfo.text;
      meta.appendChild(scoreBadge);

      const betTag = document.createElement('span');
      betTag.className = 'bet-chip-tag';
      betTag.textContent = formatMoney(hand.bet) + (hand.isDoubled ? ' (2×)' : '');
      meta.appendChild(betTag);

      const outcome = formatOutcomePill(hand);
      if (outcome) {
        const outPill = document.createElement('span');
        outPill.className = 'outcome-pill ' + outcome.cls;
        outPill.textContent = outcome.text;
        meta.appendChild(outPill);
      }

      box.appendChild(meta);
      el.playerHands.appendChild(box);
    }
  }

  function renderCoach() {
    const c = state.coach;
    el.coachBanner.className = 'coach-card coach-' + c.tone;
    if (c.shake) {
      void el.coachBanner.offsetWidth;
      el.coachBanner.classList.add('coach-shake');
      c.shake = false;
    }

    el.coachIcon.textContent = c.icon;
    el.coachHeadline.innerHTML = '';

    if (c.code && Strategy.CODE_META[c.code]) {
      const pill = document.createElement('span');
      pill.className = 'code-pill ' + Strategy.CODE_META[c.code].cssClass;
      pill.textContent = c.code;
      el.coachHeadline.appendChild(pill);
    }

    const textSpan = document.createElement('span');
    textSpan.textContent = c.headline;
    el.coachHeadline.appendChild(textSpan);

    el.coachDetail.textContent = c.detail;
    el.coachActions.hidden = !c.chartFocus;
  }

  function renderControls() {
    const isBetting = engine.phase === 'betting' || engine.phase === 'settled';
    const isPlayer = engine.phase === 'player';

    el.bettingPanel.hidden = !isBetting;
    el.actionPanel.hidden = !isPlayer;

    if (isBetting) {
      const maxBet = Math.floor(engine.bankroll);
      if (state.stagedBet > maxBet) state.stagedBet = maxBet;
      el.stagedBetValue.textContent = formatMoney(state.stagedBet);

      const chipButtons = el.bettingPanel.querySelectorAll('.chip');
      for (let i = 0; i < chipButtons.length; i++) {
        const val = parseInt(chipButtons[i].getAttribute('data-chip'), 10);
        chipButtons[i].disabled = state.stagedBet + val > maxBet && state.stagedBet >= maxBet;
      }

      el.betClearBtn.disabled = state.stagedBet <= 0;
      el.betHalfBtn.disabled = state.stagedBet < 2;
      el.betDoubleBtn.disabled = state.stagedBet <= 0 || state.stagedBet >= maxBet;

      const broke = maxBet < 1;
      el.refillBtn.hidden = !broke;
      el.dealBtn.hidden = broke;
      el.dealBtn.disabled = state.stagedBet <= 0 || state.stagedBet > maxBet;
      el.dealBtnLabel.textContent =
        engine.phase === 'settled' ? 'Deal Again (' + formatMoney(state.stagedBet) + ')' : 'Deal';
    }

    if (isPlayer) {
      const avail = engine.getAvailableActions(engine.activeHandIndex);
      const map = [
        { btn: el.btnHit, key: 'hit', reason: '' },
        { btn: el.btnStand, key: 'stand', reason: '' },
        { btn: el.btnDouble, key: 'double', reason: avail.doubleReason },
        { btn: el.btnSplit, key: 'split', reason: avail.splitReason },
        { btn: el.btnSurrender, key: 'surrender', reason: avail.surrenderReason },
      ];
      el.btnSurrender.hidden = !engine.rules.surrender;
      for (let i = 0; i < map.length; i++) {
        const item = map[i];
        item.btn.disabled = !avail[item.key];
        item.btn.title = avail[item.key] ? '' : item.reason;
        item.btn.classList.toggle('is-hinted', state.hintActive && state.hintedAction === item.key);
      }
    }
  }

  // ---- Interactive Strategy Chart Modal ----
  function openChartModal(focus) {
    let activeFocus = focus || null;

    // If opened directly via Chart button during a player turn, highlight the current hand cell
    if (!activeFocus && engine.phase === 'player') {
      const rec = engine.getCurrentRecommendation();
      if (rec) {
        activeFocus = {
          section: rec.section,
          rowKey: rec.rowKey,
          dealerKey: rec.dealerKey,
          summary:
            'Current hand: ' +
            rec.handLabel +
            ' vs Dealer ' +
            rec.dealerLabel +
            ' → ' +
            rec.actionLabel +
            ' (' +
            rec.code +
            ')',
        };
      }
    }

    renderStrategyChartTable(activeFocus);
    el.chartModal.hidden = false;
  }

  function renderStrategyChartTable(focus) {
    const isH17 = !!engine.rules.dealerHitsSoft17;
    const isEuropean = !!engine.rules.european;
    const allowSurrender = !!engine.rules.surrender;
    const rows = Strategy.getChartRows(isH17, isEuropean, allowSurrender);
    const cols = Strategy.DEALER_COLUMNS;

    el.legendRH.hidden = !allowSurrender;
    el.legendRS.hidden = !(allowSurrender && isH17);
    el.legendRP.hidden = !(allowSurrender && isH17 && !isEuropean);

    const table = document.createElement('table');
    table.className = 'strategy-table';

    const thead = document.createElement('thead');
    const trTop = document.createElement('tr');
    const thCorner = document.createElement('th');
    thCorner.rowSpan = 2;
    thCorner.textContent = 'HAND';
    trTop.appendChild(thCorner);

    const thDealer = document.createElement('th');
    thDealer.colSpan = cols.length;
    thDealer.className = 'dealer-banner';
    thDealer.textContent = "DEALER'S CARD";
    trTop.appendChild(thDealer);
    thead.appendChild(trTop);

    const trCols = document.createElement('tr');
    for (let c = 0; c < cols.length; c++) {
      const th = document.createElement('th');
      th.textContent = cols[c];
      if (focus && focus.dealerKey === cols[c]) {
        th.classList.add('is-col-focus');
      }
      trCols.appendChild(th);
    }
    thead.appendChild(trCols);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    let prevSection = null;

    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      const tr = document.createElement('tr');
      if (prevSection && prevSection !== row.section) {
        tr.classList.add('section-divider');
      }
      prevSection = row.section;

      const isRowMatch = focus && focus.section === row.section && focus.rowKey === row.rowKey;

      const th = document.createElement('th');
      th.className = 'row-head';
      if (isRowMatch) th.classList.add('is-row-focus');
      th.textContent = row.label;
      th.title = row.tooltip;
      tr.appendChild(th);

      for (let c = 0; c < cols.length; c++) {
        const code = row.cells[c];
        const meta = Strategy.CODE_META[code];
        const td = document.createElement('td');
        td.className = meta.cssClass;
        td.textContent = code;
        td.title = row.tooltip + ' vs Dealer ' + cols[c] + ' → ' + code + ' (' + meta.label + ')';

        if (isRowMatch && focus.dealerKey === cols[c]) {
          td.classList.add('is-cell-focus');
        }
        tr.appendChild(td);
      }

      tbody.appendChild(tr);
    }

    table.appendChild(tbody);
    el.strategyChartContainer.innerHTML = '';
    el.strategyChartContainer.appendChild(table);

    const modeTag =
      (isH17 ? 'H17' : 'S17') +
      ' · ' +
      (isEuropean ? 'European (ENHC)' : 'US Peek') +
      (allowSurrender ? '' : ' · No Surrender');
    if (focus && focus.summary) {
      el.chartFocusSubtitle.textContent = modeTag + ' · Highlighted: ' + focus.summary;
      el.chartActiveCallout.textContent = focus.summary;
      el.chartActiveCallout.hidden = false;
    } else {
      el.chartFocusSubtitle.textContent = 'Optimal multi-deck basic strategy · ' + modeTag;
      el.chartActiveCallout.hidden = true;
    }
  }

  // ---- Mistake Log Modal ----
  function openMistakesModal() {
    el.mistakesList.innerHTML = '';
    el.mistakesSubtitle.textContent =
      state.stats.total > 0
        ? state.stats.correct +
          ' / ' +
          state.stats.total +
          ' correct (' +
          Math.round((state.stats.correct / state.stats.total) * 100) +
          '%), ' +
          state.stats.hints +
          ' hints used'
        : 'No decisions recorded yet';

    if (state.mistakeLog.length === 0) {
      el.mistakesList.innerHTML =
        '<div class="mistakes-empty">No mistakes logged this session — clean play!</div>';
    } else {
      for (let i = 0; i < state.mistakeLog.length; i++) {
        const item = state.mistakeLog[i];
        const row = document.createElement('div');
        row.className = 'mistake-item';

        const info = document.createElement('div');
        info.className = 'mistake-item-info';

        const pillCls = Strategy.CODE_META[item.code] ? Strategy.CODE_META[item.code].cssClass : 'code-h';
        info.innerHTML =
          '<div class="mistake-item-title">' +
            '<span class="code-pill ' + pillCls + '">' + item.code + '</span>' +
            '<span>' + item.handLabel + ' [' + item.handCards + '] vs Dealer ' + item.dealerCard + '</span>' +
          '</div>' +
          '<div class="mistake-item-sub">' +
            'Played <span class="mistake-wrong">' + item.chosenAction + '</span> · ' +
            'Should <span class="mistake-right">' + item.correctAction + '</span> — ' +
            item.reason +
          '</div>';

        const viewBtn = document.createElement('button');
        viewBtn.type = 'button';
        viewBtn.className = 'coach-link-btn';
        viewBtn.textContent = 'Chart';
        viewBtn.addEventListener('click', function () {
          closeModal('mistakesModal');
          openChartModal({
            section: item.section,
            rowKey: item.rowKey,
            dealerKey: item.dealerKey,
            summary:
              item.handLabel +
              ' vs Dealer ' +
              item.dealerLabel +
              ' → ' +
              item.correctAction +
              ' (' +
              item.code +
              ')',
          });
        });

        row.appendChild(info);
        row.appendChild(viewBtn);
        el.mistakesList.appendChild(row);
      }
    }

    el.mistakesModal.hidden = false;
  }

  // ---- Settings Modal ----
  function syncDealModeToggle() {
    if (!el.dealModeToggle) return;
    const mode = state.settings.dealFocus || 'all';
    const buttons = el.dealModeToggle.querySelectorAll('.deal-mode-btn');
    for (let i = 0; i < buttons.length; i++) {
      const active = buttons[i].getAttribute('data-deal-mode') === mode;
      buttons[i].classList.toggle('is-active', active);
      buttons[i].setAttribute('aria-checked', active ? 'true' : 'false');
    }
  }

  function setDealFocus(mode) {
    if (mode !== 'all' && mode !== 'pairs' && mode !== 'soft') return;
    state.settings.dealFocus = mode;
    el.optDealFocus.value = mode;
    engine.updateRules({ dealFocus: mode });
    savePersisted();
    renderHeaderAndStats();
  }

  function syncSettingsInputs() {
    el.optStrictMode.checked = !!state.settings.strictMode;
    el.optShowCorrect.checked = !!state.settings.showCorrect;
    el.optSound.checked = !!state.settings.sound;
    el.optDealFocus.value = state.settings.dealFocus;
    el.optDecks.value = String(state.settings.decks);
    el.optDas.checked = !!state.settings.das;
    el.optSurrender.checked = !!state.settings.surrender;
    el.optH17.checked = !!state.settings.dealerHitsSoft17;
    el.optEuropean.checked = !!state.settings.european;
  }

  function applySettingsFromInputs() {
    state.settings.strictMode = el.optStrictMode.checked;
    state.settings.showCorrect = el.optShowCorrect.checked;
    state.settings.sound = el.optSound.checked;
    state.settings.dealFocus = el.optDealFocus.value;
    state.settings.decks = parseInt(el.optDecks.value, 10) || 6;
    state.settings.das = el.optDas.checked;
    state.settings.surrender = el.optSurrender.checked;
    state.settings.dealerHitsSoft17 = el.optH17.checked;
    state.settings.european = el.optEuropean.checked;

    Audio.setEnabled(state.settings.sound);
  if (
    state.settings.dealFocus !== 'all' &&
    state.settings.dealFocus !== 'pairs' &&
    state.settings.dealFocus !== 'soft'
  ) {
    state.settings.dealFocus = 'all';
  }
    engine.updateRules({
      decks: state.settings.decks,
      das: state.settings.das,
      surrender: state.settings.surrender,
      dealerHitsSoft17: state.settings.dealerHitsSoft17,
      european: state.settings.european,
      dealFocus: state.settings.dealFocus,
    });

    // If a hint was open during an active hand, refresh it under the updated rules!
    if (engine.phase === 'player' && state.hintActive) {
      const rec = engine.getCurrentRecommendation();
      if (rec) {
        state.hintedAction = rec.action;
        setCoach({
          tone: 'hint',
          icon: '?',
          headline: 'Correct play: ' + rec.actionLabel,
          detail: rec.reason,
          code: rec.code,
          chartFocus: {
            section: rec.section,
            rowKey: rec.rowKey,
            dealerKey: rec.dealerKey,
            summary:
              rec.handLabel + ' vs Dealer ' + rec.dealerLabel + ' → ' + rec.actionLabel + ' (' + rec.code + ')',
          },
        });
      }
    }

    savePersisted();
    renderAll();
  }

  function resetStats() {
    state.stats = { total: 0, correct: 0, mistakes: 0, hints: 0, streak: 0 };
    state.mistakeLog = [];
    savePersisted();
    renderHeaderAndStats();
  }

  function resetBankroll() {
    engine.bankroll = 1000;
    if (engine.phase === 'betting' || engine.phase === 'settled') {
      state.stagedBet = 25;
    }
    savePersisted();
    renderAll();
  }

  function closeModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.hidden = true;
  }

  function anyModalOpen() {
    return !el.chartModal.hidden || !el.mistakesModal.hidden || !el.settingsModal.hidden;
  }

  if (el.dealModeToggle) {
    el.dealModeToggle.querySelectorAll('.deal-mode-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        Audio.playChip();
        setDealFocus(btn.getAttribute('data-deal-mode'));
      });
    });
  }

  // ---- Event Wiring ----
  document.querySelectorAll('.chip').forEach(function (btn) {
    btn.addEventListener('click', function () {
      addChip(parseInt(btn.getAttribute('data-chip'), 10));
    });
  });

  el.betClearBtn.addEventListener('click', function () {
    state.stagedBet = 0;
    renderControls();
  });

  el.betHalfBtn.addEventListener('click', function () {
    Audio.playChip();
    state.stagedBet = Math.max(1, Math.floor(state.stagedBet / 2));
    renderControls();
  });

  el.betDoubleBtn.addEventListener('click', function () {
    Audio.playChip();
    const maxBet = Math.floor(engine.bankroll);
    state.stagedBet = Math.min(maxBet, state.stagedBet * 2);
    renderControls();
  });

  el.dealBtn.addEventListener('click', dealNewHand);
  el.refillBtn.addEventListener('click', resetBankroll);

  el.btnHit.addEventListener('click', function () { handlePlayerAction('hit'); });
  el.btnStand.addEventListener('click', function () { handlePlayerAction('stand'); });
  el.btnDouble.addEventListener('click', function () { handlePlayerAction('double'); });
  el.btnSplit.addEventListener('click', function () { handlePlayerAction('split'); });
  el.btnSurrender.addEventListener('click', function () { handlePlayerAction('surrender'); });
  el.btnHint.addEventListener('click', handleHint);

  el.coachViewChartBtn.addEventListener('click', function () {
    openChartModal(state.coach.chartFocus);
  });

  el.openChartBtn.addEventListener('click', function () {
    openChartModal(null);
  });

  el.openMistakesBtn.addEventListener('click', openMistakesModal);

  el.openSettingsBtn.addEventListener('click', function () {
    syncSettingsInputs();
    el.settingsModal.hidden = false;
  });

  el.clearStatsBtn.addEventListener('click', function () {
    resetStats();
    openMistakesModal();
  });

  el.resetBankrollBtn.addEventListener('click', resetBankroll);
  el.resetStatsSettingsBtn.addEventListener('click', resetStats);

  [
    el.optStrictMode,
    el.optShowCorrect,
    el.optSound,
    el.optDealFocus,
    el.optDecks,
    el.optDas,
    el.optSurrender,
    el.optH17,
    el.optEuropean,
  ].forEach(function (input) {
    input.addEventListener('change', applySettingsFromInputs);
  });

  document.querySelectorAll('[data-close-modal]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      closeModal(btn.getAttribute('data-close-modal'));
    });
  });

  [el.chartModal, el.mistakesModal, el.settingsModal].forEach(function (backdrop) {
    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop) {
        backdrop.hidden = true;
      }
    });
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

    if (e.key === 'Escape') {
      closeModal('chartModal');
      closeModal('mistakesModal');
      closeModal('settingsModal');
      return;
    }

    const key = e.key.toLowerCase();

    if (key === 'c') {
      e.preventDefault();
      if (!el.chartModal.hidden) {
        closeModal('chartModal');
      } else {
        closeModal('mistakesModal');
        closeModal('settingsModal');
        openChartModal(null);
      }
      return;
    }

    if (anyModalOpen()) return;

    if (engine.phase === 'betting' || engine.phase === 'settled') {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        dealNewHand();
      }
      return;
    }

    if (engine.phase === 'player') {
      if (key === 'h') { e.preventDefault(); handlePlayerAction('hit'); }
      else if (key === 's') { e.preventDefault(); handlePlayerAction('stand'); }
      else if (key === 'd') { e.preventDefault(); handlePlayerAction('double'); }
      else if (key === 'p') { e.preventDefault(); handlePlayerAction('split'); }
      else if (key === 'r') { e.preventDefault(); handlePlayerAction('surrender'); }
      else if (e.key === '?' || key === 'i') { e.preventDefault(); handleHint(); }
    }
  });

  // Expose light debug hooks for verification without polluting global namespace
  window.__blackjackDebug = {
    engine: engine,
    state: state,
    renderAll: renderAll,
    handleHint: handleHint,
    handlePlayerAction: handlePlayerAction,
    dealNewHand: dealNewHand,
  };

  syncSettingsInputs();
  renderAll();
})();
