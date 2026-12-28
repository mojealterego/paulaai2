import React from 'react';
import { motion } from 'framer-motion';
import { MessageCircle, Eye, EyeOff } from 'lucide-react';
import { Badge } from "@/components/ui/badge";

export default function ChatList({ matches, profiles, currentUserId, onSelectChat, onRevealProfile }) {
  if (!matches || matches.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 px-4">
        <div className="w-20 h-20 bg-secondary rounded-full flex items-center justify-center mb-4">
          <MessageCircle className="w-10 h-10 text-gray-300" />
        </div>
        <h3 className="text-lg font-semibold text-foreground mb-1">Brak rozmów</h3>
        <p className="text-muted-foreground text-center text-sm">
          Twoje dopasowania pojawią się tutaj
        </p>
      </div>
    );
  }

  return (
    <div className="divide-y divide-primary/15">
      {matches.map((match, index) => {
        const otherUserId = match.user1_id === currentUserId ? match.user2_id : match.user1_id;
        const otherProfile = profiles[otherUserId];
        const isRevealed = (match.user1_id === currentUserId && match.user2_revealed) || 
                          (match.user2_id === currentUserId && match.user1_revealed);
        const hasRevealed = (match.user1_id === currentUserId && match.user1_revealed) ||
                           (match.user2_id === currentUserId && match.user2_revealed);
        const isFromRadar = match.started_from === 'radar';

        return (
          <motion.div
            key={match.id}
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: index * 0.05 }}
            className="flex items-center gap-4 p-4 hover:bg-primary/5 cursor-pointer transition-colors"
            onClick={() => onSelectChat(match)}
          >
            {/* Avatar */}
            <div className="relative">
              <div className={`w-14 h-14 rounded-full flex items-center justify-center text-2xl ${
                isRevealed 
                  ? 'bg-gradient-to-r from-obsidian-soft to-primary/30' 
                  : 'bg-secondary'
              }`}>
                {isRevealed && otherProfile?.photos?.[0] ? (
                  <img 
                    src={otherProfile.photos[0]} 
                    alt=""
                    className="w-full h-full rounded-full object-cover"
                  />
                ) : (
                  <span>{otherProfile?.avatar_emoji || '👤'}</span>
                )}
              </div>
              {isFromRadar && (
                <div className="absolute -top-1 -right-1 w-5 h-5 bg-blue-500 rounded-full flex items-center justify-center">
                  <span className="text-xs">📡</span>
                </div>
              )}
            </div>

            {/* Info */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <h4 className="font-semibold text-foreground truncate">
                  {isRevealed 
                    ? otherProfile?.display_name 
                    : otherProfile?.anonymous_name || 'Anonim'}
                </h4>
                {!isRevealed && (
                  <Badge variant="secondary" className="text-xs bg-secondary">
                    <EyeOff className="w-3 h-3 mr-1" />
                    Ukryty
                  </Badge>
                )}
              </div>
              <p className="text-sm text-muted-foreground truncate">
                {match.icebreaker_question || 'Rozpocznij rozmowę...'}
              </p>
            </div>

            {/* Reveal button */}
            {!hasRevealed && (
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={(e) => {
                  e.stopPropagation();
                  onRevealProfile(match);
                }}
                className="p-2 bg-gradient-to-r from-obsidian-soft to-primary text-white rounded-xl text-xs font-semibold flex items-center gap-1"
              >
                <Eye className="w-4 h-4" />
                Pokaż się
              </motion.button>
            )}
          </motion.div>
        );
      })}
    </div>
  );
}