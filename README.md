# Blackjack Basic Strategy Trainer

A lightweight, zero-dependency Blackjack simulator for practicing exact multi-deck Basic Strategy.

## Features
- **Exact Basic Strategy Engine:** Full 270-cell matrix for multi-deck **S17** and **H17**, **US Peek** and **European (No Hole Card / ENHC)**, **DAS**, and **Late Surrender** (or No Surrender).
- **On-Demand Hints:** Press **Hint** (`?` / `I`) during any hand to reveal the optimal play, strategy code, and explanation, plus highlight the recommended button.
- **Persistent Mistake Detection:** Wrong plays are pointed out immediately in a dedicated strategy banner (separate from the Win/Lose/Push round banner) and logged for review. Optional **Strict Mode** blocks wrong plays until you choose the right one.
- **Targeted Practice Modes:** Switch directly on the table between **Regular**, **Pairs** (2 same-rank cards), and **With Ace** (soft hands `A,2`–`A,9`).
- **Interactive Strategy Chart:** Press **Chart** (`C`) or click **View on Chart** to view the color-coded matrix with the active hand's cell highlighted.

## Running Locally
Open `index.html` directly in any modern web browser—no build step or server required.

## Keyboard Shortcuts
| Key | Action |
|---|---|
| `H` | Hit |
| `S` | Stand |
| `D` | Double |
| `P` | Split |
| `R` | Surrender |
| `?` or `I` | Hint |
| `C` | Toggle Strategy Chart |
| `Space` / `Enter` | Deal / Deal Again |
