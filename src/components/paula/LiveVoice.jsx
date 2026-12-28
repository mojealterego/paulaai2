import React from 'react';
import { Mic, MicOff, Phone, PhoneOff, Volume2 } from 'lucide-react';
import useLiveVoice from '@/components/paula/useLiveVoice';

export default function LiveVoice({ conversationId }) {
  const voice = useLiveVoice(conversationId);
  return <div className="border-b border-primary/20 bg-background/80 px-4 py-3 text-sm text-foreground backdrop-blur-md">
    <audio ref={voice.audioRef} autoPlay playsInline />
    <div className="flex flex-wrap items-center gap-3">
      {voice.status === 'idle' ? <button type="button" onClick={voice.start} className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground"><Phone className="h-4 w-4" /> Rozmawiaj na żywo</button> : <>
        <span aria-live="polite" className="text-primary">{voice.status === 'connecting' ? 'Łączenie…' : 'Rozmowa na żywo'}</span>
        {voice.status === 'live' && <button type="button" onClick={voice.toggleMute} className="rounded-lg border border-primary/30 p-2" aria-label={voice.muted ? 'Włącz mikrofon' : 'Wycisz mikrofon'}>{voice.muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}</button>}
        <button type="button" onClick={voice.stop} className="flex items-center gap-2 rounded-lg border border-primary/30 px-3 py-2"><PhoneOff className="h-4 w-4" /> Zakończ</button>
      </>}
      {voice.needsPlayback && <button type="button" onClick={voice.resumePlayback} className="flex items-center gap-2 rounded-lg border border-primary/30 px-3 py-2"><Volume2 className="h-4 w-4" /> Włącz dźwięk</button>}
      {voice.error && <span role="alert" className="text-destructive">{voice.error}</span>}
    </div>
    {voice.status === 'live' && <div aria-live="polite" className="mt-2 max-h-28 space-y-1 overflow-auto text-xs text-muted-foreground">{voice.captions.user && <p><strong>Ty:</strong> {voice.captions.user}</p>}{voice.captions.assistant && <p><strong>Paula:</strong> {voice.captions.assistant}</p>}</div>}
  </div>;
}