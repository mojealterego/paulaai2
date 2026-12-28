import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Radio, MessageCircle } from 'lucide-react';
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const intentLabels = {
  kawa_teraz: { label: '☕', color: 'bg-amber-500' },
  spacer: { label: '🚶', color: 'bg-green-500' },
  rozmowa: { label: '💬', color: 'bg-blue-500' },
  znajomosc: { label: '👋', color: 'bg-purple-500' },
  zwiazek: { label: '❤️', color: 'bg-pink-500' },
};

export default function RadarView({ nearbyUsers, onPing, isRadarOn, onToggleRadar }) {
  const [pulseKey, setPulseKey] = useState(0);

  useEffect(() => {
    if (isRadarOn) {
      const interval = setInterval(() => setPulseKey(k => k + 1), 3000);
      return () => clearInterval(interval);
    }
  }, [isRadarOn]);

  return (
    <div className="relative flex flex-col items-center">
      {/* Radar Circle */}
      <div className="relative w-80 h-80 md:w-96 md:h-96">
        {/* Background circles */}
        <div className="absolute inset-0 rounded-full border-2 border-primary/30" />
        <div className="absolute inset-[15%] rounded-full border-2 border-primary/40" />
        <div className="absolute inset-[30%] rounded-full border-2 border-primary/50" />
        <div className="absolute inset-[45%] rounded-full border-2 border-primary/60" />

        {/* Pulse animation */}
        {isRadarOn && (
          <motion.div
            key={pulseKey}
            initial={{ scale: 0.3, opacity: 0.8 }}
            animate={{ scale: 1.5, opacity: 0 }}
            transition={{ duration: 2, ease: "easeOut" }}
            className="absolute inset-0 rounded-full bg-gradient-to-r from-primary/30 to-transparent"
          />
        )}

        {/* Center - You */}
        <motion.div
          animate={isRadarOn ? { scale: [1, 1.1, 1] } : {}}
          transition={{ repeat: Infinity, duration: 2 }}
          className="absolute inset-[42%] rounded-full bg-gradient-to-r from-obsidian-soft to-primary flex items-center justify-center shadow-lg"
        >
          <span className="text-white text-2xl">👤</span>
        </motion.div>

        {/* Nearby users */}
        <AnimatePresence>
          {isRadarOn && nearbyUsers.map((user, index) => {
            const angle = (index * 360 / Math.max(nearbyUsers.length, 1)) * (Math.PI / 180);
            const distance = 30 + Math.random() * 25;
            const x = 50 + Math.cos(angle) * distance;
            const y = 50 + Math.sin(angle) * distance;
            const intent = intentLabels[user.current_intent];

            return (
              <motion.button
                key={user.id}
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0, opacity: 0 }}
                transition={{ delay: index * 0.1 }}
                onClick={() => onPing(user)}
                style={{ left: `${x}%`, top: `${y}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 group"
              >
                <motion.div
                  whileHover={{ scale: 1.2 }}
                  whileTap={{ scale: 0.9 }}
                  className="relative"
                >
                  {/* User blob */}
                  <div className={`w-14 h-14 rounded-full ${intent?.color || 'bg-gray-400'} flex items-center justify-center text-2xl shadow-lg border-2 border-white`}>
                    {user.avatar_emoji || '👤'}
                  </div>
                  
                  {/* Intent indicator */}
                  <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-white shadow flex items-center justify-center text-sm">
                    {intent?.label || '?'}
                  </div>

                  {/* Hover tooltip */}
                  <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                    <div className="bg-gray-900 text-white text-xs px-3 py-2 rounded-lg whitespace-nowrap">
                      <p className="font-semibold">{user.anonymous_name || 'Anonim'}</p>
                      <p className="text-gray-300">Dotknij aby wysłać ping</p>
                    </div>
                  </div>
                </motion.div>
              </motion.button>
            );
          })}
        </AnimatePresence>
      </div>

      {/* Radar toggle */}
      <motion.button
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={onToggleRadar}
        className={`mt-8 px-8 py-4 rounded-2xl font-bold text-lg flex items-center gap-3 transition-all ${
          isRadarOn 
            ? 'bg-gradient-to-r from-obsidian-soft to-primary text-white shadow-lg' 
            : 'bg-secondary text-muted-foreground'
        }`}
      >
        <Radio className={`w-6 h-6 ${isRadarOn ? 'animate-pulse' : ''}`} />
        {isRadarOn ? 'Radar aktywny' : 'Włącz radar'}
      </motion.button>

      {isRadarOn && (
        <p className="text-muted-foreground text-sm mt-3 text-center">
          {nearbyUsers.length} osób w pobliżu • Dotknij aby wysłać anonimowy ping
        </p>
      )}
    </div>
  );
}