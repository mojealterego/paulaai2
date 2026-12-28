import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sparkles, Check, X } from 'lucide-react';

const generateProblem = (level, operation) => {
  let num1, num2, answer, symbol;
  
  const maxNum = level === 1 ? 10 : level === 2 ? 20 : level === 3 ? 50 : 100;
  const minNum = level === 1 ? 1 : level === 2 ? 5 : level === 3 ? 10 : 20;
  
  switch (operation) {
    case 'addition':
      num1 = Math.floor(Math.random() * maxNum) + minNum;
      num2 = Math.floor(Math.random() * maxNum) + minNum;
      answer = num1 + num2;
      symbol = '+';
      break;
    case 'subtraction':
      num1 = Math.floor(Math.random() * maxNum) + minNum + maxNum;
      num2 = Math.floor(Math.random() * maxNum) + minNum;
      answer = num1 - num2;
      symbol = '−';
      break;
    case 'multiplication':
      const multMax = level === 1 ? 5 : level === 2 ? 10 : level === 3 ? 12 : 15;
      num1 = Math.floor(Math.random() * multMax) + 1;
      num2 = Math.floor(Math.random() * multMax) + 1;
      answer = num1 * num2;
      symbol = '×';
      break;
    case 'division':
      const divMax = level === 1 ? 5 : level === 2 ? 10 : level === 3 ? 12 : 15;
      num2 = Math.floor(Math.random() * divMax) + 1;
      answer = Math.floor(Math.random() * divMax) + 1;
      num1 = num2 * answer;
      symbol = '÷';
      break;
    default:
      num1 = Math.floor(Math.random() * 10) + 1;
      num2 = Math.floor(Math.random() * 10) + 1;
      answer = num1 + num2;
      symbol = '+';
  }
  
  return { num1, num2, answer, symbol, operation };
};

export default function MathProblem({ level, operation, onAnswer, disabled }) {
  const [problem, setProblem] = useState(() => generateProblem(level, operation));
  const [userAnswer, setUserAnswer] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [shake, setShake] = useState(false);

  useEffect(() => {
    setProblem(generateProblem(level, operation));
    setUserAnswer('');
    setFeedback(null);
  }, [level, operation]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (disabled || !userAnswer) return;
    
    const isCorrect = parseInt(userAnswer) === problem.answer;
    setFeedback(isCorrect ? 'correct' : 'incorrect');
    
    if (!isCorrect) {
      setShake(true);
      setTimeout(() => setShake(false), 500);
    }
    
    setTimeout(() => {
      onAnswer(isCorrect, problem.operation);
      setProblem(generateProblem(level, operation));
      setUserAnswer('');
      setFeedback(null);
    }, isCorrect ? 800 : 1200);
  };

  const operationColors = {
    addition: 'from-emerald-400 to-teal-500',
    subtraction: 'from-orange-400 to-amber-500',
    multiplication: 'from-violet-400 to-purple-500',
    division: 'from-pink-400 to-rose-500',
  };

  return (
    <motion.div
      animate={shake ? { x: [-10, 10, -10, 10, 0] } : {}}
      transition={{ duration: 0.4 }}
      className="w-full"
    >
      <div className={`bg-gradient-to-br from-card to-secondary border border-primary/30 p-8 md:p-12 rounded-3xl shadow-2xl`}>
        <motion.div
          key={`${problem.num1}-${problem.num2}`}
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="text-center"
        >
          <div className="flex items-center justify-center gap-4 md:gap-8 text-white mb-8">
            <motion.span 
              className="text-5xl md:text-7xl font-bold"
              initial={{ y: -20 }}
              animate={{ y: 0 }}
            >
              {problem.num1}
            </motion.span>
            <motion.span 
              className="text-4xl md:text-6xl font-bold opacity-90"
              initial={{ scale: 0 }}
              animate={{ scale: 1, rotate: [0, 10, -10, 0] }}
              transition={{ delay: 0.1 }}
            >
              {problem.symbol}
            </motion.span>
            <motion.span 
              className="text-5xl md:text-7xl font-bold"
              initial={{ y: 20 }}
              animate={{ y: 0 }}
            >
              {problem.num2}
            </motion.span>
            <span className="text-4xl md:text-6xl font-bold opacity-90">=</span>
            <span className="text-4xl md:text-6xl font-bold">?</span>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col items-center gap-4">
            <div className="relative">
              <Input
                type="number"
                value={userAnswer}
                onChange={(e) => setUserAnswer(e.target.value)}
                className="w-40 h-16 text-3xl text-center font-bold rounded-2xl border-4 border-white/30 bg-white/20 text-white placeholder:text-white/50 focus:border-white focus:ring-0"
                placeholder="?"
                disabled={disabled || feedback !== null}
                autoFocus
              />
              <AnimatePresence>
                {feedback && (
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0 }}
                    className={`absolute -right-4 -top-4 p-2 rounded-full ${
                      feedback === 'correct' ? 'bg-green-400' : 'bg-red-400'
                    }`}
                  >
                    {feedback === 'correct' ? (
                      <Check className="w-6 h-6 text-white" />
                    ) : (
                      <X className="w-6 h-6 text-white" />
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <Button
              type="submit"
              disabled={disabled || !userAnswer || feedback !== null}
              className="px-8 py-6 text-xl font-bold rounded-2xl bg-primary text-primary-foreground hover:bg-primary/90 shadow-lg hover:shadow-xl transition-all"
            >
              <Sparkles className="w-5 h-5 mr-2" />
              Check Answer
            </Button>
          </form>

          <AnimatePresence>
            {feedback === 'incorrect' && (
              <motion.p
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="mt-4 text-white/90 text-lg"
              >
                The answer was <span className="font-bold">{problem.answer}</span>. Keep trying!
              </motion.p>
            )}
          </AnimatePresence>
        </motion.div>
      </div>
    </motion.div>
  );
}