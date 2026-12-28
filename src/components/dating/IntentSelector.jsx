import React from 'react';
import { motion } from 'framer-motion';
import { Coffee, TreePine, MessageCircle, Users, Heart, Moon } from 'lucide-react';

const intents = [
  { id: 'kawa_teraz', label: 'Kawa teraz', emoji: '☕', icon: Coffee, color: 'from-amber-400 to-orange-500', desc: 'Szukam kogoś na kawę w tej chwili' },
  { id: 'spacer', label: 'Spacer', emoji: '🚶', icon: TreePine, color: 'from-green-400 to-emerald-500', desc: 'Chętnie pójdę na spacer' },
  { id: 'rozmowa', label: 'Rozmowa', emoji: '💬', icon: MessageCircle, color: 'from-blue-400 to-cyan-500', desc: 'Chcę po prostu pogadać' },
  { id: 'znajomosc', label: 'Znajomość', emoji: '👋', icon: Users, color: 'from-purple-400 to-violet-500', desc: 'Szukam nowych znajomości' },
  { id: 'zwiazek', label: 'Związek', emoji: '❤️', icon: Heart, color: 'from-pink-400 to-rose-500', desc: 'Szukam czegoś poważnego' },
  { id: 'offline', label: 'Offline', emoji: '😴', icon: Moon, color: 'from-gray-400 to-slate-500', desc: 'Teraz niedostępny/a' },
];

export default function IntentSelector({ selected, onChange }) {
  return (
    <div className="space-y-3">
      <h3 className="font-heading text-lg text-foreground mb-4">Czego teraz szukasz?</h3>
      <div className="grid grid-cols-2 gap-3">
        {intents.map((intent, index) => {
          const isSelected = selected === intent.id;
          const Icon = intent.icon;

          return (
            <motion.button
              key={intent.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => onChange(intent.id)}
              className={`relative p-4 rounded-2xl text-left transition-all ${
                isSelected 
                  ? 'bg-primary/20 border border-primary/60 text-foreground shadow-lg'
                  : 'bg-card border border-primary/15 hover:border-primary/40'
              }`}
            >
              <div className="flex items-center gap-3">
                <span className="text-2xl">{intent.emoji}</span>
                <div>
                  <p className={`font-semibold ${isSelected ? 'text-primary' : 'text-foreground'}`}>
                    {intent.label}
                  </p>
                  <p className={`text-xs ${isSelected ? 'text-foreground/80' : 'text-muted-foreground'}`}>
                    {intent.desc}
                  </p>
                </div>
              </div>
              
              {isSelected && (
                <motion.div
                  layoutId="intent-check"
                  className="absolute top-2 right-2 w-6 h-6 bg-white/30 rounded-full flex items-center justify-center"
                >
                  <span className="text-white text-sm">✓</span>
                </motion.div>
              )}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}