import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Medal, Award, Zap, Flame, Target, Star, 
  Crown, Rocket, Heart, Diamond, Sparkles 
} from 'lucide-react';

const allBadges = [
  { id: 'first_solve', name: 'First Steps', description: 'Solved your first problem', icon: Star, color: 'from-yellow-400 to-amber-500', requirement: { type: 'problems', count: 1 } },
  { id: 'streak_5', name: 'On Fire!', description: '5 correct in a row', icon: Flame, color: 'from-orange-400 to-red-500', requirement: { type: 'streak', count: 5 } },
  { id: 'streak_10', name: 'Unstoppable', description: '10 correct in a row', icon: Zap, color: 'from-blue-400 to-cyan-500', requirement: { type: 'streak', count: 10 } },
  { id: 'problems_10', name: 'Problem Solver', description: 'Solved 10 problems', icon: Target, color: 'from-emerald-400 to-green-500', requirement: { type: 'problems', count: 10 } },
  { id: 'problems_25', name: 'Math Whiz', description: 'Solved 25 problems', icon: Medal, color: 'from-violet-400 to-purple-500', requirement: { type: 'problems', count: 25 } },
  { id: 'problems_50', name: 'Math Champion', description: 'Solved 50 problems', icon: Award, color: 'from-pink-400 to-rose-500', requirement: { type: 'problems', count: 50 } },
  { id: 'problems_100', name: 'Math Master', description: 'Solved 100 problems', icon: Crown, color: 'from-amber-400 to-yellow-500', requirement: { type: 'problems', count: 100 } },
  { id: 'score_100', name: 'Century', description: 'Reached 100 points', icon: Rocket, color: 'from-indigo-400 to-blue-500', requirement: { type: 'score', count: 100 } },
  { id: 'score_500', name: 'High Scorer', description: 'Reached 500 points', icon: Diamond, color: 'from-cyan-400 to-teal-500', requirement: { type: 'score', count: 500 } },
  { id: 'all_ops', name: 'Well Rounded', description: 'Solved all operation types', icon: Heart, color: 'from-rose-400 to-pink-500', requirement: { type: 'all_operations' } },
];

export default function BadgeDisplay({ earnedBadges = [], newBadge = null, onClose }) {
  const earned = new Set(earnedBadges);

  return (
    <div className="space-y-4">
      {/* New Badge Popup */}
      <AnimatePresence>
        {newBadge && (
          <motion.div
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.5 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={onClose}
          >
            <motion.div
              initial={{ y: 50 }}
              animate={{ y: 0 }}
              className="bg-card border border-primary/30 rounded-3xl p-8 text-center max-w-sm shadow-2xl"
              onClick={e => e.stopPropagation()}
            >
              <motion.div
                animate={{ 
                  rotate: [0, -10, 10, -10, 10, 0],
                  scale: [1, 1.1, 1, 1.1, 1]
                }}
                transition={{ duration: 0.5 }}
              >
                <Sparkles className="w-12 h-12 text-amber-400 mx-auto mb-4" />
              </motion.div>
              <h3 className="font-heading text-2xl text-primary mb-2">New Badge Earned!</h3>
              
              {(() => {
                const badge = allBadges.find(b => b.id === newBadge);
                if (!badge) return null;
                const Icon = badge.icon;
                return (
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ delay: 0.2, type: "spring" }}
                    className={`inline-flex flex-col items-center p-6 rounded-2xl bg-gradient-to-br from-secondary to-primary text-foreground mt-4`}
                  >
                    <Icon className="w-16 h-16 mb-3" />
                    <span className="font-bold text-xl">{badge.name}</span>
                    <span className="text-sm opacity-90 mt-1">{badge.description}</span>
                  </motion.div>
                );
              })()}
              
              <button
                onClick={onClose}
                className="mt-6 px-6 py-3 bg-primary hover:bg-primary/90 rounded-xl font-semibold text-primary-foreground transition-colors"
              >
                Awesome!
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Badge Grid */}
      <div className="grid grid-cols-5 gap-3">
        {allBadges.map((badge, index) => {
          const Icon = badge.icon;
          const isEarned = earned.has(badge.id);

          return (
            <motion.div
              key={badge.id}
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: index * 0.05 }}
              title={`${badge.name}: ${badge.description}`}
              className={`relative aspect-square rounded-xl flex items-center justify-center transition-all ${
                isEarned 
                  ? 'bg-gradient-to-br from-secondary to-primary shadow-lg'
                  : 'bg-secondary'
              }`}
            >
              <Icon className={`w-6 h-6 ${isEarned ? 'text-white' : 'text-muted-foreground'}`} />
              {!isEarned && (
                <div className="absolute inset-0 bg-background/50 rounded-xl" />
              )}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

export { allBadges };