import React from 'react';
import { motion } from 'framer-motion';
import { Star, Lock, Zap, Flame, Crown } from 'lucide-react';

const levels = [
  { id: 1, name: 'Beginner', icon: Star, color: 'from-emerald-400 to-green-500', unlockAt: 0 },
  { id: 2, name: 'Explorer', icon: Zap, color: 'from-blue-400 to-cyan-500', unlockAt: 10 },
  { id: 3, name: 'Champion', icon: Flame, color: 'from-orange-400 to-red-500', unlockAt: 30 },
  { id: 4, name: 'Master', icon: Crown, color: 'from-purple-400 to-pink-500', unlockAt: 60 },
];

export default function LevelSelector({ currentLevel, problemsSolved, onSelect }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      {levels.map((level, index) => {
        const isUnlocked = problemsSolved >= level.unlockAt;
        const isActive = currentLevel === level.id;
        const Icon = level.icon;

        return (
          <motion.button
            key={level.id}
            whileHover={isUnlocked ? { scale: 1.05 } : {}}
            whileTap={isUnlocked ? { scale: 0.95 } : {}}
            onClick={() => isUnlocked && onSelect(level.id)}
            disabled={!isUnlocked}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.1 }}
            className={`relative p-6 rounded-2xl transition-all ${
              isUnlocked
                ? 'bg-card border border-primary/40 cursor-pointer shadow-lg hover:border-primary'
                : 'bg-secondary border border-border cursor-not-allowed'
            } ${isActive ? 'ring-2 ring-primary ring-offset-2 ring-offset-background' : ''}`}
          >
            {!isUnlocked && (
              <div className="absolute inset-0 bg-background/60 rounded-2xl flex items-center justify-center">
                <div className="bg-secondary p-3 rounded-full">
                  <Lock className="w-6 h-6 text-gray-500" />
                </div>
              </div>
            )}
            
            <div className={`flex flex-col items-center ${isUnlocked ? 'text-primary' : 'text-muted-foreground'}`}>
              <Icon className="w-10 h-10 mb-2" />
              <span className="font-bold text-lg">{level.name}</span>
              <span className="text-sm opacity-80">
                {isUnlocked ? `Level ${level.id}` : `Solve ${level.unlockAt} to unlock`}
              </span>
            </div>
          </motion.button>
        );
      })}
    </div>
  );
}