import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Sparkles, Images, Brain, BookOpen, ShieldCheck, CalendarDays } from 'lucide-react';
import PrivacyPanel from '@/components/paula/PrivacyPanel';
import { Button } from '@/components/ui/button';
import GalleryGrid from '@/components/paula/GalleryGrid';
import MoodChart from '@/components/paula/MoodChart';
import MemoryList from '@/components/paula/MemoryList';
import PersonalMemories from '@/components/paula/PersonalMemories';
import MemoryCalendar from '@/components/paula/MemoryCalendar';

const TABS = [
  { id: 'gallery', label: 'Galeria', icon: Images, desc: 'Wspólne zdjęcia z rozmów' },
  { id: 'mood', label: 'Nastrój', icon: Brain, desc: 'Historia nastrojów Pauli' },
  { id: 'memory', label: 'Pamięć', icon: BookOpen, desc: 'Co Paula o Tobie pamięta' },
  { id: 'calendar', label: 'Kalendarz', icon: CalendarDays, desc: 'Wspomnienia według daty' },
  { id: 'privacy', label: 'Prywatność', icon: ShieldCheck, desc: 'Pełna kontrola nad Twoimi danymi' },
];

export default function PaulaMemories() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('gallery');

  return (
    <div className="min-h-screen bg-background text-foreground">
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
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-gold to-obsidian-soft flex items-center justify-center shadow-lg shadow-gold/30 text-obsidian">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-heading text-2xl text-primary">Nasze wspomnienia</h1>
              <p className="text-xs text-white/50">Wspólne chwile z Paulą</p>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 mb-6 overflow-x-auto">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex shrink-0 items-center gap-2 px-4 py-2.5 rounded-xl border transition-all text-sm font-medium ${
                  active
                    ? 'border-primary/60 bg-primary/15 text-foreground'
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
            {activeTab === 'gallery' ? <GalleryGrid /> : activeTab === 'mood' ? <MoodChart /> : activeTab === 'memory' ? <div className="space-y-5"><PersonalMemories /><MemoryList /></div> : activeTab === 'calendar' ? <MemoryCalendar /> : <PrivacyPanel />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}