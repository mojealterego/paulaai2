import React, { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { format, parseISO, subDays, isSameDay, startOfDay } from 'date-fns';
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from 'recharts';
import { Loader2, Brain } from 'lucide-react';

const MOOD_VALUE = {
  calm: 0,
  playful: 1,
  intellectual: 2,
  flirty: 3,
};

const MOOD_LABEL = {
  calm: { label: 'Spokojny', emoji: '🌙', color: '#a78bfa' },
  playful: { label: 'Zabawowy', emoji: '🎉', color: '#c084fc' },
  intellectual: { label: 'Analityczny', emoji: '🧠', color: '#60a5fa' },
  flirty: { label: 'Zalotny', emoji: '💋', color: '#f472b6' },
};

const DAY_COUNT = 14;

export default function MoodChart() {
  const { data: conversations = [], isLoading } = useQuery({
    queryKey: ['conversations'],
    queryFn: () => base44.entities.Conversation.list('-updated_date', 200),
  });

  const { chartData, totals } = useMemo(() => {
    const today = startOfDay(new Date());
    const days = [];
    for (let i = DAY_COUNT - 1; i >= 0; i--) {
      const d = subDays(today, i);
      days.push({ date: d, moodCounts: { calm: 0, playful: 0, intellectual: 0, flirty: 0 } });
    }

    conversations.forEach((c) => {
      if (!c.mood) return;
      const ref = c.updated_date || c.created_date;
      if (!ref) return;
      try {
        const d = parseISO(ref);
        const day = days.find((x) => isSameDay(x.date, d));
        if (day) day.moodCounts[c.mood] = (day.moodCounts[c.mood] || 0) + 1;
      } catch {
        /* ignore invalid date */
      }
    });

    const series = days.map((day) => {
      const counts = day.moodCounts;
      const total = Object.values(counts).reduce((a, b) => a + b, 0);
      let dominant = 'calm';
      let max = 0;
      Object.entries(counts).forEach(([m, n]) => {
        if (n > max) { max = n; dominant = m; }
      });
      return {
        date: format(day.date, 'dd.MM'),
        mood: total === 0 ? null : MOOD_VALUE[dominant],
        dominant,
        total,
      };
    });

    const totals = { calm: 0, playful: 0, intellectual: 0, flirty: 0 };
    days.forEach((d) => Object.keys(totals).forEach((k) => { totals[k] += d.moodCounts[k]; }));

    return { chartData: series, totals };
  }, [conversations]);

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="w-7 h-7 animate-spin text-white/40" />
      </div>
    );
  }

  const hasData = conversations.some((c) => c.mood);

  return (
    <div className="space-y-5">
      {hasData ? (
        <>
          <div className="bg-white/5 border border-white/10 rounded-2xl p-4">
            <div className="flex items-center gap-2 mb-1">
              <Brain className="w-4 h-4 text-pink-400" />
              <h3 className="font-semibold text-white text-sm">Historia nastrojów Pauli</h3>
            </div>
            <p className="text-xs text-white/40 mb-4">
              Dominujący nastrój z poszczególnych dni — ostatnie {DAY_COUNT} dni
            </p>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="moodGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#f472b6" stopOpacity={0.6} />
                      <stop offset="100%" stopColor="#a78bfa" stopOpacity={0.1} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                  <XAxis
                    dataKey="date"
                    stroke="rgba(255,255,255,0.4)"
                    fontSize={11}
                    tickLine={false}
                    interval={1}
                  />
                  <YAxis
                    domain={[0, 3]}
                    ticks={[0, 1, 2, 3]}
                    tickFormatter={(v) => MOOD_LABEL[Object.keys(MOOD_VALUE).find((k) => MOOD_VALUE[k] === v)].emoji}
                    stroke="rgba(255,255,255,0.4)"
                    fontSize={14}
                    width={32}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      background: 'rgba(20,20,30,0.95)',
                      border: '1px solid rgba(255,255,255,0.15)',
                      borderRadius: 12,
                      color: '#fff',
                    }}
                    labelStyle={{ color: 'rgba(255,255,255,0.6)' }}
                    formatter={(value, _name, item) => {
                      const point = item?.payload;
                      if (!point || point.mood === null) return ['Brak rozmów', ''];
                      return [MOOD_LABEL[point.dominant].label, 'Nastrój'];
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="mood"
                    stroke="#f472b6"
                    strokeWidth={2}
                    fill="url(#moodGradient)"
                    connectNulls
                    dot={{ r: 3, fill: '#f472b6', strokeWidth: 0 }}
                    activeDot={{ r: 5 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Mood summary */}
          <div className="bg-white/5 border border-white/10 rounded-2xl p-4">
            <h3 className="font-semibold text-white text-sm mb-3">Podsumowanie</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {Object.entries(MOOD_LABEL).map(([id, m]) => {
                const count = totals[id] || 0;
                const max = Math.max(...Object.values(totals), 1);
                const pct = Math.round((count / max) * 100);
                return (
                  <div key={id} className="bg-white/5 rounded-xl p-3 border border-white/5">
                    <div className="flex items-center gap-1.5 mb-2">
                      <span className="text-lg">{m.emoji}</span>
                      <span className="text-xs text-white/70">{m.label}</span>
                    </div>
                    <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, background: m.color }}
                      />
                    </div>
                    <p className="text-xs text-white/40 mt-1.5">{count} {count === 1 ? 'rozmowa' : 'rozmów'}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      ) : (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mb-4 border border-white/10">
            <Brain className="w-7 h-7 text-white/40" />
          </div>
          <p className="text-white/60 font-medium">Brak danych o nastroju</p>
          <p className="text-sm text-white/40 mt-1 max-w-xs">
            Zacznij rozmawiać z Paulą — jej nastrój będzie się zmieniał w zależności od Waszej rozmowy i ukaże się tutaj.
          </p>
        </div>
      )}
    </div>
  );
}