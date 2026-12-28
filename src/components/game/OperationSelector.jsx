import React from 'react';
import { motion } from 'framer-motion';
import { Plus, Minus, X, Divide } from 'lucide-react';

const operations = [
  { id: 'addition', name: 'Add', symbol: '+', icon: Plus, color: 'bg-emerald-500', hoverColor: 'hover:bg-emerald-600' },
  { id: 'subtraction', name: 'Subtract', symbol: '−', icon: Minus, color: 'bg-orange-500', hoverColor: 'hover:bg-orange-600' },
  { id: 'multiplication', name: 'Multiply', symbol: '×', icon: X, color: 'bg-violet-500', hoverColor: 'hover:bg-violet-600' },
  { id: 'division', name: 'Divide', symbol: '÷', icon: Divide, color: 'bg-pink-500', hoverColor: 'hover:bg-pink-600' },
];

export default function OperationSelector({ selected, onSelect, masteryStats }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      {operations.map((op, index) => {
        const isSelected = selected === op.id;
        const mastery = masteryStats?.[op.id] || 0;
        const Icon = op.icon;

        return (
          <motion.button
            key={op.id}
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: index * 0.05 }}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => onSelect(op.id)}
            className={`relative overflow-hidden p-4 rounded-xl transition-all ${
              isSelected 
                ? 'bg-primary/20 border-2 border-primary text-foreground shadow-lg'
                : 'bg-card border-2 border-primary/15 text-foreground hover:border-primary/50'
            }`}
          >
            <div className="flex flex-col items-center gap-2">
              <div className={`p-2 rounded-lg ${isSelected ? 'bg-primary/20' : 'bg-secondary'}`}>
                <Icon className={`w-6 h-6 ${isSelected ? 'text-primary' : 'text-muted-foreground'}`} />
              </div>
              <span className="font-semibold">{op.name}</span>
              <span className="text-xs opacity-70">{mastery} solved</span>
            </div>
            
            {isSelected && (
              <motion.div
                layoutId="operation-indicator"
                className="absolute inset-0 border-4 border-white/50 rounded-xl"
                transition={{ type: "spring", stiffness: 500, damping: 30 }}
              />
            )}
          </motion.button>
        );
      })}
    </div>
  );
}