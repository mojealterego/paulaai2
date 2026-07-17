import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Sparkles, Images, Brain } from 'lucide-react';
import { Button } from '@/components/ui/button';
import GalleryGrid from '@/components/paula/GalleryGrid';
import MoodChart from '@/components/paula/MoodChart';

const TABS = [
  { id: 'gallery', label: 'Galeria', icon: Images, desc: 'Wspólne zdjęcia z rozmów' },
  { id: 'mood', label: 'Nastrój', icon: Brain, desc: 'Historia nastrojów Pauli' },
];

export default function PaulaMemories() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('gallery');

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-950 via-slate-900 to-gray-950 text-white">
      <div className="max-w-3xl mx-auto p-4 sm:p-8">
        {/* Header */}
        <div className="flex items-center gap-3 mb-6">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate('/PaulaAI')}
            className="text-white/60 hover:text-white hover:bg-white/10"
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-violet-500 to-pink-500 flex items-center justify-center shadow-lg shadow-pink-500/30">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold">Nasze wspomnienia</h1>
              <p className="text-xs text-white/50">Wspólne chwile z Paulą</p>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 mb-6">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border transition-all text-sm font-medium ${
                  active
                    ? 'border-pink-400/60 bg-gradient-to-r from-violet-500/20 to-pink-500/20 text-white'
                    : 'border-white/10 bg-white/5 text-white/60 hover:bg-white/10'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Active tab description */}
        <p className="text-sm text-white/50 mb-4">
          {TABS.find((t) => t.id === activeTab)?.desc}
        </p>

        {/* Content */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
          >
            {activeTab === 'gallery' ? <GalleryGrid /> : <MoodChart />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}