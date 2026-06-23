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
      <div className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${
        isUser
          ? 'bg-violet-500 text-white'
          : 'bg-gradient-to-br from-pink-500 to-violet-600 text-white'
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

        {/* Text */}
        {message.content && (
          <div className={`px-4 py-3 rounded-2xl text-sm leading-relaxed ${
            isUser
              ? 'bg-violet-500 text-white rounded-tr-md'
              : 'bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 rounded-tl-md shadow-sm border border-gray-100 dark:border-gray-700'
          }`}>
            {isUser ? (
              <p>{message.content}</p>
            ) : (
              <ReactMarkdown className="prose prose-sm dark:prose-invert max-w-none">
                {message.content}
              </ReactMarkdown>
            )}
            {isStreaming && (
              <span className="inline-block w-2 h-4 bg-violet-400 animate-pulse ml-1" />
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