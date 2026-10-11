/* ==========================================================================
   FLUX UP - 8-TIER RANKING SYSTEM & GLOWING RINGS (رتب التصنيف)
   Tiers: 50 (🥈), 100 (🥉), 200 (🥇), 500 (💎), 1000 (🟢), 2000 (🌌), 3000 (👑), 5000+ (♚)
   ========================================================================== */

export const TIERS = [
  {
    minReps: 5000,
    name: 'ملك الأبطال ♚',
    badge: 'KING',
    icon: '♚',
    color: '#FFD700',
    bgGlow: 'rgba(255,215,0,0.35)',
    gradient: 'linear-gradient(135deg, #FFE259, #FF7B00)',
    ringClass: 'ring-king'
  },
  {
    minReps: 3000,
    name: 'سيادي أعظم 👑',
    badge: 'SOVEREIGN',
    icon: '👑',
    color: '#FF4500',
    bgGlow: 'rgba(255,69,0,0.35)',
    gradient: 'linear-gradient(135deg, #FF4500, #FF8C00)',
    ringClass: 'ring-sovereign'
  },
  {
    minReps: 2000,
    name: 'حلقة كونية 🌌',
    badge: 'COSMIC',
    icon: '🌌',
    color: '#B006FF',
    bgGlow: 'rgba(176,6,255,0.35)',
    gradient: 'linear-gradient(135deg, #B006FF, #E056FD)',
    ringClass: 'ring-cosmic'
  },
  {
    minReps: 1000,
    name: 'حلقة زمردية 🟢',
    badge: 'EMERALD',
    icon: '🟢',
    color: '#00FF88',
    bgGlow: 'rgba(0,255,136,0.35)',
    gradient: 'linear-gradient(135deg, #00FF88, #00B894)',
    ringClass: 'ring-emerald'
  },
  {
    minReps: 500,
    name: 'حلقة الماسية 💎',
    badge: 'DIAMOND',
    icon: '💎',
    color: '#00E5FF',
    bgGlow: 'rgba(0,229,255,0.35)',
    gradient: 'linear-gradient(135deg, #00E5FF, #0984E3)',
    ringClass: 'ring-diamond'
  },
  {
    minReps: 200,
    name: 'حلقة ذهبية 🥇',
    badge: 'GOLD',
    icon: '🥇',
    color: '#FFC107',
    bgGlow: 'rgba(255,193,7,0.35)',
    gradient: 'linear-gradient(135deg, #FFC107, #FF8F00)',
    ringClass: 'ring-gold'
  },
  {
    minReps: 100,
    name: 'حلقة برونزية 🥉',
    badge: 'BRONZE',
    icon: '🥉',
    color: '#CD7F32',
    bgGlow: 'rgba(205,127,50,0.35)',
    gradient: 'linear-gradient(135deg, #CD7F32, #8B4513)',
    ringClass: 'ring-bronze'
  },
  {
    minReps: 50,
    name: 'حلقة فضية 🥈',
    badge: 'SILVER',
    icon: '🥈',
    color: '#E0E0E0',
    bgGlow: 'rgba(220,220,220,0.35)',
    gradient: 'linear-gradient(135deg, #FFFFFF, #9E9E9E)',
    ringClass: 'ring-silver'
  },
  {
    minReps: 0,
    name: 'مبتدئ 🥊',
    badge: 'ROOKIE',
    icon: '🥊',
    color: '#00D2FF',
    bgGlow: 'rgba(0,210,255,0.2)',
    gradient: 'linear-gradient(135deg, #00D2FF, #3A7BD5)',
    ringClass: 'ring-rookie'
  }
];

export function getTierForReps(reps = 0) {
  const numReps = Number(reps) || 0;
  return TIERS.find(t => numReps >= t.minReps) || TIERS[TIERS.length - 1];
}

export function getNextTierInfo(reps = 0) {
  const currentTier = getTierForReps(reps);
  const currentIdx = TIERS.indexOf(currentTier);
  if (currentIdx === 0) {
    return { nextTier: null, repsNeeded: 0, progressPct: 100 };
  }
  const nextTier = TIERS[currentIdx - 1];
  const repsNeeded = nextTier.minReps - reps;
  const currentBase = currentTier.minReps;
  const targetBase = nextTier.minReps;
  const progressPct = Math.min(100, Math.max(0, Math.round(((reps - currentBase) / (targetBase - currentBase)) * 100)));

  return { nextTier, repsNeeded, progressPct };
}
