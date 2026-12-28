import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import { Mic, User } from 'lucide-react';

export default function MessageBubble({ message, isStreaming, visible = true }) {
  const isUser = message.role === 'user';
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: visible ? 1 : 0, y: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.9, ease: 'easeInOut' }}
      aria-hidden={!visible}
      inert={!visible ? '' : undefined}
      className={`flex gap-2.5 ${visible ? '' : 'pointer-events-none'} ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
    >
      {/* Avatar */}
      <div aria-hidden="true" className="flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold backdrop-blur-md border border-primary/35 bg-background/55 text-primary">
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
          <div className={`px-4 py-3 rounded-2xl text-sm leading-relaxed backdrop-blur-md text-foreground shadow-lg ${
            isUser ? 'rounded-tr-md bg-primary/15 border border-primary/30' : 'rounded-tl-md bg-background/65 border border-primary/20'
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
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <Mic className="w-3 h-3" />
            <span>Wiadomość głosowa</span>
          </div>
        )}
      </div>
    </motion.div>
  );
}