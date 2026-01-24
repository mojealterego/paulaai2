import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Calculator, Volume2, VolumeX, RefreshCw } from 'lucide-react';
import { Button } from "@/components/ui/button";

import MathProblem from '@/components/game/MathProblem';
import LevelSelector from '@/components/game/LevelSelector';
import OperationSelector from '@/components/game/OperationSelector';
import StatsDisplay from '@/components/game/StatsDisplay';
import BadgeDisplay, { allBadges } from '@/components/game/BadgeDisplay';
import Confetti from '@/components/game/Confetti';

export default function MathGame() {
  const queryClient = useQueryClient();
  const [operation, setOperation] = useState('addition');
  const [showConfetti, setShowConfetti] = useState(0);
  const [newBadge, setNewBadge] = useState(null);
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Fetch or create progress
  const { data: progressData, isLoading } = useQuery({
    queryKey: ['gameProgress'],
    queryFn: async () => {
      const user = await base44.auth.me();
      const existing = await base44.entities.GameProgress.filter({ created_by: user.email });
      if (existing.length > 0) {
        return existing[0];
      }
      // Create new progress
      const newProgress = await base44.entities.GameProgress.create({
        total_score: 0,
        current_level: 1,
        problems_solved: 0,
        streak: 0,
        best_streak: 0,
        badges: [],
        operations_mastered: { addition: 0, subtraction: 0, multiplication: 0, division: 0 }
      });
      return newProgress;
    }
  });

  const progress = progressData || {
    total_score: 0,
    current_level: 1,
    problems_solved: 0,
    streak: 0,
    best_streak: 0,
    badges: [],
    operations_mastered: { addition: 0, subtraction: 0, multiplication: 0, division: 0 }
  };

  const updateProgress = useMutation({
    mutationFn: async (updates) => {
      if (!progressData?.id) return;
      return base44.entities.GameProgress.update(progressData.id, updates);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gameProgress'] });
    }
  });

  const checkForNewBadges = useCallback((newProgress) => {
    const currentBadges = new Set(progress.badges || []);
    const newBadges = [];

    allBadges.forEach(badge => {
      if (currentBadges.has(badge.id)) return;

      let earned = false;
      switch (badge.requirement.type) {
        case 'problems':
          earned = newProgress.problems_solved >= badge.requirement.count;
          break;
        case 'streak':
          earned = newProgress.streak >= badge.requirement.count || newProgress.best_streak >= badge.requirement.count;
          break;
        case 'score':
          earned = newProgress.total_score >= badge.requirement.count;
          break;
        case 'all_operations':
          const ops = newProgress.operations_mastered || {};
          earned = Object.values(ops).every(v => v > 0);
          break;
      }

      if (earned) {
        newBadges.push(badge.id);
      }
    });

    return newBadges;
  }, [progress.badges]);

  const handleAnswer = useCallback((isCorrect, operationType) => {
    const pointsPerLevel = [10, 15, 20, 30];
    const points = isCorrect ? pointsPerLevel[progress.current_level - 1] : 0;
    
    const newStreak = isCorrect ? (progress.streak || 0) + 1 : 0;
    const newBestStreak = Math.max(newStreak, progress.best_streak || 0);
    const newProblemsSolved = isCorrect ? (progress.problems_solved || 0) + 1 : progress.problems_solved || 0;
    const newScore = (progress.total_score || 0) + points;

    const newOpsMastered = { ...(progress.operations_mastered || {}) };
    if (isCorrect) {
      newOpsMastered[operationType] = (newOpsMastered[operationType] || 0) + 1;
    }

    const newProgress = {
      total_score: newScore,
      problems_solved: newProblemsSolved,
      streak: newStreak,
      best_streak: newBestStreak,
      operations_mastered: newOpsMastered
    };

    // Check for new badges
    const earnedBadges = checkForNewBadges({ ...progress, ...newProgress });
    if (earnedBadges.length > 0) {
      newProgress.badges = [...(progress.badges || []), ...earnedBadges];
      setTimeout(() => setNewBadge(earnedBadges[0]), 500);
    }

    updateProgress.mutate(newProgress);

    if (isCorrect) {
      setShowConfetti(prev => prev + 1);
    }
  }, [progress, updateProgress, checkForNewBadges]);

  const handleLevelSelect = (level) => {
    updateProgress.mutate({ current_level: level });
  };

  const resetProgress = async () => {
    if (confirm('Are you sure you want to reset all progress?')) {
      updateProgress.mutate({
        total_score: 0,
        current_level: 1,
        problems_solved: 0,
        streak: 0,
        best_streak: 0,
        badges: [],
        operations_mastered: { addition: 0, subtraction: 0, multiplication: 0, division: 0 }
      });
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-purple-50 flex items-center justify-center">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
        >
          <Calculator className="w-12 h-12 text-indigo-500" />
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-purple-50">
      <Confetti trigger={showConfetti} />
      
      <div className="max-w-4xl mx-auto px-4 py-8">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-8"
        >
          <div className="flex items-center justify-center gap-3 mb-2">
            <motion.div
              animate={{ rotate: [0, 10, -10, 0] }}
              transition={{ duration: 2, repeat: Infinity }}
            >
              <Calculator className="w-10 h-10 text-indigo-600" />
            </motion.div>
            <h1 className="text-4xl md:text-5xl font-black bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 bg-clip-text text-transparent">
              Math Quest
            </h1>
          </div>
          <p className="text-gray-500 font-medium">Practice math and earn rewards!</p>
        </motion.div>

        {/* Stats */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="mb-6"
        >
          <StatsDisplay
            score={progress.total_score || 0}
            streak={progress.streak || 0}
            bestStreak={progress.best_streak || 0}
            problemsSolved={progress.problems_solved || 0}
          />
        </motion.div>

        {/* Level Selector */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="mb-6"
        >
          <h2 className="text-lg font-bold text-gray-700 mb-3">Choose Your Level</h2>
          <LevelSelector
            currentLevel={progress.current_level || 1}
            problemsSolved={progress.problems_solved || 0}
            onSelect={handleLevelSelect}
          />
        </motion.div>

        {/* Operation Selector */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="mb-8"
        >
          <h2 className="text-lg font-bold text-gray-700 mb-3">Choose Operation</h2>
          <OperationSelector
            selected={operation}
            onSelect={setOperation}
            masteryStats={progress.operations_mastered}
          />
        </motion.div>

        {/* Math Problem */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.4 }}
          className="mb-8"
        >
          <MathProblem
            level={progress.current_level || 1}
            operation={operation}
            onAnswer={handleAnswer}
            disabled={updateProgress.isPending}
          />
        </motion.div>

        {/* Badges */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="bg-white rounded-2xl p-6 shadow-lg border border-gray-100"
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-gray-700">Your Badges</h2>
            <span className="text-sm text-gray-500">
              {(progress.badges || []).length} / {allBadges.length} earned
            </span>
          </div>
          <BadgeDisplay
            earnedBadges={progress.badges || []}
            newBadge={newBadge}
            onClose={() => setNewBadge(null)}
          />
        </motion.div>

        {/* Footer Actions */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.6 }}
          className="flex justify-center gap-3 mt-8"
        >
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="rounded-xl"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={resetProgress}
            className="rounded-xl text-red-500 hover:text-red-600 hover:bg-red-50"
          >
            <RefreshCw className="w-4 h-4 mr-2" />
            Reset Progress
          </Button>
        </motion.div>
      </div>
    </div>
  );
}