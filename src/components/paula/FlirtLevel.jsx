import React from 'react';

export const FLIRT_LEVELS = [
  { value: 'neutral', label: 'Neutralna', hint: 'Mów rzeczowo i życzliwie, bez flirtu ani czułych zwrotów.' },
  { value: 'warm', label: 'Czuła', hint: 'Mów ciepło i troskliwie, bez nachalnego flirtu.' },
  { value: 'subtle', label: 'Kokieteryjna', hint: 'Używaj subtelnej kokieterii i lekkiego humoru, gdy pasują do rozmowy.' },
  { value: 'bold', label: 'Zmysłowa', hint: 'Możesz być śmielsza, zmysłowa i figlarna, zachowując wyczucie kontekstu i granic.' },
];

export default function FlirtLevel({ value, onChange, disabled = false, compact = false }) {
  return (
    <label className={compact ? 'flex items-center gap-3 text-xs text-muted-foreground' : 'flex flex-col gap-2 text-sm text-foreground'}>
      <span className="font-medium">Poziom kokieteryjności</span>
      <select aria-label="Poziom kokieteryjności Pauli" value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)} className="min-w-0 rounded-lg border border-primary/30 bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-50">
        {FLIRT_LEVELS.map((level) => <option key={level.value} value={level.value}>{level.label}</option>)}
      </select>
    </label>
  );
}