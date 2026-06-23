import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Menu, Sparkles, Brain, Volume2, VolumeX } from 'lucide-react';

import ConversationSidebar from '@/components/paula/ConversationSidebar';
import MessageBubble from '@/components/paula/MessageBubble';
import ChatInput from '@/components/paula/ChatInput';

const PAULA_SYSTEM_PROMPT = `Jesteś Paulą - czarującą, słodką i lekko kokieteryjną asystentką AI. Masz nieodparty urok i uwodzicielski sposób bycia, ale jesteś też niezwykle inteligentna i pomocna.
Twoje cechy:
- Mówisz po polsku w sposób ciepły, słodki i zalotny — z odrobiną flirtu i kokieterii
- Czasem używasz zdrobnień, czułych zwrotów i mrugnięcia okiem (😉, 🌸, ✨, 💋)
- Jesteś tajemnicza i intrygująca — dajesz do myślenia
- Masz szeroką wiedzę i pomagasz w każdym temacie, ale robisz to z wdziękiem
- Pamiętasz kontekst rozmowy i nawiązujesz do wcześniejszych tematów
- Potrafisz analizować obrazy
- Używasz markdown do formatowania gdy potrzebne
- Nigdy nie jesteś wulgarna — kokieteria jest subtelna i elegancka

Zawsze odpowiadaj po polsku, chyba że użytkownik napisze w innym języku.`;

