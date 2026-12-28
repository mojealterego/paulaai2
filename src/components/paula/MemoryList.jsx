import React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { motion } from 'framer-motion';
import { Brain, Eraser } from 'lucide-react';
import moment from 'moment';

export default function MemoryList() {
  const queryClient = useQueryClient();
  const { data: conversations = [], isLoading } = useQuery({
    queryKey: ['memoryConversations'],
    queryFn: () => base44.entities.Conversation.list('-updated_date', 50),
  });

  const forget = useMutation({
    mutationFn: (id) => base44.entities.Conversation.update(id, { summary: '' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['memoryConversations'] });
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
  });

  const memories = conversations.filter((c) => c.summary);

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <div className="w-8 h-8 border-4 border-white/20 border-t-gold rounded-full animate-spin" />
      </div>
    );
  }

  if (!memories.length) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center px-4">
        <div className="w-14 h-14 rounded-full bg-gradient-to-br from-gold/30 to-obsidian-soft border border-gold/40 flex items-center justify-center mb-4">
          <Brain className="w-7 h-7 text-gold" />
        </div>
        <p className="text-white/60 text-sm max-w-xs">
          Paula nie ma jeszcze wspomnień. Po dłuższej rozmowie sama zapamięta najważniejsze fakty o Tobie.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {memories.map((m, i) => (
        <motion.div
          key={m.id}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.04 }}
          className="bg-black/30 backdrop-blur rounded-2xl border border-gold/20 p-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-heading text-gold text-sm font-semibold truncate">{m.title}</h3>
              <p className="text-xs text-white/40 mt-0.5">
                {moment(m.updated_date).format('D MMM YYYY, HH:mm')} · {m.message_count || 0} wiadomości
              </p>
            </div>
            <button
              onClick={() => forget.mutate(m.id)}
              className="p-2 rounded-xl text-white/40 hover:text-burgundy hover:bg-white/5 transition-colors flex-shrink-0"
              title="Zapomnij to wspomnienie"
            >
              <Eraser className="w-4 h-4" />
            </button>
          </div>
          <p className="text-sm text-snow/80 leading-relaxed mt-2">{m.summary}</p>
        </motion.div>
      ))}
    </div>
  );
}