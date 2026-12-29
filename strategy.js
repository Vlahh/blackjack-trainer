(function (root) {
  'use strict';

  const DEALER_COLUMNS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'A'];

  // Exact optimal 4-8+ deck S17 Basic Strategy (US Peek, DAS, Late Surrender).
  const HARD_TABLE_S17 = {
    8:  ['H',   'H',   'H',   'H',   'H',   'H',   'H',   'H',   'H',   'H'],
    9:  ['H',   'D/H', 'D/H', 'D/H', 'D/H', 'H',   'H',   'H',   'H',   'H'],
    10: ['D/H', 'D/H', 'D/H', 'D/H', 'D/H', 'D/H', 'D/H', 'D/H', 'H',   'H'],
    11: ['D/H', 'D/H', 'D/H', 'D/H', 'D/H', 'D/H', 'D/H', 'D/H', 'D/H', 'H'],
    12: ['H',   'H',   'S',   'S',   'S',   'H',   'H',   'H',   'H',   'H'],
    13: ['S',   'S',   'S',   'S',   'S',   'H',   'H',   'H',   'H',   'H'],
    14: ['S',   'S',   'S',   'S',   'S',   'H',   'H',   'H',   'H',   'H'],
    15: ['S',   'S',   'S',   'S',   'S',   'H',   'H',   'H',   'R/H', 'H'],
    16: ['S',   'S',   'S',   'S',   'S',   'H',   'H',   'R/H', 'R/H', 'R/H'],
    17: ['S',   'S',   'S',   'S',   'S',   'S',   'S',   'S',   'S',   'S'],
  };

  // Keyed by soft total: 13 (A,2) through 19 (A,8)
  const SOFT_TABLE_S17 = {
    13: ['H',   'H',   'H',   'D/H', 'D/H', 'H',   'H',   'H',   'H',   'H'],
    14: ['H',   'H',   'H',   'D/H', 'D/H', 'H',   'H',   'H',   'H',   'H'],
    15: ['H',   'H',   'D/H', 'D/H', 'D/H', 'H',   'H',   'H',   'H',   'H'],
    16: ['H',   'H',   'D/H', 'D/H', 'D/H', 'H',   'H',   'H',   'H',   'H'],
    17: ['H',   'D/H', 'D/H', 'D/H', 'D/H', 'H',   'H',   'H',   'H',   'H'],
    18: ['S',   'D/S', 'D/S', 'D/S', 'D/S', 'S',   'S',   'H',   'H',   'H'],
    19: ['S',   'S',   'S',   'S',   'S',   'S',   'S',   'S',   'S',   'S'],
  };

  // Keyed by pair value ('2'..'9', '10', 'A')
  const PAIR_TABLE_S17 = {
    '2':  ['P/H', 'P/H', 'P',   'P',   'P',   'P',   'H',   'H',   'H',   'H'],
    '3':  ['P/H', 'P/H', 'P',   'P',   'P',   'P',   'H',   'H',   'H',   'H'],
    '4':  ['H',   'H',   'H',   'P/H', 'P/H', 'H',   'H',   'H',   'H',   'H'],
    '5':  ['D/H', 'D/H', 'D/H', 'D/H', 'D/H', 'D/H', 'D/H', 'D/H', 'H',   'H'],
    '6':  ['P/H', 'P',   'P',   'P',   'P',   'H',   'H',   'H',   'H',   'H'],
    '7':  ['P',   'P',   'P',   'P',   'P',   'P',   'H',   'H',   'H',   'H'],
    '8':  ['P',   'P',   'P',   'P',   'P',   'P',   'P',   'P',   'P',   'P'],
    '9':  ['P',   'P',   'P',   'P',   'P',   'S',   'P',   'P',   'S',   'S'],
    '10': ['S',   'S',   'S',   'S',   'S',   'S',   'S',   'S',   'S',   'S'],
    'A':  ['P',   'P',   'P',   'P',   'P',   'P',   'P',   'P',   'P',   'P'],
  };

  function cloneTable(tbl) {
    const out = {};
    const keys = Object.keys(tbl);
    for (let i = 0; i < keys.length; i++) {
      out[keys[i]] = tbl[keys[i]].slice();
    }
    return out;
  }

  function buildTables(dealerHitsSoft17, european, surrender) {
    const hard = cloneTable(HARD_TABLE_S17);
    const soft = cloneTable(SOFT_TABLE_S17);
    const pair = cloneTable(PAIR_TABLE_S17);

    // 1. Apply H17 shifts (6 cells vs S17)
    if (dealerHitsSoft17) {
      hard[11][9] = 'D/H'; // 11 vs A
      hard[15][9] = 'R/H'; // 15 vs A
      hard[17][9] = 'R/S'; // 17 vs A
      soft[18][0] = 'D/S'; // A,7 vs 2
      soft[19][4] = 'D/S'; // A,8 vs 6
      pair['8'][9] = 'R/P'; // 8,8 vs A
    }

    // 2. Apply European No-Hole-Card (ENHC) shifts:
    // Because doubles and splits lose to an unpeeked dealer Blackjack,
    // never double 11 vs 10/A, never split 8,8 vs 10/A, and never split A,A vs A.
    if (european) {
      hard[11][8] = 'H';   // 11 vs 10 -> Hit
      hard[11][9] = 'H';   // 11 vs A  -> Hit (even under H17)
      pair['8'][8] = 'R/H'; // 8,8 vs 10 -> Surrender if allowed, else Hit
      pair['8'][9] = 'R/H'; // 8,8 vs A  -> Surrender if allowed, else Hit
      pair['A'][9] = 'H';   // A,A vs A  -> Hit
    }

    // 3. When Surrender is disabled in table rules, remove all surrender codes
    if (surrender === false) {
      stripSurrender(hard);
      stripSurrender(soft);
      stripSurrender(pair);
    }

    return { hard, soft, pair };
  }

  function stripSurrender(tbl) {
    const keys = Object.keys(tbl);
    for (let i = 0; i < keys.length; i++) {
      const row = tbl[keys[i]];
      for (let j = 0; j < row.length; j++) {
        if (row[j] === 'R/H') row[j] = 'H';
        else if (row[j] === 'R/S') row[j] = 'S';
        else if (row[j] === 'R/P') row[j] = 'P';
      }
    }
  }

  const TABLES_CACHE = {
    s17_us_surr:     buildTables(false, false, true),
    h17_us_surr:     buildTables(true, false, true),
    s17_enhc_surr:   buildTables(false, true, true),
    h17_enhc_surr:   buildTables(true, true, true),
    s17_us_nosurr:   buildTables(false, false, false),
    h17_us_nosurr:   buildTables(true, false, false),
    s17_enhc_nosurr: buildTables(false, true, false),
    h17_enhc_nosurr: buildTables(true, true, false),
  };

  function getTables(dealerHitsSoft17, european, surrender) {
    const allowSurr = surrender !== false;
    const key =
      (dealerHitsSoft17 ? 'h17_' : 's17_') +
      (european ? 'enhc_' : 'us_') +
      (allowSurr ? 'surr' : 'nosurr');
    return TABLES_CACHE[key];
  }

  const CODE_META = {
    'H':   { label: 'Hit',                                  cssClass: 'code-h' },
    'S':   { label: 'Stand',                                cssClass: 'code-s' },
    'P':   { label: 'Split',                                cssClass: 'code-p' },
    'D/H': { label: 'Double if allowed, otherwise Hit',     cssClass: 'code-dh' },
    'D/S': { label: 'Double if allowed, otherwise Stand',   cssClass: 'code-ds' },
    'P/H': { label: 'Split if DAS allowed, otherwise Hit',  cssClass: 'code-ph' },
    'R/H': { label: 'Surrender if allowed, otherwise Hit',  cssClass: 'code-rh' },
    'R/S': { label: 'Surrender if allowed, otherwise Stand', cssClass: 'code-rs' },
    'R/P': { label: 'Surrender if allowed, otherwise Split', cssClass: 'code-rp' },
  };

  const ACTION_LABELS = {
    hit: 'Hit',
    stand: 'Stand',
    double: 'Double',
    split: 'Split',
    surrender: 'Surrender',
  };

  function cardNumericValue(rank) {
    if (rank === 'A') return 11;
    if (rank === 'K' || rank === 'Q' || rank === 'J' || rank === '10') return 10;
    return parseInt(rank, 10);
  }

  function normalizeDealerKey(cardOrRank) {
    const rank = typeof cardOrRank === 'string' ? cardOrRank : cardOrRank.rank;
    if (rank === 'A') return 'A';
    if (rank === 'K' || rank === 'Q' || rank === 'J' || rank === '10') return '10';
    return String(rank);
  }

  function normalizePairKey(card) {
    if (card.rank === 'A') return 'A';
    if (card.rank === 'K' || card.rank === 'Q' || card.rank === 'J' || card.rank === '10') return '10';
    return String(card.rank);
  }

  function evaluateCards(cards) {
    let total = 0;
    let aces = 0;
    for (let i = 0; i < cards.length; i++) {
      const val = cardNumericValue(cards[i].rank);
      total += val;
      if (cards[i].rank === 'A') aces++;
    }
    while (total > 21 && aces > 0) {
      total -= 10;
      aces--;
    }
    const isSoft = aces > 0 && total <= 21;
    const isPair =
      cards.length === 2 &&
      cardNumericValue(cards[0].rank) === cardNumericValue(cards[1].rank);

    return {
      total,
      isSoft,
      isPair,
      pairKey: isPair ? normalizePairKey(cards[0]) : null,
    };
  }

  function formatHandSummary(evalInfo) {
    if (evalInfo.isPair) {
      const k = evalInfo.pairKey;
      return 'Pair of ' + (k === 'A' ? 'Aces' : k + 's') + ' (' + k + ',' + k + ')';
    }
    if (evalInfo.isSoft) {
      const other = evalInfo.total - 11;
      const chartTag = other >= 2 && other <= 8 ? ' (A,' + other + ')' : '';
      return 'Soft ' + evalInfo.total + chartTag;
    }
    return 'Hard ' + evalInfo.total;
  }

  /**
   * Computes the exact Basic Strategy recommendation for a player's current hand.
   * @param {Object} hand - { cards: Array<{rank, suit}>, isFromSplit?: boolean }
   * @param {Object|string} dealerUpcard - Card object or rank string
   * @param {Object} context - { canDouble, canSplit, canSurrender, das, dealerHitsSoft17, european, doubleReason?, splitReason?, surrenderReason? }
   */
  function getRecommendation(hand, dealerUpcard, context) {
    const ctx = Object.assign(
      {
        canDouble: true,
        canSplit: true,
        canSurrender: true,
        das: true,
        surrender: true,
        dealerHitsSoft17: false,
        european: false,
        doubleReason: '',
        splitReason: '',
        surrenderReason: '',
      },
      context || {}
    );

    const tables = getTables(ctx.dealerHitsSoft17, ctx.european, ctx.surrender);
    const cards = hand.cards || [];
    const evalInfo = evaluateCards(cards);
    const dealerKey = normalizeDealerKey(dealerUpcard);
    const colIdx = DEALER_COLUMNS.indexOf(dealerKey);
    if (colIdx === -1) {
      throw new Error('Invalid dealer upcard: ' + dealerKey);
    }

    const handLabel = formatHandSummary(evalInfo);
    const dealerLabel = dealerKey === 'A' ? 'Ace' : dealerKey;

    // 1. Check Pair Table first when holding a 2-card pair
    if (evalInfo.isPair) {
      const pairKey = evalInfo.pairKey;
      const code = tables.pair[pairKey][colIdx];
      const rowKey = pairKey + ',' + pairKey;

      if (code === 'R/H') {
        if (ctx.canSurrender) {
          return buildResult({
            action: 'surrender',
            code,
            section: 'pair',
            rowKey,
            dealerKey,
            handLabel,
            dealerLabel,
            reason:
              handLabel +
              ' vs Dealer ' +
              dealerLabel +
              ': Under European (ENHC) rules, Surrender instead of risking a split bet to dealer Blackjack.',
          });
        }
        const why = ctx.surrenderReason || 'Surrender is not available here';
        return buildResult({
          action: 'hit',
          code,
          section: 'pair',
          rowKey,
          dealerKey,
          handLabel,
          dealerLabel,
          reason:
            handLabel +
            ' vs Dealer ' +
            dealerLabel +
            ': Under European (ENHC) rules, do not split vs ' +
            dealerLabel +
            ' (' +
            why +
            '), so Hit.',
        });
      } else if (code === 'R/P') {
        if (ctx.canSurrender) {
          return buildResult({
            action: 'surrender',
            code,
            section: 'pair',
            rowKey,
            dealerKey,
            handLabel,
            dealerLabel,
            reason:
              handLabel +
              ' vs Dealer ' +
              dealerLabel +
              ': Under H17, Surrender is optimal when available.',
          });
        }
        if (ctx.canSplit) {
          const why = ctx.surrenderReason || 'Surrender is not available here';
          return buildResult({
            action: 'split',
            code,
            section: 'pair',
            rowKey,
            dealerKey,
            handLabel,
            dealerLabel,
            reason: handLabel + ' vs Dealer ' + dealerLabel + ': ' + why + ', so Split.',
          });
        }
        // Cannot surrender or split: fall through to Hard/Soft total
      } else if (code === 'P') {
        if (ctx.canSplit) {
          return buildResult({
            action: 'split',
            code,
            section: 'pair',
            rowKey,
            dealerKey,
            handLabel,
            dealerLabel,
            reason: handLabel + ' vs Dealer ' + dealerLabel + ': Always split.',
          });
        }
        // Cannot split (e.g. max split hands or low chips): fall through to Soft/Hard total
      } else if (code === 'P/H') {
        if (ctx.das && ctx.canSplit) {
          return buildResult({
            action: 'split',
            code,
            section: 'pair',
            rowKey,
            dealerKey,
            handLabel,
            dealerLabel,
            reason:
              handLabel +
              ' vs Dealer ' +
              dealerLabel +
              ': Split because Double After Split (DAS) is allowed.',
          });
        }
        const why = !ctx.das
          ? 'Double After Split (DAS) is off, so Hit instead of splitting.'
          : (ctx.splitReason || 'Splitting is not available') + ', so Hit.';
        return buildResult({
          action: 'hit',
          code,
          section: 'pair',
          rowKey,
          dealerKey,
          handLabel,
          dealerLabel,
          reason: handLabel + ' vs Dealer ' + dealerLabel + ': ' + why,
        });
      } else if (code === 'D/H') {
        return resolveDoubleCode({
          code,
          fallback: 'hit',
          section: 'pair',
          rowKey,
          dealerKey,
          handLabel,
          dealerLabel,
          ctx,
          extraNote: pairKey === '5' ? 'Never split 5s — play as Hard 10. ' : '',
        });
      } else if (code === 'S') {
        return buildResult({
          action: 'stand',
          code,
          section: 'pair',
          rowKey,
          dealerKey,
          handLabel,
          dealerLabel,
          reason:
            pairKey === '10'
              ? 'Never split 10s — always Stand on 20.'
              : handLabel + ' vs Dealer ' + dealerLabel + ': Stand.',
        });
      } else if (code === 'H') {
        const enhcAcesNote =
          ctx.european && pairKey === 'A' && dealerKey === 'A'
            ? 'Under European (ENHC) rules, Hit instead of splitting Aces vs Ace to avoid losing both bets to dealer Blackjack.'
            : handLabel + ' vs Dealer ' + dealerLabel + ': Hit.';
        return buildResult({
          action: 'hit',
          code,
          section: 'pair',
          rowKey,
          dealerKey,
          handLabel,
          dealerLabel,
          reason: enhcAcesNote,
        });
      }
    }

    // 2. Soft Totals (has an Ace counted as 11)
    if (evalInfo.isSoft) {
      if (evalInfo.total >= 20) {
        return buildResult({
          action: 'stand',
          code: 'S',
          section: 'soft',
          rowKey: 'A,8',
          dealerKey,
          handLabel: 'Soft ' + evalInfo.total,
          dealerLabel,
          reason: 'Soft ' + evalInfo.total + ' vs Dealer ' + dealerLabel + ': Always Stand on Soft 20+.',
        });
      }
      if (evalInfo.total <= 12) {
        // Only possible for un-splittable A,A (Soft 12)
        return buildResult({
          action: 'hit',
          code: 'H',
          section: 'soft',
          rowKey: 'A,2',
          dealerKey,
          handLabel: 'Soft 12 (A,A — cannot split)',
          dealerLabel,
          reason: 'Cannot split Aces (' + (ctx.splitReason || 'split unavailable') + '), so Hit Soft 12.',
        });
      }

      const code = tables.soft[evalInfo.total][colIdx];
      const rowKey = 'A,' + (evalInfo.total - 11);
      const softLabel = 'Soft ' + evalInfo.total + ' (' + rowKey + ')';

      if (code === 'D/H') {
        return resolveDoubleCode({
          code,
          fallback: 'hit',
          section: 'soft',
          rowKey,
          dealerKey,
          handLabel: softLabel,
          dealerLabel,
          ctx,
        });
      }
      if (code === 'D/S') {
        return resolveDoubleCode({
          code,
          fallback: 'stand',
          section: 'soft',
          rowKey,
          dealerKey,
          handLabel: softLabel,
          dealerLabel,
          ctx,
        });
      }
      return buildResult({
        action: code === 'S' ? 'stand' : 'hit',
        code,
        section: 'soft',
        rowKey,
        dealerKey,
        handLabel: softLabel,
        dealerLabel,
        reason: softLabel + ' vs Dealer ' + dealerLabel + ': ' + (code === 'S' ? 'Stand.' : 'Hit.'),
      });
    }

    // 3. Hard Totals
    const fallbackNote =
      evalInfo.isPair && !ctx.canSplit
        ? 'Cannot split (' + (ctx.splitReason || 'split unavailable') + '), playing as Hard ' + evalInfo.total + '. '
        : '';
    const hardLabel = 'Hard ' + evalInfo.total;

    if (evalInfo.total <= 8) {
      return buildResult({
        action: 'hit',
        code: 'H',
        section: 'hard',
        rowKey: '8',
        dealerKey,
        handLabel: hardLabel,
        dealerLabel,
        reason: fallbackNote + hardLabel + ' vs Dealer ' + dealerLabel + ': Always Hit on 8 or less.',
      });
    }
    if (evalInfo.total >= 18) {
      return buildResult({
        action: 'stand',
        code: 'S',
        section: 'hard',
        rowKey: '17',
        dealerKey,
        handLabel: hardLabel,
        dealerLabel,
        reason: fallbackNote + hardLabel + ' vs Dealer ' + dealerLabel + ': Always Stand on Hard 18+.',
      });
    }

    const code = tables.hard[evalInfo.total][colIdx];
    const rowKey = String(evalInfo.total);

    if (code === 'D/H') {
      return resolveDoubleCode({
        code,
        fallback: 'hit',
        section: 'hard',
        rowKey,
        dealerKey,
        handLabel: hardLabel,
        dealerLabel,
        ctx,
        extraNote: fallbackNote,
      });
    }
    if (code === 'R/H' || code === 'R/S') {
      const fallbackAction = code === 'R/S' ? 'stand' : 'hit';
      const fallbackLabel = ACTION_LABELS[fallbackAction];
      if (ctx.canSurrender) {
        return buildResult({
          action: 'surrender',
          code,
          section: 'hard',
          rowKey,
          dealerKey,
          handLabel: hardLabel,
          dealerLabel,
          reason:
            fallbackNote +
            hardLabel +
            ' vs Dealer ' +
            dealerLabel +
            ': Surrender is allowed on this opening hand.',
        });
      }
      const why = ctx.surrenderReason || 'Surrender is not available here';
      return buildResult({
        action: fallbackAction,
        code,
        section: 'hard',
        rowKey,
        dealerKey,
        handLabel: hardLabel,
        dealerLabel,
        reason: fallbackNote + hardLabel + ' vs Dealer ' + dealerLabel + ': ' + why + ', so ' + fallbackLabel + '.',
      });
    }

    const enhc11Note =
      ctx.european && evalInfo.total === 11 && (dealerKey === '10' || dealerKey === 'A')
        ? fallbackNote +
          'Hard 11 vs Dealer ' +
          dealerLabel +
          ': Under European (ENHC) rules, Hit instead of doubling to avoid losing a double bet to dealer Blackjack.'
        : fallbackNote + hardLabel + ' vs Dealer ' + dealerLabel + ': ' + (code === 'S' ? 'Stand.' : 'Hit.');

    return buildResult({
      action: code === 'S' ? 'stand' : 'hit',
      code,
      section: 'hard',
      rowKey,
      dealerKey,
      handLabel: hardLabel,
      dealerLabel,
      reason: enhc11Note,
    });
  }

  function resolveDoubleCode(opts) {
    const extra = opts.extraNote || '';
    if (opts.ctx.canDouble) {
      return buildResult({
        action: 'double',
        code: opts.code,
        section: opts.section,
        rowKey: opts.rowKey,
        dealerKey: opts.dealerKey,
        handLabel: opts.handLabel,
        dealerLabel: opts.dealerLabel,
        reason: extra + opts.handLabel + ' vs Dealer ' + opts.dealerLabel + ': Double down.',
      });
    }
    const why = opts.ctx.doubleReason || 'Doubling is not available here';
    const fbLabel = ACTION_LABELS[opts.fallback];
    return buildResult({
      action: opts.fallback,
      code: opts.code,
      section: opts.section,
      rowKey: opts.rowKey,
      dealerKey: opts.dealerKey,
      handLabel: opts.handLabel,
      dealerLabel: opts.dealerLabel,
      reason: extra + opts.handLabel + ' vs Dealer ' + opts.dealerLabel + ': ' + why + ', so ' + fbLabel + '.',
    });
  }

  function buildResult(data) {
    return {
      action: data.action,
      actionLabel: ACTION_LABELS[data.action],
      code: data.code,
      codeMeta: CODE_META[data.code],
      section: data.section,
      rowKey: data.rowKey,
      dealerKey: data.dealerKey,
      handLabel: data.handLabel,
      dealerLabel: data.dealerLabel,
      reason: data.reason,
    };
  }

  function getChartRows(dealerHitsSoft17, european, surrender) {
    const tables = getTables(!!dealerHitsSoft17, !!european, surrender !== false);
    const rows = [];
    for (let h = 8; h <= 17; h++) {
      rows.push({
        section: 'hard',
        rowKey: String(h),
        label: String(h),
        tooltip:
          h === 8
            ? 'Hard 8 or less'
            : h === 17
              ? (dealerHitsSoft17 ? 'Hard 17 (Hard 18+ always Stand)' : 'Hard 17 or more')
              : 'Hard ' + h,
        cells: tables.hard[h],
      });
    }
    for (let s = 13; s <= 19; s++) {
      const other = s - 11;
      const key = 'A,' + other;
      rows.push({
        section: 'soft',
        rowKey: key,
        label: key,
        tooltip:
          s === 19
            ? (dealerHitsSoft17 ? 'Soft 19 (A,8 — Soft 20+ always Stand)' : 'Soft 19 or more (A,8+)')
            : 'Soft ' + s + ' (' + key + ')',
        cells: tables.soft[s],
      });
    }
    const pairOrder = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'A'];
    for (let i = 0; i < pairOrder.length; i++) {
      const p = pairOrder[i];
      const key = p + ',' + p;
      rows.push({
        section: 'pair',
        rowKey: key,
        label: key,
        tooltip: 'Pair of ' + (p === 'A' ? 'Aces' : p + 's'),
        cells: tables.pair[p],
      });
    }
    return rows;
  }

  const api = {
    DEALER_COLUMNS,
    HARD_TABLE: TABLES_CACHE.s17_us_surr.hard,
    SOFT_TABLE: TABLES_CACHE.s17_us_surr.soft,
    PAIR_TABLE: TABLES_CACHE.s17_us_surr.pair,
    TABLES_CACHE,
    CODE_META,
    ACTION_LABELS,
    getTables,
    cardNumericValue,
    normalizeDealerKey,
    evaluateCards,
    getRecommendation,
    getChartRows,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.BlackjackStrategy = api;
})(typeof window !== 'undefined' ? window : globalThis);
