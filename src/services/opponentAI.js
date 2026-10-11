/* ==========================================================================
   FLUX UP - OPPONENT SCORE SIMULATOR
   ========================================================================== */

export const OPPONENT_ROSTER = [
  {
    id: 'fat_boi',
    name: 'FAT BOI',
    rank: 'SQUAT WARRIOR',
    avatar: 'https://images.unsplash.com/photo-1543610892-0b1f7e6d8ac1?auto=format&fit=crop&w=200&q=80',
    speedMin: 2.4, // seconds per rep
    speedMax: 3.2,
    difficulty: 'MEDIUM'
  },
  {
    id: 'gym_bro',
    name: 'GYM BRO ⚡',
    rank: 'CROSSFIT PRO',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
    speedMin: 1.8,
    speedMax: 2.5,
    difficulty: 'HARD'
  },
  {
    id: 'turbo_fit',
    name: 'TURBO FIT',
    rank: 'BEAST MODE',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80',
    speedMin: 1.5,
    speedMax: 2.2,
    difficulty: 'EXTREME'
  }
];

export class OpponentAI {
  constructor(opponent, onOpponentRep) {
    this.opponent = opponent || OPPONENT_ROSTER[0];
    this.onOpponentRep = onOpponentRep;
    this.reps = 0;
    this.timerId = null;
  }

  startBattle() {
    this.reps = 0;
    this.scheduleNextRep();
  }

  scheduleNextRep() {
    const delayMs = (Math.random() * (this.opponent.speedMax - this.opponent.speedMin) + this.opponent.speedMin) * 1000;
    this.timerId = setTimeout(() => {
      this.reps++;
      if (this.onOpponentRep) {
        this.onOpponentRep(this.reps);
      }
      this.scheduleNextRep();
    }, delayMs);
  }

  stop() {
    if (this.timerId) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
  }
}
