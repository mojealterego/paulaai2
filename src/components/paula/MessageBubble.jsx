import React from 'react';
import { motion } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import { Mic, User } from 'lucide-react';

export default function MessageBubble({ message, isStreaming, visible = true }) {
  const isUser = message.role === 'user';

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={`flex gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
    >
      {/* Avatar */}
      <div aria-hidden="true" className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold backdrop-blur-md border border-primary/50 bg-background/60 text-primary transition-opacity duration-1000 motion-reduce:transition-none ${visible ? 'opacity-100' : 'opacity-0'}`}>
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
          <div aria-hidden={!visible} inert={!visible ? '' : undefined} className={`px-4 py-3 rounded-2xl text-sm leading-relaxed backdrop-blur-md bg-background/70 border border-primary/25 text-foreground shadow-lg transition-opacity duration-1000 motion-reduce:transition-none ${visible ? 'opacity-100' : 'opacity-0 pointer-events-none'} ${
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
          <div aria-hidden={!visible} className={`flex items-center gap-1 text-xs text-muted-foreground transition-opacity duration-1000 motion-reduce:transition-none ${visible ? 'opacity-100' : 'opacity-0'}`}>
            <Mic className="w-3 h-3" />
            <span>Wiadomość głosowa</span>
          </div>
        )}
      </div>
    </motion.div>
  );
}