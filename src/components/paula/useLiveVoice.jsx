import { useCallback, useEffect, useRef, useState } from 'react';
import { Conversation } from '@elevenlabs/client';
import { base44 } from '@/api/base44Client';

const messageFor = (error) => {
  const status = error?.response?.status || error?.status;
  if (error?.name === 'NotAllowedError') return 'Zezwól na dostęp do mikrofonu, aby rozpocząć rozmowę.';
  if (status === 401 || status === 403) return 'Zaloguj się ponownie, aby rozmawiać z Paulą.';
  if (status === 402) return 'Konto ElevenLabs wymaga aktywacji odpowiedniego planu.';
  if (status === 409) return 'Konfiguracja agenta głosowego wymaga ponownego sprawdzenia.';
  if (status === 429) return 'Limit ElevenLabs został chwilowo osiągnięty. Spróbuj później.';
  if (status === 503 || status === 504) return 'Usługa głosowa jest chwilowo niedostępna. Spróbuj ponownie.';
  return 'Nie udało się połączyć z Paulą. Sprawdź połączenie internetowe i spróbuj ponownie.';
};

function appendCaption(previous, text) {
  if (typeof text !== 'string' || !text.trim()) return previous;
  const normalized = text.trim();
  if (previous.endsWith(normalized)) return previous;
  return `${previous} ${normalized}`.trim().slice(-1500);
}

export default function useLiveVoice(conversationId, voiceConsent = false) {
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [captions, setCaptions] = useState({ user: '', assistant: '' });
  const [muted, setMuted] = useState(false);
  const [mode, setMode] = useState('listening');
  const callRef = useRef(null);

  const close = useCallback(async (call, update = true) => {
    if (!call || call.closed) return;
    call.closed = true;

    const conversation = call.conversation;
    call.conversation = null;

    if (conversation) {
      try {
        await conversation.endSession();
      } catch {
        // The provider session may already have ended.
      }
    }

    if (call.sessionId) {
      base44.functions.invoke('endPaulaRealtimeSession', { sessionId: call.sessionId }).catch(() => {});
    }

    if (callRef.current === call) callRef.current = null;
    if (update) {
      setStatus('idle');
      setMuted(false);
      setMode('listening');
    }
  }, []);

  useEffect(() => {
    const leave = () => {
      const current = callRef.current;
      if (!current || current.closed) return;
      current.closed = true;
      const conversation = current.conversation;
      current.conversation = null;
      if (conversation) conversation.endSession().catch(() => {});
      if (current.sessionId) {
        base44.functions.invoke('endPaulaRealtimeSession', { sessionId: current.sessionId }).catch(() => {});
      }
      callRef.current = null;
    };
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      void close(callRef.current, false);
    };
  }, [close]);

  const start = useCallback(async () => {
    if (callRef.current) return;
    if (voiceConsent !== true) {
      setError('Najpierw włącz zgodę na przetwarzanie audio przez ElevenLabs w Ustawieniach Pauli.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Ta przeglądarka nie udostępnia dostępu do mikrofonu.');
      return;
    }

    const call = { closed: false, conversation: null, sessionId: null };
    callRef.current = call;
    setError('');
    setCaptions({ user: '', assistant: '' });
    setStatus('connecting');
    setMode('listening');

    try {
      // Trigger browser permission prompt before requesting the authenticated provider token.
      const permissionStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      permissionStream.getTracks().forEach((track) => track.stop());
      if (call.closed) return;

      const { data } = await base44.functions.invoke('startPaulaRealtimeSession', {
        ...(conversationId ? { conversationId } : {}),
      });

      if (!data?.conversationToken || typeof data.conversationToken !== 'string'
        || typeof data.conversationId !== 'string') {
        throw new Error('invalid_session_response');
      }

      call.sessionId = data.conversationId;
      if (call.closed) {
        base44.functions.invoke('endPaulaRealtimeSession', { sessionId: call.sessionId }).catch(() => {});
        return;
      }

      const conversation = await Conversation.startSession({
        conversationToken: data.conversationToken,
        connectionType: 'webrtc',
        onConnect: ({ conversationId: connectedId } = {}) => {
          if (call.closed) return;
          if (typeof connectedId === 'string') call.sessionId = connectedId;
          setStatus('live');
          setMode('listening');
        },
        onDisconnect: () => {
          if (call.closed) return;
          void close(call);
        },
        onError: () => {
          if (call.closed) return;
          setError('Połączenie głosowe zostało przerwane. Możesz rozpocząć nową rozmowę.');
          void close(call);
        },
        onMessage: (event) => {
          if (call.closed || !event || typeof event.message !== 'string') return;
          if (event.source === 'user' || event.role === 'user') {
            setCaptions((previous) => ({
              ...previous,
              user: appendCaption(previous.user, event.message),
            }));
          } else if (event.source === 'ai' || event.role === 'agent') {
            setCaptions((previous) => ({
              ...previous,
              assistant: appendCaption(previous.assistant, event.message),
            }));
          }
        },
        onAgentResponseCorrection: ({ corrected_agent_response: corrected } = {}) => {
          if (call.closed || typeof corrected !== 'string') return;
          setCaptions((previous) => ({ ...previous, assistant: corrected.slice(-1500) }));
        },
      });

      call.conversation = conversation;
      if (call.closed) {
        await conversation.endSession().catch(() => {});
        return;
      }

      if (typeof data.conversationContext === 'string' && data.conversationContext.trim()) {
        conversation.sendContextualUpdate(data.conversationContext, {
          contextId: `paula-history-${data.conversationId}`,
        });
      }
      setStatus('live');
    } catch (err) {
      if (!call.closed) {
        const name = err?.name;
        if (name === 'NotAllowedError') {
          setError(messageFor(err));
        } else {
          setError(messageFor(err));
        }
        await close(call);
      }
    }
  }, [close, conversationId, voiceConsent]);

  const toggleMute = useCallback(() => {
    const conversation = callRef.current?.conversation;
    if (!conversation || callRef.current.closed) return;
    const nextMuted = !muted;
    try {
      conversation.setMicMuted(nextMuted);
      setMuted(nextMuted);
    } catch {
      setError('Nie udało się zmienić stanu mikrofonu.');
    }
  }, [muted]);

  const stop = useCallback(() => close(callRef.current), [close]);

  return {
    status,
    error,
    captions,
    muted,
    mode,
    start,
    stop,
    toggleMute,
  };
}
