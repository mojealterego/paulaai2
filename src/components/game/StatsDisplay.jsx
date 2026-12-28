import React from 'react';
import { motion } from 'framer-motion';
import { Trophy, Flame, Target, Star } from 'lucide-react';

export default function StatsDisplay({ score, streak, bestStreak, problemsSolved }) {
  const stats = [
    { 
      label: 'Score', 
      value: score, 
      icon: Star, 
      color: 'text-amber-500',
      bgColor: 'bg-amber-50'
    },
    { 
      label: 'Streak', 
      value: streak, 
      icon: Flame, 
      color: 'text-orange-500',
      bgColor: 'bg-orange-50'
    },
    { 
      label: 'Best Streak', 
      value: bestStreak, 
      icon: Trophy, 
      color: 'text-purple-500',
      bgColor: 'bg-purple-50'
    },
    { 
      label: 'Solved', 
      value: problemsSolved, 
      icon: Target, 
      color: 'text-emerald-500',
      bgColor: 'bg-emerald-50'
    },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      {stats.map((stat, index) => {
        const Icon = stat.icon;
        return (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.1 }}
            className="bg-card border border-primary/20 rounded-2xl p-4 flex items-center gap-3"
          >
            <div className={`p-2 rounded-xl bg-primary/10 shadow-sm`}>
              <Icon className="w-5 h-5 text-primary" />
            </div>
            <div>
              <motion.p 
                key={stat.value}
                initial={{ scale: 1.2 }}
                animate={{ scale: 1 }}
                className="text-2xl font-bold text-primary"
              >
                {stat.value}
              </motion.p>
              <p className="text-xs text-muted-foreground font-medium">{stat.label}</p>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}