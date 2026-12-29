import React, { useEffect, useRef, useState } from 'react';
import { AudioLines, Mic, MicOff, Phone, PhoneOff, Sparkles } from 'lucide-react';
import useLiveVoice from '@/components/paula/useLiveVoice';

export default function LiveVoice({ conversationId, avatarUrl, avatarVideoUrl, avatarVideoUrls = [], voiceConsent = false }) {
  const voice = useLiveVoice(conversationId, voiceConsent);
  const isLive = voice.status === 'live';
  const isConnecting = voice.status === 'connecting';
  const videoUrls = Array.isArray(avatarVideoUrls)
    ? [...new Set(avatarVideoUrls.filter((url) => typeof url === 'string' && url.startsWith('https://')))]
    : [];
  if (videoUrls.length === 0 && typeof avatarVideoUrl === 'string' && avatarVideoUrl.startsWith('https://')) {
    videoUrls.push(avatarVideoUrl);
  }
  const videoListKey = videoUrls.join('|');
  const [videoIndex, setVideoIndex] = useState(0);
  const [failedVideoUrls, setFailedVideoUrls] = useState(() => new Set());
  const videoRef = useRef(null);
  const availableVideoUrls = videoUrls.filter((url) => !failedVideoUrls.has(url));
  const activeVideoUrl = availableVideoUrls.length > 0
    ? availableVideoUrls[videoIndex % availableVideoUrls.length]
    : '';

  useEffect(() => {
    setVideoIndex(0);
    setFailedVideoUrls(new Set());
  }, [videoListKey]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (isLive) {
      video.play().catch(() => {});
    } else {
      video.pause();
      video.currentTime = 0;
    }
  }, [activeVideoUrl, isLive]);

  const handleVideoEnded = () => {
    if (availableVideoUrls.length > 1) {
      setVideoIndex((current) => (current + 1) % availableVideoUrls.length);
    }
  };

  const handleVideoError = () => {
    if (!activeVideoUrl) return;
    setFailedVideoUrls((current) => new Set([...current, activeVideoUrl]));
    setVideoIndex(0);
  };

  return (
    <section
      className="border-b border-primary/20 bg-background/85 px-4 py-4 text-sm text-foreground backdrop-blur-md"
      aria-label="Rozmowa głosowa z Paulą"
    >
      <div className="mx-auto flex w-full max-w-4xl items-center gap-3">
        <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full border border-primary/30 bg-card shadow-lg">
          {activeVideoUrl ? (
            <video
              ref={videoRef}
              key={activeVideoUrl}
              src={activeVideoUrl}
              poster={avatarUrl || undefined}
              muted
              autoPlay={isLive}
              loop={isLive && videoUrls.length === 1}
              playsInline
              preload="metadata"
              onEnded={handleVideoEnded}
              onError={handleVideoError}
              className="h-full w-full object-cover"
              aria-label={videoUrls.length > 1
                ? `Wideo awatara Pauli, klip ${videoUrls.indexOf(activeVideoUrl) + 1} z ${videoUrls.length}`
                : 'Wideo awatara Pauli'}
            />
          ) : avatarUrl ? (
            <img
              src={avatarUrl}
              alt="Awatar Pauli AI"
              className="h-full w-full object-cover"
              loading="lazy"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-primary/25 to-card text-primary">
              <Sparkles className="h-6 w-6" aria-hidden="true" />
            </div>
          )}
          {isLive && <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-background bg-emerald-400" aria-label="Połączono" />}
        </div>

        <div className="min-w-0 flex-1">
          <div className="font-medium">Paula AI</div>
          <div className="text-xs text-muted-foreground" aria-live="polite">
            {isConnecting ? 'Łączenie z bezpieczną sesją głosową…' :
              isLive ? 'Rozmowa na żywo · ElevenLabs WebRTC' :
                'Asystentka AI · gotowa do rozmowy'}
          </div>
        </div>

        {voice.status === 'idle' ? (
          <button
            type="button"
            onClick={voice.start}
            disabled={isConnecting || !voiceConsent}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Phone className="h-4 w-4" aria-hidden="true" />
            {voiceConsent ? 'Rozmawiaj na żywo' : 'Wymagana zgoda ElevenLabs'}
          </button>
        ) : (
          <div className="flex items-center gap-2">
            {isLive && (
              <button
                type="button"
                onClick={voice.toggleMute}
                className="rounded-lg border border-primary/30 p-3 transition-colors hover:bg-primary/10"
                aria-label={voice.muted ? 'Włącz mikrofon' : 'Wycisz mikrofon'}
                aria-pressed={voice.muted}
              >
                {voice.muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
            )}
            <button
              type="button"
              onClick={voice.stop}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-primary/30 px-3 py-2 transition-colors hover:bg-primary/10"
            >
              <PhoneOff className="h-4 w-4" aria-hidden="true" />
              Zakończ
            </button>
          </div>
        )}
      </div>

      {(voice.captions.user || voice.captions.assistant) && (
        <div className="mx-auto mt-3 max-h-28 w-full max-w-4xl space-y-1 overflow-y-auto rounded-lg bg-card/60 px-3 py-2 text-xs text-muted-foreground" aria-live="polite">
          {voice.captions.user && <p><strong className="text-foreground">Ty:</strong> {voice.captions.user}</p>}
          {voice.captions.assistant && <p><strong className="text-primary">Paula:</strong> {voice.captions.assistant}</p>}
        </div>
      )}

      {!voiceConsent && voice.status === 'idle' && (
        <p className="mx-auto mt-2 w-full max-w-4xl text-xs text-amber-400">
          Aby uruchomić mikrofon i rozmowę realtime, włącz zgodę ElevenLabs w Ustawieniach Pauli.
        </p>
      )}

      {voice.error && (
        <p role="alert" className="mx-auto mt-2 w-full max-w-4xl text-xs text-destructive">
          {voice.error}
        </p>
      )}

      <p className="mx-auto mt-2 flex w-full max-w-4xl items-center gap-1 text-[10px] text-muted-foreground">
        <AudioLines className="h-3 w-3" aria-hidden="true" />
        Głos generowany przez AI. Mikrofon jest używany tylko podczas aktywnej sesji.
      </p>
    </section>
  );
}
