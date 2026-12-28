import React, { useState } from 'react';
import { pl } from 'date-fns/locale';
import { Calendar } from '@/components/ui/calendar';
import MemoryDayList from '@/components/paula/MemoryDayList';

export default function MemoryCalendar() {
  const [day, setDay] = useState(new Date());

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-primary/25 bg-card p-4 sm:p-6">
        <h2 className="font-heading text-xl text-primary">Kalendarz wspomnień</h2>
        <p className="mt-2 text-sm text-muted-foreground">Wybierz dzień, aby zobaczyć własne wspomnienia i podsumowania rozmów rozpoczętych tego dnia.</p>
        <div className="mt-4 flex justify-center"><Calendar mode="single" locale={pl} selected={day} onSelect={(date) => date && setDay(date)} /></div>
      </section>
      <MemoryDayList day={day} />
    </div>
  );
}