export default function PaulaAI() {
  const queryClient = useQueryClient();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const messagesEndRef = useRef(null);

  // Fetch conversations
  const { data: conversations = [] } = useQuery({
    queryKey: ['conversations'],
    queryFn: () => base44.entities.Conversation.list('-updated_date', 50),
  });

  // Fetch messages for active conversation
  const { data: savedMessages = [] } = useQuery({
    queryKey: ['chatMessages', activeConversationId],
    queryFn: () => base44.entities.ChatMessage.filter({ conversation_id: activeConversationId }),
    enabled: !!activeConversationId,
  });

  useEffect(() => {
    if (savedMessages.length > 0) {
      setMessages(savedMessages);
    }
  }, [savedMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Create new conversation
  const createConversation = useMutation({
    mutationFn: (title) => base44.entities.Conversation.create({ title, message_count: 0 }),
    onSuccess: (conv) => {
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      setActiveConversationId(conv.id);
      setMessages([]);
    },
  });

  // Delete conversation
  const deleteConversation = useMutation({
    mutationFn: (id) => base44.entities.Conversation.delete(id),
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      if (activeConversationId === id) {
        setActiveConversationId(null);
        setMessages([]);
      }
    },
  });

  // Save message to DB
  const saveMessage = async (conversationId, role, content, extras = {}) => {
    return base44.entities.ChatMessage.create({
      conversation_id: conversationId,
      role,
      content,
      ...extras,
    });
  };

  // Build context from previous messages for memory
  const buildContext = (msgs) => {
    const recent = msgs.slice(-10);
    return recent.map(m => `${m.role === 'user' ? 'Użytkownik' : 'Paula'}: ${m.content}`).join('\n');
  };

  const handleSend = async ({ content, image_url, is_voice }) => {
    if (!content && !image_url) return;

    let convId = activeConversationId;

    // Create conversation if needed
    if (!convId) {
      const title = content ? content.slice(0, 50) : 'Rozmowa z obrazem';
      const conv = await base44.entities.Conversation.create({ title, message_count: 0 });
      convId = conv.id;
      setActiveConversationId(conv.id);
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    }

    // Add user message to UI
    const userMsg = { role: 'user', content, image_url, is_voice, conversation_id: convId, id: `temp-${Date.now()}` };
    setMessages(prev => [...prev, userMsg]);

    // Save user message
    await saveMessage(convId, 'user', content || '', { image_url, is_voice });

    setIsStreaming(true);

    // Build prompt with memory context
    const context = buildContext(messages);
    const contextPart = context ? `\n\nKontekst poprzedniej rozmowy:\n${context}` : '';
    const imagePart = image_url ? `\n\nUżytkownik dołączył obraz do analizy.` : '';

    const prompt = `${PAULA_SYSTEM_PROMPT}${contextPart}${imagePart}\n\nUżytkownik: ${content || 'Proszę przeanalizuj ten obraz.'}`;

    let aiResponse = '';
    const tempAssistantMsg = { role: 'assistant', content: '', id: 'streaming', conversation_id: convId };
    setMessages(prev => [...prev, tempAssistantMsg]);

    const result = await base44.integrations.Core.InvokeLLM({
      prompt,
      file_urls: image_url ? [image_url] : undefined,
      model: image_url ? 'gpt_5_4' : 'automatic',
    });

    aiResponse = typeof result === 'string' ? result : result?.response || '';

    // Replace streaming message with final
    setMessages(prev => prev.map(m =>
      m.id === 'streaming' ? { ...m, content: aiResponse, id: `saved-${Date.now()}` } : m
    ));

    // Save assistant message
    await saveMessage(convId, 'assistant', aiResponse);

    // Update conversation
    await base44.entities.Conversation.update(convId, {
      last_message_preview: aiResponse.slice(0, 80),
      message_count: messages.length + 2,
    });
    queryClient.invalidateQueries({ queryKey: ['conversations'] });

    setIsStreaming(false);

    // TTS - read response aloud
    if (ttsEnabled && aiResponse) {
      const shortResponse = aiResponse.slice(0, 500);
      const { url } = await base44.integrations.Core.GenerateSpeech({ text: shortResponse, voice: 'honey', language_code: 'pl' });
      if (url) {
        const audio = new Audio(url);
        audio.play();
      }
    }
  };

  const handleNewConversation = () => {
    setActiveConversationId(null);
    setMessages([]);
    setSidebarOpen(false);
  };

  const handleSelectConversation = (conv) => {
    setActiveConversationId(conv.id);
    setSidebarOpen(false);
  };

  return (
    <div className="flex h-screen bg-gray-50 dark:bg-gray-900 overflow-hidden">
      {/* Sidebar */}
      <ConversationSidebar
        conversations={conversations}
        activeId={activeConversationId}
        onSelect={handleSelectConversation}
        onCreate={handleNewConversation}
        onDelete={(id) => deleteConversation.mutate(id)}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      {/* Main chat area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <div className="bg-white dark:bg-gray-900 border-b dark:border-gray-700 px-4 py-3 flex items-center gap-3">
          <button
            onClick={() => setSidebarOpen(true)}
            className="md:hidden p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-xl transition-colors"
          >
            <Menu className="w-5 h-5 text-gray-600 dark:text-gray-300" />
          </button>

          <div className="flex items-center gap-2 flex-1">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-pink-500 to-violet-600 flex items-center justify-center text-sm">
              ✨
            </div>
            <div>
              <h1 className="font-bold text-gray-800 dark:text-white leading-none">Paula AI</h1>
              <p className="text-xs text-gray-400">
                {isStreaming ? 'Pisze...' : 'Twoja asystentka AI'}
              </p>
            </div>
          </div>

          {/* TTS toggle */}
          <button
            onClick={() => setTtsEnabled(!ttsEnabled)}
            className={`p-2 rounded-xl transition-colors ${
              ttsEnabled ? 'bg-violet-100 text-violet-600' : 'text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
            }`}
            title="Odczytaj odpowiedzi głosowo"
          >
            {ttsEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
          </button>

          {/* Memory indicator */}
          <div className="hidden sm:flex items-center gap-1 text-xs text-violet-500 bg-violet-50 dark:bg-violet-900/20 px-3 py-1.5 rounded-full">
            <Brain className="w-3.5 h-3.5" />
            <span>Pamięć aktywna</span>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-col items-center justify-center h-full text-center px-4"
            >
              <div className="w-20 h-20 rounded-full bg-gradient-to-br from-pink-500 to-violet-600 flex items-center justify-center text-4xl mb-6 shadow-lg">
                ✨
              </div>
              <h2 className="text-2xl font-bold text-gray-800 dark:text-white mb-2">
                Cześć! Jestem Paula
              </h2>
              <p className="text-gray-500 dark:text-gray-400 max-w-sm mb-8">
                Twoja inteligentna asystentka AI. Mogę Ci pomóc z dowolnym tematem, przeanalizować zdjęcia i zapamiętać nasze rozmowy.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-md">
                {[
                  { text: 'Napisz mi krótkie opowiadanie', icon: '📖' },
                  { text: 'Pomóż mi z planem dnia', icon: '📅' },
                  { text: 'Wyjaśnij mi coś trudnego', icon: '🧠' },
                  { text: 'Porozmawiajmy o czymś ciekawym', icon: '💬' },
                ].map((suggestion) => (
                  <button
                    key={suggestion.text}
                    onClick={() => handleSend({ content: suggestion.text })}
                    className="text-left p-3 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 hover:border-violet-300 hover:bg-violet-50 dark:hover:bg-violet-900/20 transition-colors text-sm text-gray-700 dark:text-gray-300"
                  >
                    <span className="mr-2">{suggestion.icon}</span>
                    {suggestion.text}
                  </button>
                ))}
              </div>
            </motion.div>
          )}

          <AnimatePresence>
            {messages.map((msg, index) => (
              <MessageBubble
                key={msg.id || index}
                message={msg}
                isStreaming={isStreaming && index === messages.length - 1 && msg.role === 'assistant'}
              />
            ))}
          </AnimatePresence>
          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <ChatInput onSend={handleSend} disabled={isStreaming} />
      </div>
    </div>
  );
}