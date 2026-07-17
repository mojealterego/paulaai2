import React, { useEffect } from 'react';
import { motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';

export default function PaulaIntro({ onFinish }) {
  useEffect(() => {
    const t = setTimeout(onFinish, 4500);
    return () => clearTimeout(t);
  }, [onFinish]);

  const rays = Array.from({ length: 12 });

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.8, ease: 'easeInOut' }}
      onClick={onFinish}
      className="fixed inset-0 z-[100] bg-[#0A0A0F] flex flex-col items-center justify-center cursor-pointer overflow-hidden"
    >
      {/* Radiating gold rays */}
      <motion.div
        animate={{ rotate: 360 }}
        transition={{ duration: 40, repeat: Infinity, ease: 'linear' }}
        className="absolute inset-0 flex items-center justify-center"
      >
        {rays.map((_, i) => (
          <div
            key={i}
            className="absolute w-[140vmax] h-[2px] origin-center"
            style={{
              rotate: `${(360 / rays.length) * i}deg`,
              background: 'linear-gradient(90deg, transparent 0%, rgba(212,175,55,0.0) 30%, rgba(212,175,55,0.18) 50%, rgba(212,175,55,0.0) 70%, transparent 100%)',
            }}
          />
        ))}
      </motion.div>

      {/* Vignette */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_30%,#0A0A0F_75%)]" />

      {/* Emblem */}
      <motion.div
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 1, ease: 'easeOut' }}
        className="relative z-10 mb-8"
      >
        <motion.div
          animate={{ scale: [1, 1.08, 1], boxShadow: ['0 0 40px rgba(212,175,55,0.4)', '0 0 80px rgba(212,175,55,0.7)', '0 0 40px rgba(212,175,55,0.4)'] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
          className="w-24 h-24 rounded-full bg-gradient-to-br from-gold via-[#f0d27a] to-burgundy flex items-center justify-center shadow-2xl border border-gold/40"
        >
          <Sparkles className="w-10 h-10 text-[#0A0A0F]" />
        </motion.div>
      </motion.div>

      {/* Title */}
      <motion.h1
        initial={{ opacity: 0, y: 16, letterSpacing: '0.5em' }}
        animate={{ opacity: 1, y: 0, letterSpacing: '0.18em' }}
        transition={{ duration: 1.2, ease: 'easeOut', delay: 0.3 }}
        className="relative z-10 font-display text-6xl sm:text-7xl font-bold text-transparent bg-clip-text bg-gradient-to-br from-snow via-gold to-[#b8932f]"
      >
        PAULA
      </motion.h1>

      {/* Divider */}
      <motion.div
        initial={{ width: 0, opacity: 0 }}
        animate={{ width: '8rem', opacity: 1 }}
        transition={{ duration: 1, delay: 1 }}
        className="relative z-10 h-px my-5 bg-gradient-to-r from-transparent via-gold to-transparent"
      />

      {/* Tagline */}
      <motion.p
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 1, delay: 1.2 }}
        className="relative z-10 font-display italic text-snow/70 text-lg sm:text-xl tracking-wide"
      >
        Twoja elegancka asystentka AI
      </motion.p>

      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 1, delay: 2.4 }}
        className="absolute bottom-10 z-10 text-xs uppercase tracking-[0.4em] text-gold/60"
      >
        Dotknij, aby wejść
      </motion.p>
    </motion.div>
  );
}