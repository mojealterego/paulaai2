import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

export default function MoodParticles({ mood }) {
  const [particles, setParticles] = useState([]);

  useEffect(() => {
    if (mood.id === 'calm') { setParticles([]); return; }

    const spawn = () => {
      const p = {
        id: Date.now() + Math.random(),
        x: Math.random() * 100,
        emoji: mood.particle,
        delay: Math.random() * 0.5,
        duration: 3 + Math.random() * 3,
        size: 10 + Math.random() * 14,
      };
      setParticles(prev => [...prev.slice(-12), p]);
    };

    const interval = setInterval(spawn, mood.id === 'flirty' ? 800 : 1400);
    return () => clearInterval(interval);
  }, [mood.id]);

  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
      <AnimatePresence>
        {particles.map(p => (
          <motion.div
            key={p.id}
            initial={{ opacity: 0, y: '110vh', x: `${p.x}vw` }}
            animate={{ opacity: [0, 0.6, 0], y: '-10vh' }}
            exit={{ opacity: 0 }}
            transition={{ duration: p.duration, delay: p.delay, ease: 'easeOut' }}
            style={{ fontSize: p.size, position: 'fixed', bottom: 0 }}
          >
            {p.emoji}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}