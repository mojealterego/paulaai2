import React, { useState } from 'react';
import { Camera, Video, X, Send } from 'lucide-react';
import { Input } from '@/components/ui/input';

const MODES = [
  { id: 'photo', label: 'Zdjęcie', icon: Camera, prefix: '/foto' },
  { id: 'video', label: 'Wideo', icon: Video, prefix: '/wideo' },
];

export default function MediaGenerator({ onSend, disabled }) {
  const [mode, setMode] = useState(null);
  const [prompt, setPrompt] = useState('');
  const active = MODES.find((m) => m.id === mode);

  const submit = () => {
    if (!mode || disabled) return;
    const fallback = mode === 'photo' ? 'elegancki portret w złotej sukni' : 'pozdrawiasz mnie czule';
    onSend({ content: `${active.prefix} ${prompt.trim() || fallback}` });
    setPrompt('');
    setMode(null);
  };

  return (
    <div className="px-3 pb-1 relative z-10">
      {mode ? (
        <div className="flex items-center gap-2 bg-black/40 backdrop-blur-xl border border-gold/30 rounded-2xl p-2">
          <active.icon className="w-4 h-4 text-gold ml-1 flex-shrink-0" />
          <Input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
            placeholder={mode === 'photo' ? 'Opisz zdjęcie, np. w złotej sukni…' : 'Opisz wideo, np. pozdrawiasz mnie…'}
            className="bg-transparent border-0 text-snow placeholder:text-white/30 h-8 text-sm focus-visible:ring-0"
          />
          <button
            onClick={submit}
            disabled={disabled}
            className="p-2 rounded-xl bg-gold text-obsidian disabled:opacity-40 transition-opacity"
            title="Wygeneruj"
          >
            <Send className="w-4 h-4" />
          </button>
          <button
            onClick={() => { setMode(null); setPrompt(''); }}
            className="p-2 rounded-xl text-white/50 hover:text-white transition-colors"
            title="Anuluj"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div className="flex gap-2">
          {MODES.map((m) => (
            <button
              key={m.id}
              onClick={() => setMode(m.id)}
              disabled={disabled}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-background/60 backdrop-blur border border-primary/25 text-xs text-foreground/80 hover:text-primary hover:border-primary/60 transition-colors disabled:opacity-40"
            >
              <m.icon className="w-3.5 h-3.5" />
              {m.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}