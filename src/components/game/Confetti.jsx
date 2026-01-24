import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

const colors = ['#f97316', '#a855f7', '#06b6d4', '#10b981', '#f43f5e', '#eab308'];

const ConfettiPiece = ({ delay, startX }) => {
  const color = colors[Math.floor(Math.random() * colors.length)];
  const size = Math.random() * 10 + 6;
  const rotation = Math.random() * 360;
  const xOffset = (Math.random() - 0.5) * 400;

  return (
    <motion.div
      initial={{ 
        x: startX, 
        y: -20, 
        rotate: 0, 
        opacity: 1,
        scale: 0 
      }}
      animate={{ 
        x: startX + xOffset, 
        y: window.innerHeight + 50, 
        rotate: rotation + 720,
        opacity: [1, 1, 0],
        scale: [0, 1, 1]
      }}
      transition={{ 
        duration: 2.5 + Math.random(), 
        delay,
        ease: "easeOut"
      }}
      style={{
        position: 'fixed',
        top: 0,
        left: '50%',
        width: size,
        height: size,
        backgroundColor: color,
        borderRadius: Math.random() > 0.5 ? '50%' : '2px',
        zIndex: 100,
        pointerEvents: 'none',
      }}
    />
  );
};

export default function Confetti({ trigger }) {
  const [pieces, setPieces] = useState([]);

  useEffect(() => {
    if (trigger) {
      const newPieces = Array.from({ length: 50 }, (_, i) => ({
        id: `${Date.now()}-${i}`,
        delay: Math.random() * 0.3,
        startX: (Math.random() - 0.5) * 200,
      }));
      setPieces(newPieces);
      
      const timer = setTimeout(() => {
        setPieces([]);
      }, 3500);
      
      return () => clearTimeout(timer);
    }
  }, [trigger]);

  return (
    <AnimatePresence>
      {pieces.map(piece => (
        <ConfettiPiece 
          key={piece.id} 
          delay={piece.delay} 
          startX={piece.startX} 
        />
      ))}
    </AnimatePresence>
  );
}