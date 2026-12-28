import React from 'react';
import { motion } from 'framer-motion';
import { Plus, MessageSquare, Trash2, ChevronLeft, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';

export default function ConversationSidebar({ conversations, activeId, onSelect, onCreate, onDelete, isOpen, onClose }) {
  return (
    <>
      {/* Overlay mobile */}
      {isOpen && (
        <div className="fixed inset-0 bg-black/40 z-20 md:hidden" onClick={onClose} />
      )}

      <aside className={`
        fixed md:relative top-0 left-0 h-full w-72 bg-background text-foreground border-r border-primary/20 z-30
        flex flex-col transition-transform duration-300
        ${isOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
      `}>
        {/* Header */}
        <div className="px-5 py-6 border-b border-primary/15 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-full border border-primary/50 bg-primary/10 text-primary flex items-center justify-center text-sm">
              ✨
            </div>
            <span className="font-heading text-xl tracking-wide text-primary">Paula AI</span>
          </div>
          <button onClick={onClose} className="md:hidden p-1 hover:bg-primary/10 rounded-lg">
            <ChevronLeft className="w-5 h-5" />
          </button>
        </div>

        {/* New chat */}
        <div className="p-3">
          <Button
            onClick={onCreate}
            className="w-full bg-primary text-primary-foreground hover:bg-primary/90 rounded-xl flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Nowa rozmowa
          </Button>
        </div>

        {/* Conversations list */}
        <div className="flex-1 overflow-y-auto px-2 space-y-1">
          {conversations.length === 0 && (
            <p className="text-muted-foreground text-sm text-center py-8">Brak rozmów</p>
          )}
          {conversations.map((conv) => (
            <motion.div
              key={conv.id}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              className={`group flex items-center gap-2 px-3 py-2.5 rounded-xl cursor-pointer transition-colors ${
                activeId === conv.id
                  ? 'bg-primary/10 border border-primary/30'
                  : 'hover:bg-secondary'
              }`}
              onClick={() => onSelect(conv)}
            >
              <MessageSquare className="w-4 h-4 text-primary/70 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{conv.title}</p>
                {conv.last_message_preview && (
                  <p className="text-xs text-muted-foreground truncate">{conv.last_message_preview}</p>
                )}
              </div>
              <button
                onClick={(e) => { e.stopPropagation(); onDelete(conv.id); }}
                className="p-2 rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors" aria-label="Usuń rozmowę"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          ))}
        </div>

        {/* Footer */}
        <div className="p-5 border-t border-primary/15 text-xs text-muted-foreground">
          <Link to="/connect" className="mb-4 block text-sm text-primary hover:underline">Połącz asystenta AI</Link>
          <div className="flex items-center gap-1">
            <Sparkles className="w-3 h-3" />
            <span>Pamięć długoterminowa aktywna</span>
          </div>
        </div>
      </aside>
    </>
  );
}