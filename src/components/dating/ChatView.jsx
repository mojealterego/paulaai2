import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Send, Eye, EyeOff, Sparkles } from 'lucide-react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

export default function ChatView({ 
  match, 
  otherProfile, 
  messages, 
  currentUserId, 
  onSend, 
  onBack, 
  onReveal,
  isRevealed,
  hasRevealed 
}) {
  const [newMessage, setNewMessage] = useState('');
  const messagesEndRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = (e) => {
    e.preventDefault();
    if (!newMessage.trim()) return;
    onSend(newMessage);
    setNewMessage('');
  };

  return (
    <div className="flex flex-col h-full bg-background">
      {/* Header */}
      <div className="bg-card border-b border-primary/20 px-4 py-3 flex items-center gap-4">
        <button onClick={onBack} className="p-2 hover:bg-secondary rounded-full">
          <ArrowLeft className="w-5 h-5 text-muted-foreground" />
        </button>
        
        <div className="flex items-center gap-3 flex-1">
          <div className="w-10 h-10 rounded-full bg-gradient-to-r from-secondary to-primary/30 flex items-center justify-center overflow-hidden">
            {isRevealed && otherProfile?.photos?.[0] ? (
              <img src={otherProfile.photos[0]} alt="" className="w-full h-full object-cover" />
            ) : (
              <span className="text-xl">{otherProfile?.avatar_emoji || '👤'}</span>
            )}
          </div>
          <div>
            <h3 className="font-semibold text-foreground">
              {isRevealed ? otherProfile?.display_name : otherProfile?.anonymous_name || 'Anonim'}
            </h3>
            <div className="flex items-center gap-1">
              {isRevealed ? (
                <Badge variant="secondary" className="text-xs bg-green-100 text-green-700">
                  <Eye className="w-3 h-3 mr-1" /> Profil widoczny
                </Badge>
              ) : (
                <Badge variant="secondary" className="text-xs bg-secondary">
                  <EyeOff className="w-3 h-3 mr-1" /> Profil ukryty
                </Badge>
              )}
            </div>
          </div>
        </div>

        {!hasRevealed && (
          <Button
            size="sm"
            onClick={onReveal}
            className="bg-gradient-to-r from-obsidian-soft to-primary text-white rounded-xl"
          >
            <Eye className="w-4 h-4 mr-1" />
            Pokaż profil
          </Button>
        )}
      </div>

      {/* Icebreaker */}
      {match?.icebreaker_question && (
        <div className="bg-primary/10 px-4 py-3 border-b">
          <div className="flex items-start gap-2">
            <Sparkles className="w-4 h-4 text-amber-500 mt-0.5" />
            <div>
              <p className="text-xs font-semibold text-amber-600">Spark Question</p>
              <p className="text-sm text-foreground">{match.icebreaker_question}</p>
            </div>
          </div>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        <AnimatePresence initial={false}>
          {messages.map((msg, index) => {
            const isMe = msg.sender_id === currentUserId;
            return (
              <motion.div
                key={msg.id || index}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}
              >
                <div className={`max-w-[75%] px-4 py-2.5 rounded-2xl ${
                  isMe 
                    ? 'bg-gradient-to-r from-obsidian-soft to-primary text-white rounded-br-md' 
                    : 'bg-card border border-primary/20 text-foreground rounded-bl-md shadow-sm'
                }`}>
                  <p className="text-sm">{msg.content}</p>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <form onSubmit={handleSend} className="bg-card border-t border-primary/20 p-4">
        <div className="flex gap-2">
          <Input
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder="Napisz wiadomość..."
            className="flex-1 rounded-xl border-primary/25"
          />
          <Button
            type="submit"
            disabled={!newMessage.trim()}
            className="rounded-xl bg-gradient-to-r from-obsidian-soft to-primary hover:from-pink-600 hover:to-purple-600"
          >
            <Send className="w-5 h-5" />
          </Button>
        </div>
      </form>
    </div>
  );
}