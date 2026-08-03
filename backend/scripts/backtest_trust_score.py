"""
Fabrica Prophecy — Trust Score backtest simulation.

Purpose: before wiring up real Twitter/news ingestion, prove the *formula*
itself is sound — does higher confidence actually correlate with more
correct calls? This uses synthetic data so we can control the "ground truth"
and see if the scoring logic recovers it.

Swap `generate_synthetic_match_signals()` for real ingested source_items
once the news/X pipeline is live — the scoring function below doesn't change.
"""

import random
import math
from dataclasses import dataclass, field
from collections import defaultdict

random.seed(42)

# ---------------------------------------------------------------------------
# 1. Synthetic world: matches with a hidden "true" home-win probability
# ---------------------------------------------------------------------------

@dataclass
class Signal:
    direction: str          # 'home' or 'away'
    source_credibility: float   # 0-1, from source_credibility.historical_hit_rate
    hours_before_game: float    # used for recency decay

@dataclass
class Match:
    id: int
    true_home_win_prob: float
    signals: list = field(default_factory=list)
    actual_result: str = ""  # set after "playing out" the game


def generate_synthetic_matches(n_matches=200, avg_signals_per_match=12):
    matches = []
    for i in range(n_matches):
        true_prob = random.betavariate(2, 2)  # skews toward 0.5, some blowouts
        m = Match(id=i, true_home_win_prob=true_prob)

        n_signals = max(1, int(random.gauss(avg_signals_per_match, 4)))
        for _ in range(n_signals):
            # Source credibility: most sources are noisy (general public),
            # a minority are "informed" (beat journalists, sharp analysts)
            tier_roll = random.random()
            if tier_roll < 0.1:
                credibility = random.uniform(0.7, 0.95)   # informed source
                signal_accuracy = 0.75  # their *opinion* leans correct 75% of the time
            elif tier_roll < 0.35:
                credibility = random.uniform(0.4, 0.7)    # known analyst
                signal_accuracy = 0.60
            else:
                credibility = random.uniform(0.1, 0.4)    # general public
                signal_accuracy = 0.52  # barely better than coin flip, herd/noise

            # Whether this signal points at the actual favorite depends on
            # true_prob (informed sources track reality more) plus noise
            favors_home = true_prob > 0.5
            if random.random() < signal_accuracy:
                direction = 'home' if favors_home else 'away'
            else:
                direction = 'away' if favors_home else 'home'

            hours_before = random.uniform(0.5, 72)
            m.signals.append(Signal(direction, credibility, hours_before))

        # Play out the actual game according to true probability
        m.actual_result = 'home' if random.random() < true_prob else 'away'
        matches.append(m)
    return matches


# ---------------------------------------------------------------------------
# 2. The trust-score formula (matches the spec doc)
# ---------------------------------------------------------------------------

def recency_weight(hours_before_game, half_life_hours=24):
    """Exponential decay — a signal from just before game time matters
    more than one from days out."""
    return 0.5 ** (hours_before_game / half_life_hours)


def compute_trust_score(signals: list[Signal]):
    """
    Returns (direction, confidence).
    confidence = weighted agreement toward the winning direction, using
    source credibility * recency as weights.
    """
    if not signals:
        return None, 0.0

    weights = {'home': 0.0, 'away': 0.0}
    total_weight = 0.0
    for s in signals:
        w = s.source_credibility * recency_weight(s.hours_before_game)
        weights[s.direction] += w
        total_weight += w

    if total_weight == 0:
        return None, 0.0

    direction = 'home' if weights['home'] >= weights['away'] else 'away'
    confidence = max(weights['home'], weights['away']) / total_weight
    return direction, confidence


# ---------------------------------------------------------------------------
# 3. Backtest: bucket matches by confidence, check real hit rate per bucket
# ---------------------------------------------------------------------------

def run_backtest(matches):
    buckets = defaultdict(lambda: {'correct': 0, 'total': 0})

    for m in matches:
        pred_direction, confidence = compute_trust_score(m.signals)
        if pred_direction is None:
            continue
        correct = (pred_direction == m.actual_result)

        bucket = min(int(confidence * 10), 9)  # 0.0-0.1 -> bucket 0, ... 0.9-1.0 -> bucket 9
        buckets[bucket]['correct'] += int(correct)
        buckets[bucket]['total'] += 1

    print(f"{'Confidence range':<20}{'N':>6}{'Actual accuracy':>18}")
    print("-" * 44)
    overall_correct, overall_total = 0, 0
    for b in sorted(buckets):
        d = buckets[b]
        acc = d['correct'] / d['total'] if d['total'] else 0
        lo, hi = b / 10, (b + 1) / 10
        print(f"{lo:.1f}–{hi:.1f}{'':<12}{d['total']:>6}{acc*100:>16.1f}%")
        overall_correct += d['correct']
        overall_total += d['total']

    print("-" * 44)
    print(f"Overall accuracy: {overall_correct/overall_total*100:.1f}% across {overall_total} matches")


if __name__ == "__main__":
    matches = generate_synthetic_matches(n_matches=300, avg_signals_per_match=12)
    run_backtest(matches)
