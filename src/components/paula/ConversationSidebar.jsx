import React from 'react';
import { motion } from 'framer-motion';
import { Plus, MessageSquare, Trash2, ChevronLeft, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function ConversationSidebar({ conversations, activeId, onSelect, onCreate, onDelete, isOpen, onClose }) {
  return (
    <>
      {/* Overlay mobile */}
      {isOpen && (
        <div className="fixed inset-0 bg-black/40 z-20 md:hidden" onClick={onClose} />
      )}

      <aside className={`
        fixed md:relative top-0 left-0 h-full w-72 bg-gray-900 dark:bg-gray-950 text-white z-30
        flex flex-col transition-transform duration-300
        ${isOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
      `}>
        {/* Header */}
        <div className="p-4 border-b border-gray-700 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-pink-500 to-violet-600 flex items-center justify-center text-sm">
              ✨
            </div>
            <span className="font-bold text-lg">Paula AI</span>
          </div>
          <button onClick={onClose} className="md:hidden p-1 hover:bg-gray-700 rounded-lg">
            <ChevronLeft className="w-5 h-5" />
          </button>
        </div>

        {/* New chat */}
        <div className="p-3">
          <Button
            onClick={onCreate}
            className="w-full bg-violet-600 hover:bg-violet-700 rounded-xl flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Nowa rozmowa
          </Button>
        </div>

        {/* Conversations list */}
        <div className="flex-1 overflow-y-auto px-2 space-y-1">
          {conversations.length === 0 && (
            <p className="text-gray-500 text-sm text-center py-8">Brak rozmów</p>
          )}
          {conversations.map((conv) => (
            <motion.div
              key={conv.id}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              className={`group flex items-center gap-2 px-3 py-2.5 rounded-xl cursor-pointer transition-colors ${
                activeId === conv.id
                  ? 'bg-violet-600/30 border border-violet-500/40'
                  : 'hover:bg-gray-800'
              }`}
              onClick={() => onSelect(conv)}
            >
              <MessageSquare className="w-4 h-4 text-gray-400 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{conv.title}</p>
                {conv.last_message_preview && (
                  <p className="text-xs text-gray-500 truncate">{conv.last_message_preview}</p>
                )}
              </div>
              <button
                onClick={(e) => { e.stopPropagation(); onDelete(conv.id); }}
                className="opacity-0 group-hover:opacity-100 p-1 hover:bg-red-500/20 rounded text-gray-500 hover:text-red-400 transition-all"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          ))}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-gray-700 text-xs text-gray-500">
          <div className="flex items-center gap-1">
            <Sparkles className="w-3 h-3" />
            <span>Pamięć długoterminowa aktywna</span>
          </div>
        </div>
      </aside>
    </>
  );
}