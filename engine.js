(function (root) {
  'use strict';

  const Strategy = root.BlackjackStrategy;
  const SUITS = ['♠', '♥', '♦', '♣'];
  const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

  const DEFAULT_RULES = {
    decks: 6,
    dealerHitsSoft17: false, // S17 default
    european: false,         // ENHC (No Hole Card) off = standard US Peek
    das: true,               // Double After Split allowed
    surrender: true,         // Late Surrender allowed
    maxSplitHands: 4,
    resplitAces: false,
    dealFocus: 'all',        // 'all' | 'hard' | 'soft' | 'pairs'
  };

  function createShoe(numDecks) {
    const cards = [];
    for (let d = 0; d < numDecks; d++) {
      for (let s = 0; s < SUITS.length; s++) {
        for (let r = 0; r < RANKS.length; r++) {
          cards.push({ rank: RANKS[r], suit: SUITS[s] });
        }
      }
    }
    shuffle(cards);
    return cards;
  }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function evaluateHand(cards, isFromSplit) {
    const info = Strategy.evaluateCards(cards);
    const isBust = info.total > 21;
    const isBlackjack = !isFromSplit && cards.length === 2 && info.total === 21;
    return {
      total: info.total,
      isSoft: info.isSoft,
      isPair: info.isPair,
      pairKey: info.pairKey,
      isBust,
      isBlackjack,
    };
  }

  function BlackjackEngine(initialRules, initialBankroll) {
    this.rules = Object.assign({}, DEFAULT_RULES, initialRules || {});
    this.bankroll = typeof initialBankroll === 'number' ? initialBankroll : 1000;
    this.shoe = [];
    this.cutCard = 0;
    this.justReshuffled = false;

    this.phase = 'betting'; // 'betting' | 'player' | 'dealer' | 'settled'
    this.dealerCards = [];
    this.dealerHoleRevealed = false;
    this.hands = [];
    this.activeHandIndex = 0;
    this.lastBet = 25;

    this.resetShoe();
  }

  BlackjackEngine.prototype.resetShoe = function () {
    this.shoe = createShoe(this.rules.decks);
    this.cutCard = Math.max(15, Math.floor(this.shoe.length * 0.25));
    this.justReshuffled = true;
  };

  BlackjackEngine.prototype.updateRules = function (partialRules) {
    const prevDecks = this.rules.decks;
    this.rules = Object.assign({}, this.rules, partialRules);
    if (this.rules.decks !== prevDecks) {
      this.resetShoe();
    }
  };

  BlackjackEngine.prototype.drawCard = function () {
    if (this.shoe.length === 0) {
      this.resetShoe();
    }
    return this.shoe.pop();
  };

  BlackjackEngine.prototype.drawMatching = function (predicate) {
    if (this.shoe.length < 10) {
      this.resetShoe();
    }
    for (let i = this.shoe.length - 1; i >= 0; i--) {
      if (predicate(this.shoe[i])) {
        return this.shoe.splice(i, 1)[0];
      }
    }
    // Fallback if shoe somehow lacks a match
    this.resetShoe();
    for (let i = this.shoe.length - 1; i >= 0; i--) {
      if (predicate(this.shoe[i])) {
        return this.shoe.splice(i, 1)[0];
      }
    }
    return this.drawCard();
  };

  BlackjackEngine.prototype.dealOpeningPlayerCards = function () {
    const focus = this.rules.dealFocus || 'all';
    if (focus === 'pairs') {
      // Pick uniformly across the 10 pair types (2..9, 10-value, A) and deal 2 exact same-rank cards
      const pairBuckets = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'A'];
      const bucket = pairBuckets[Math.floor(Math.random() * pairBuckets.length)];
      let targetRank = bucket;
      if (bucket === '10') {
        const tens = ['10', 'J', 'Q', 'K'];
        targetRank = tens[Math.floor(Math.random() * tens.length)];
      }
      const c1 = this.drawMatching(function (c) {
        return c.rank === targetRank;
      });
      const c2 = this.drawMatching(function (c) {
        return c.rank === targetRank;
      });
      return [c1, c2];
    }
    if (focus === 'soft') {
      const ace = this.drawMatching(function (c) {
        return c.rank === 'A';
      });
      // Draw a 2..9 so every hand contains an Ace and is an actionable soft total (A,2..A,9)
      const second = this.drawMatching(function (c) {
        const v = Strategy.cardNumericValue(c.rank);
        return v >= 2 && v <= 9;
      });
      return Math.random() < 0.5 ? [ace, second] : [second, ace];
    }
    return [this.drawCard(), this.drawCard()];
  };

  BlackjackEngine.prototype.startRound = function (betAmount) {
    const bet = Math.floor(betAmount);
    if (bet <= 0 || bet > this.bankroll) {
      return { ok: false, error: 'Invalid bet amount.' };
    }

    this.justReshuffled = false;
    if (this.shoe.length <= this.cutCard) {
      this.resetShoe();
    }

    this.lastBet = bet;
    this.bankroll = roundMoney(this.bankroll - bet);

    const playerCards = this.dealOpeningPlayerCards();
    const dealerUp = this.drawCard();

    this.hands = [
      {
        cards: playerCards,
        bet: bet,
        isFromSplit: false,
        isSplitAces: false,
        isDoubled: false,
        isSurrendered: false,
        isStood: false,
        outcome: null,
        payout: 0,
        net: 0,
      },
    ];
    this.activeHandIndex = 0;

    const pEval = evaluateHand(playerCards, false);

    if (this.rules.european) {
      // European No-Hole-Card (ENHC): dealer receives only 1 face-up card initially
      this.dealerCards = [dealerUp];
      this.dealerHoleRevealed = true;

      if (pEval.isBlackjack) {
        const upVal = Strategy.cardNumericValue(dealerUp.rank);
        const dealerCanHaveBJ = upVal === 10 || upVal === 11;
        if (dealerCanHaveBJ) {
          // Dealer must draw 2nd card to see if they match natural Blackjack
          this.hands[0].isStood = true;
          this.phase = 'dealer';
          return {
            ok: true,
            immediateResolution: false,
            pendingDealerBlackjackCheck: true,
          };
        }
        this.settleAllHands();
        this.phase = 'settled';
        return {
          ok: true,
          immediateResolution: true,
          playerBlackjack: true,
          dealerBlackjack: false,
        };
      }

      this.phase = 'player';
      return { ok: true, immediateResolution: false };
    }

    // Standard US Peek rules: dealer takes 2 cards (hole card face down) and peeks for BJ
    const dealerHole = this.drawCard();
    this.dealerCards = [dealerUp, dealerHole];
    this.dealerHoleRevealed = false;

    const dEval = evaluateHand(this.dealerCards, false);

    if (dEval.isBlackjack || pEval.isBlackjack) {
      this.dealerHoleRevealed = true;
      this.settleAllHands();
      this.phase = 'settled';
      return {
        ok: true,
        immediateResolution: true,
        playerBlackjack: pEval.isBlackjack,
        dealerBlackjack: dEval.isBlackjack,
      };
    }

    this.phase = 'player';
    return { ok: true, immediateResolution: false };
  };

  BlackjackEngine.prototype.getActiveHand = function () {
    if (this.phase !== 'player') return null;
    return this.hands[this.activeHandIndex] || null;
  };

  BlackjackEngine.prototype.getAvailableActions = function (handIndex) {
    const idx = typeof handIndex === 'number' ? handIndex : this.activeHandIndex;
    const hand = this.hands[idx];
    if (!hand || this.phase !== 'player') {
      return {
        hit: false,
        stand: false,
        double: false,
        split: false,
        surrender: false,
        doubleReason: 'Not player turn',
        splitReason: 'Not player turn',
        surrenderReason: 'Not player turn',
      };
    }

    const evalInfo = evaluateHand(hand.cards, hand.isFromSplit);
    const canAffordExtra = this.bankroll >= hand.bet;

    // Double rules
    let canDouble = true;
    let doubleReason = '';
    if (hand.cards.length !== 2) {
      canDouble = false;
      doubleReason = 'Double is only allowed on 2-card hands';
    } else if (hand.isFromSplit && !this.rules.das) {
      canDouble = false;
      doubleReason = 'Double After Split (DAS) is turned off';
    } else if (!canAffordExtra) {
      canDouble = false;
      doubleReason = 'Not enough chips to double';
    }

    // Split rules
    let canSplit = true;
    let splitReason = '';
    if (!evalInfo.isPair) {
      canSplit = false;
      splitReason = 'Hand is not a pair';
    } else if (this.hands.length >= this.rules.maxSplitHands) {
      canSplit = false;
      splitReason = 'Maximum ' + this.rules.maxSplitHands + ' split hands reached';
    } else if (hand.isSplitAces && !this.rules.resplitAces) {
      canSplit = false;
      splitReason = 'Resplitting Aces is not allowed';
    } else if (!canAffordExtra) {
      canSplit = false;
      splitReason = 'Not enough chips to split';
    }

    // Surrender rules (Late Surrender: initial 2-card unsplit hand only)
    let canSurrender = true;
    let surrenderReason = '';
    if (!this.rules.surrender) {
      canSurrender = false;
      surrenderReason = 'Surrender is turned off in table rules';
    } else if (hand.isFromSplit || this.hands.length > 1) {
      canSurrender = false;
      surrenderReason = 'Surrender is not allowed after splitting';
    } else if (hand.cards.length !== 2) {
      canSurrender = false;
      surrenderReason = 'Surrender is only allowed on your opening 2 cards';
    }

    return {
      hit: !evalInfo.isBust && evalInfo.total < 21,
      stand: true,
      double: canDouble,
      split: canSplit,
      surrender: canSurrender,
      doubleReason,
      splitReason,
      surrenderReason,
    };
  };

  BlackjackEngine.prototype.getCurrentRecommendation = function () {
    const hand = this.getActiveHand();
    if (!hand || this.dealerCards.length === 0) return null;
    const avail = this.getAvailableActions(this.activeHandIndex);
    return Strategy.getRecommendation(hand, this.dealerCards[0], {
      canDouble: avail.double,
      canSplit: avail.split,
      canSurrender: avail.surrender,
      das: this.rules.das,
      surrender: this.rules.surrender,
      dealerHitsSoft17: this.rules.dealerHitsSoft17,
      european: this.rules.european,
      doubleReason: avail.doubleReason,
      splitReason: avail.splitReason,
      surrenderReason: avail.surrenderReason,
    });
  };

  BlackjackEngine.prototype.advanceHand = function () {
    for (let i = this.activeHandIndex + 1; i < this.hands.length; i++) {
      const h = this.hands[i];
      const ev = evaluateHand(h.cards, h.isFromSplit);
      if (!h.isStood && !h.isSurrendered && !ev.isBust && ev.total < 21) {
        this.activeHandIndex = i;
        return 'next_hand';
      }
      // If split hand already has 21, mark stood and keep looking
      if (ev.total === 21) {
        h.isStood = true;
      }
    }
    this.phase = 'dealer';
    return 'dealer';
  };

  BlackjackEngine.prototype.applyAction = function (action) {
    if (this.phase !== 'player') {
      return { ok: false, error: 'Not in player turn.' };
    }
    const avail = this.getAvailableActions(this.activeHandIndex);
    if (!avail[action]) {
      return { ok: false, error: 'Action "' + action + '" is not currently allowed.' };
    }

    const hand = this.hands[this.activeHandIndex];
    let transition = 'continue';

    if (action === 'hit') {
      hand.cards.push(this.drawCard());
      const ev = evaluateHand(hand.cards, hand.isFromSplit);
      if (ev.isBust) {
        transition = this.advanceHand();
      } else if (ev.total === 21) {
        hand.isStood = true;
        transition = this.advanceHand();
      }
    } else if (action === 'stand') {
      hand.isStood = true;
      transition = this.advanceHand();
    } else if (action === 'double') {
      this.bankroll = roundMoney(this.bankroll - hand.bet);
      hand.bet = roundMoney(hand.bet * 2);
      hand.isDoubled = true;
      hand.cards.push(this.drawCard());
      hand.isStood = true;
      transition = this.advanceHand();
    } else if (action === 'surrender') {
      hand.isSurrendered = true;
      transition = this.advanceHand();
    } else if (action === 'split') {
      const cardA = hand.cards[0];
      const cardB = hand.cards[1];
      const isAces = cardA.rank === 'A' && cardB.rank === 'A';
      const bet = hand.bet;
      this.bankroll = roundMoney(this.bankroll - bet);

      const hand1 = {
        cards: [cardA, this.drawCard()],
        bet: bet,
        isFromSplit: true,
        isSplitAces: isAces,
        isDoubled: false,
        isSurrendered: false,
        isStood: isAces, // Standard rule: Split Aces get 1 card each and stand
        outcome: null,
        payout: 0,
        net: 0,
      };
      const hand2 = {
        cards: [cardB, this.drawCard()],
        bet: bet,
        isFromSplit: true,
        isSplitAces: isAces,
        isDoubled: false,
        isSurrendered: false,
        isStood: isAces,
        outcome: null,
        payout: 0,
        net: 0,
      };

      this.hands.splice(this.activeHandIndex, 1, hand1, hand2);

      if (isAces) {
        transition = this.advanceHand();
      } else {
        const ev1 = evaluateHand(hand1.cards, true);
        if (ev1.total === 21) {
          hand1.isStood = true;
          transition = this.advanceHand();
        } else {
          transition = 'continue';
        }
      }
    }

    return { ok: true, transition: transition };
  };

  BlackjackEngine.prototype.needsDealerDraw = function () {
    const anyLive = this.hands.some(function (h) {
      const ev = evaluateHand(h.cards, h.isFromSplit);
      return !ev.isBust && !h.isSurrendered;
    });
    const anyLiveNonBJ = this.hands.some(function (h) {
      const ev = evaluateHand(h.cards, h.isFromSplit);
      return !ev.isBust && !h.isSurrendered && !ev.isBlackjack;
    });

    if (this.rules.european && this.dealerCards.length === 1) {
      const upVal = Strategy.cardNumericValue(this.dealerCards[0].rank);
      const dealerCanHaveBJ = upVal === 10 || upVal === 11;
      const anySurrendered = this.hands.some(function (h) {
        return h.isSurrendered;
      });
      // Dealer draws 2nd card if any hand is live, or if checking Late Surrender vs 10/A
      return anyLive || (anySurrendered && dealerCanHaveBJ);
    }

    const dEval = evaluateHand(this.dealerCards, false);
    if (dEval.isBlackjack) return false;
    if (!anyLiveNonBJ) return false;

    if (dEval.total < 17) return true;
    if (dEval.total === 17 && dEval.isSoft && this.rules.dealerHitsSoft17) return true;
    return false;
  };

  BlackjackEngine.prototype.stepDealer = function () {
    if (this.phase !== 'dealer') return { done: true, drew: false };

    if (!this.dealerHoleRevealed) {
      this.dealerHoleRevealed = true;
      if (!this.needsDealerDraw()) {
        this.settleAllHands();
        this.phase = 'settled';
        return { done: true, revealed: true, drew: false };
      }
      return { done: false, revealed: true, drew: false };
    }

    if (this.needsDealerDraw()) {
      const card = this.drawCard();
      this.dealerCards.push(card);
      if (!this.needsDealerDraw()) {
        this.settleAllHands();
        this.phase = 'settled';
        return { done: true, drew: true, card: card };
      }
      return { done: false, drew: true, card: card };
    }

    this.settleAllHands();
    this.phase = 'settled';
    return { done: true, drew: false };
  };

  BlackjackEngine.prototype.resolveDealerImmediately = function () {
    while (this.phase === 'dealer') {
      this.stepDealer();
    }
  };

  BlackjackEngine.prototype.settleAllHands = function () {
    const dEval = evaluateHand(this.dealerCards, false);

    for (let i = 0; i < this.hands.length; i++) {
      const h = this.hands[i];
      const pEval = evaluateHand(h.cards, h.isFromSplit);

      if (h.isSurrendered && !(this.rules.european && dEval.isBlackjack)) {
        h.outcome = 'surrender';
        h.payout = roundMoney(h.bet * 0.5);
        h.net = roundMoney(-h.bet * 0.5);
      } else if (pEval.isBust) {
        h.outcome = 'bust';
        h.payout = 0;
        h.net = -h.bet;
      } else if (pEval.isBlackjack && !dEval.isBlackjack) {
        h.outcome = 'blackjack';
        h.payout = roundMoney(h.bet * 2.5);
        h.net = roundMoney(h.bet * 1.5);
      } else if (dEval.isBlackjack && !pEval.isBlackjack) {
        h.outcome = 'lose';
        h.payout = 0;
        h.net = -h.bet;
      } else if (pEval.isBlackjack && dEval.isBlackjack) {
        h.outcome = 'push';
        h.payout = h.bet;
        h.net = 0;
      } else if (dEval.isBust || pEval.total > dEval.total) {
        h.outcome = 'win';
        h.payout = roundMoney(h.bet * 2);
        h.net = h.bet;
      } else if (pEval.total === dEval.total) {
        h.outcome = 'push';
        h.payout = h.bet;
        h.net = 0;
      } else {
        h.outcome = 'lose';
        h.payout = 0;
        h.net = -h.bet;
      }

      if (h.payout > 0) {
        this.bankroll = roundMoney(this.bankroll + h.payout);
      }
    }
  };

  function roundMoney(n) {
    return Math.round(n * 100) / 100;
  }

  const api = {
    DEFAULT_RULES,
    BlackjackEngine,
    evaluateHand,
    roundMoney,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.BlackjackEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
