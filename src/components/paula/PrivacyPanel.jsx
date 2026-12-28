import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { ShieldCheck, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';

export default function PrivacyPanel() {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  const forgetLastHour = async () => {
    setBusy(true);
    const me = await base44.auth.me();
    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    await base44.entities.ChatMessage.deleteMany({
      created_by_id: me.id,
      created_date: { $gte: since },
    });
    setBusy(false);
    toast({ title: 'Paula zapomniała ostatnią godzinę 🌙' });
  };

  return (
    <div className="space-y-4">
      <div className="bg-black/30 backdrop-blur rounded-2xl border border-gold/20 p-5">
        <div className="flex items-center gap-2 mb-2">
          <ShieldCheck className="w-5 h-5 text-gold" />
          <h3 className="font-heading text-gold font-semibold">Twoja prywatność</h3>
        </div>
        <ul className="text-sm text-snow/80 space-y-1.5 list-disc pl-5">
          <li>Paula jest sztuczną inteligencją i nigdy nie udaje człowieka.</li>
          <li>Pamięć rozmów możesz przeglądać i usuwać w zakładce „Pamięć”.</li>
          <li>Nie sprzedajemy Twoich danych i nie manipulujemy Twoimi emocjami.</li>
          <li>W kryzysie Paula wskaże Ci numery, pod którymi uzyskasz pomoc człowieka.</li>
        </ul>
      </div>
      <Button
        onClick={forgetLastHour}
        disabled={busy}
        className="w-full bg-gradient-to-r from-gold to-burgundy text-obsidian border-0 hover:brightness-110"
      >
        <Trash2 className="w-4 h-4" />
        {busy ? 'Usuwanie…' : 'Zapomnij ostatnią godzinę'}
      </Button>
    </div>
  );
}