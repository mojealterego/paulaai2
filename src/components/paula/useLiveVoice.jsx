import { useCallback, useEffect, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';

const messageFor = (error) => {
  const status = error?.response?.status || error?.status;
  if (error?.name === 'NotAllowedError') return 'Zezwól na dostęp do mikrofonu, aby rozpocząć rozmowę.';
  if (status === 401 || status === 403) return 'Zaloguj się, aby rozmawiać z Paulą.';
  if (status === 402) return 'Asystentka jest teraz niedostępna.';
  if (status === 429) return 'Asystentka jest zajęta. Spróbuj ponownie za chwilę.';
  return 'Nie udało się połączyć. Spróbuj ponownie.';
};

export default function useLiveVoice(conversationId) {
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [captions, setCaptions] = useState({ user: '', assistant: '' });
  const [muted, setMuted] = useState(false);
  const [needsPlayback, setNeedsPlayback] = useState(false);
  const audioRef = useRef(null);
  const callRef = useRef(null);

  const close = useCallback((call, update = true) => {
    if (!call || call.closed) return;
    call.closed = true;
    call.stream?.getTracks().forEach(track => track.stop());
    if (call.pc) { call.pc.onconnectionstatechange = null; call.pc.close(); }
    if (call.sessionId) base44.functions.invoke('endVoiceSession', { sessionId: call.sessionId }).catch(() => {});
    if (callRef.current === call) callRef.current = null;
    if (update) { setStatus('idle'); setMuted(false); setNeedsPlayback(false); }
  }, []);

  useEffect(() => {
    const leave = () => close(callRef.current, false);
    window.addEventListener('pagehide', leave);
    return () => { window.removeEventListener('pagehide', leave); leave(); };
  }, [close]);

  const start = async () => {
    if (callRef.current) return;
    const call = { closed: false, stream: null, pc: null, sessionId: null };
    callRef.current = call;
    setError(''); setCaptions({ user: '', assistant: '' }); setStatus('connecting');
    try {
      call.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (call.closed) { call.stream.getTracks().forEach(track => track.stop()); return; }
      const pc = call.pc = new RTCPeerConnection();
      call.stream.getAudioTracks().forEach(track => pc.addTrack(track, call.stream));
      pc.ontrack = event => {
        if (!audioRef.current || call.closed) return;
        audioRef.current.srcObject = event.streams[0];
        audioRef.current.play().catch(() => setNeedsPlayback(true));
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          close(call); setError('Rozmowa została zakończona. Możesz rozpocząć nową.');
        }
      };
      const channel = pc.createDataChannel('oai-events');
      channel.onopen = () => { if (!call.closed) { setStatus('live'); channel.send(JSON.stringify({ type: 'session.commentary.append', delegation_id: null, content: 'Begin the conversation now.' })); } };
      channel.onclose = () => { if (!call.closed) { close(call); setError('Rozmowa zakończyła się. Możesz rozpocząć nową.'); } };
      channel.onmessage = event => {
        const data = JSON.parse(event.data);
        const role = data.type === 'session.input_transcript.delta' ? 'user' : data.type === 'session.output_transcript.delta' ? 'assistant' : null;
        if (role && typeof data.delta === 'string') setCaptions(prev => ({ ...prev, [role]: (prev[role] + data.delta).slice(-1500) }));
      };
      await pc.setLocalDescription(await pc.createOffer());
      if (pc.iceGatheringState !== 'complete') await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => { pc.removeEventListener('icegatheringstatechange', check); reject(new Error('ice_timeout')); }, 10000);
        const check = () => { if (pc.iceGatheringState === 'complete') { clearTimeout(timeout); pc.removeEventListener('icegatheringstatechange', check); resolve(); } };
        pc.addEventListener('icegatheringstatechange', check); check();
      });
      if (call.closed) return;
      const { data } = await base44.functions.invoke('createVoiceSession', { sdp: pc.localDescription.sdp, ...(conversationId ? { conversationId } : {}) });
      call.sessionId = data.sessionId;
      if (call.closed) { base44.functions.invoke('endVoiceSession', { sessionId: data.sessionId }).catch(() => {}); return; }
      await pc.setRemoteDescription({ type: 'answer', sdp: data.sdp });
    } catch (err) {
      if (!call.closed) { close(call); setError(messageFor(err)); }
    }
  };
  const toggleMute = () => { const track = callRef.current?.stream?.getAudioTracks()[0]; if (track) { track.enabled = !track.enabled; setMuted(!track.enabled); } };
  const resumePlayback = () => audioRef.current?.play().then(() => setNeedsPlayback(false)).catch(() => setNeedsPlayback(true));
  return { status, error, captions, muted, needsPlayback, audioRef, start, stop: () => close(callRef.current), toggleMute, resumePlayback };
}