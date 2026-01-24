import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Heart, MessageCircle, X } from 'lucide-react';
import { Button } from "@/components/ui/button";

const icebreakers = [
  "Gdybyś mógł/mogła teleportować się w jedno miejsce, gdzie by to było?",
  "Kawa czy herbata? I dlaczego? ☕",
  "Jaki był ostatni film który Cię zachwycił?",
  "Gdybyś miał/a supermocy, jaką byś wybrał/a?",
  "Co jest na Twojej liście rzeczy do zrobienia przed 30/40/50?",
  "Pies czy kot? Trudne pytanie!",
  "Jaka piosenka poprawia Ci humor?",
  "Najlepsze jedzenie jakie kiedykolwiek jadłeś/aś?",
  "Poranek czy wieczór - kiedy jesteś bardziej sobą?",
  "Gdybyś mógł/mogła nauczyć się czegokolwiek w jeden dzień, co by to było?",
];

export default function MatchPopup({ isOpen, onClose, matchedUser, onSendMessage, isFromRadar }) {
  const randomIcebreaker = icebreakers[Math.floor(Math.random() * icebreakers.length)];

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.5, opacity: 0 }}
            transition={{ type: "spring", damping: 15 }}
            onClick={e => e.stopPropagation()}
            className="bg-white rounded-3xl p-8 max-w-sm w-full text-center shadow-2xl"
          >
            {/* Close button */}
            <button
              onClick={onClose}
              className="absolute top-4 right-4 p-2 text-gray-400 hover:text-gray-600"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Hearts animation */}
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1, rotate: [0, -10, 10, 0] }}
              transition={{ delay: 0.2 }}
              className="relative mx-auto w-24 h-24 mb-6"
            >
              <div className="absolute inset-0 bg-gradient-to-r from-pink-500 to-rose-500 rounded-full flex items-center justify-center">
                <Heart className="w-12 h-12 text-white" fill="white" />
              </div>
              <motion.div
                animate={{ scale: [1, 1.3, 1] }}
                transition={{ repeat: Infinity, duration: 1.5 }}
                className="absolute inset-0 bg-pink-500/30 rounded-full"
              />
            </motion.div>

            <motion.h2
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.3 }}
              className="text-3xl font-bold bg-gradient-to-r from-pink-500 to-purple-500 bg-clip-text text-transparent mb-2"
            >
              {isFromRadar ? 'Połączenie!' : 'To Match!'}
            </motion.h2>

            <motion.p
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.4 }}
              className="text-gray-500 mb-6"
            >
              {isFromRadar 
                ? `${matchedUser?.anonymous_name || 'Ktoś'} odpowiedział/a na Twój ping!`
                : `Ty i ${matchedUser?.display_name || 'ktoś'} się polubiliście!`
              }
            </motion.p>

            {/* Icebreaker */}
            <motion.div
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.5 }}
              className="bg-gradient-to-r from-amber-50 to-orange-50 rounded-2xl p-4 mb-6"
            >
              <p className="text-xs text-amber-600 font-semibold mb-1">💡 Spark Question</p>
              <p className="text-gray-700 text-sm">{randomIcebreaker}</p>
            </motion.div>

            <motion.div
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.6 }}
              className="flex gap-3"
            >
              <Button
                variant="outline"
                onClick={onClose}
                className="flex-1 rounded-xl py-6"
              >
                Później
              </Button>
              <Button
                onClick={onSendMessage}
                className="flex-1 rounded-xl py-6 bg-gradient-to-r from-pink-500 to-purple-500 hover:from-pink-600 hover:to-purple-600"
              >
                <MessageCircle className="w-5 h-5 mr-2" />
                Napisz
              </Button>
            </motion.div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}