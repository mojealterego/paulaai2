import React from 'react';
import { motion } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import { Mic, User } from 'lucide-react';

export default function MessageBubble({ message, isStreaming }) {
  const isUser = message.role === 'user';

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={`flex gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
    >
      {/* Avatar */}
      <div className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold backdrop-blur-md border ${
        isUser
          ? 'bg-gold/30 text-snow border-gold/50'
          : 'bg-burgundy/30 text-snow border-gold/50'
      }`}>
        {isUser ? <User className="w-4 h-4" /> : '✨'}
      </div>

      {/* Bubble */}
      <div className={`max-w-[80%] space-y-2 ${isUser ? 'items-end' : 'items-start'} flex flex-col`}>
        {/* Image */}
        {message.image_url && (
          <img
            src={message.image_url}
            alt="Załącznik"
            className="rounded-2xl max-w-xs max-h-64 object-cover"
          />
        )}

        {message.video_url && (
          <video
            src={message.video_url}
            controls
            playsInline
            className="rounded-2xl max-w-xs max-h-96 border border-gold/40"
          />
        )}

        {/* Text */}
        {message.content && (
          <div className={`px-4 py-3 rounded-2xl text-sm leading-relaxed backdrop-blur-md bg-black/20 border border-white/15 text-snow shadow-lg ${
            isUser ? 'rounded-tr-md' : 'rounded-tl-md'
          }`}>
            {isUser ? (
              <p>{message.content}</p>
            ) : (
              <ReactMarkdown className="prose prose-sm dark:prose-invert max-w-none text-snow [&_a]:text-gold [&_code]:text-gold [&_strong]:text-gold">
                {message.content}
              </ReactMarkdown>
            )}
            {isStreaming && (
              <span className="inline-block w-2 h-4 bg-gold animate-pulse ml-1 align-middle" />
            )}
          </div>
        )}

        {/* Voice indicator */}
        {message.is_voice && (
          <div className="flex items-center gap-1 text-xs text-gray-400">
            <Mic className="w-3 h-3" />
            <span>Wiadomość głosowa</span>
          </div>
        )}
      </div>
    </motion.div>
  );
}