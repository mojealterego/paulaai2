import React, { useState, useRef } from 'react';
import { Send, Mic, MicOff, Image, X, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { base44 } from '@/api/base44Client';

export default function ChatInput({ onSend, disabled, onVoiceMessage }) {
  const [text, setText] = useState('');
  const [imageUrl, setImageUrl] = useState(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const fileInputRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);

  const handleSend = () => {
    if (!text.trim() && !imageUrl) return;
    onSend({ content: text.trim(), image_url: imageUrl });
    setText('');
    setImageUrl(null);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    const { file_url } = await base44.integrations.Core.UploadFile({ file });
    setImageUrl(file_url);
    setIsUploading(false);
  };

  const startRecording = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mediaRecorder = new MediaRecorder(stream);
    mediaRecorderRef.current = mediaRecorder;
    audioChunksRef.current = [];

    mediaRecorder.ondataavailable = (e) => {
      audioChunksRef.current.push(e.data);
    };

    mediaRecorder.onstop = async () => {
      stream.getTracks().forEach(t => t.stop());
      setIsTranscribing(true);
      const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
      const audioFile = new File([audioBlob], 'voice.webm', { type: 'audio/webm' });
      const { file_url } = await base44.integrations.Core.UploadFile({ file: audioFile });
      const transcript = await base44.integrations.Core.TranscribeAudio({ audio_url: file_url });
      setIsTranscribing(false);
      if (transcript) {
        onSend({ content: transcript, is_voice: true });
      }
    };

    mediaRecorder.start();
    setIsRecording(true);
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
    setIsRecording(false);
  };

  return (
    <div className="px-3 pb-4 pt-3 sm:px-5 bg-background/80 backdrop-blur-xl border-t border-primary/15">
      {/* Image preview */}
      {imageUrl && (
        <div className="relative inline-block mb-3">
          <img src={imageUrl} alt="Załącznik" className="h-20 rounded-xl object-cover" />
          <button
            onClick={() => setImageUrl(null)}
            className="absolute -top-2 -right-2 w-5 h-5 bg-primary rounded-full flex items-center justify-center text-primary-foreground"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      <div className="flex items-end gap-2">
        {/* Image button */}
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={disabled || isUploading}
          aria-label="Dodaj zdjęcie" className="p-2.5 rounded-xl text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
        >
          {isUploading ? (
            <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          ) : (
            <Image className="w-5 h-5" />
          )}
        </button>
        <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />

        {/* Text input */}
        <textarea
          value={isTranscribing ? '🎤 Transkrybuję...' : text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={disabled || isRecording || isTranscribing}
          placeholder="Napisz do Pauli..."
          rows={1}
          aria-label="Wiadomość do Pauli" className="min-w-0 flex-1 resize-none bg-card/80 text-foreground placeholder:text-muted-foreground border border-primary/25 rounded-2xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-primary/60 max-h-40 overflow-y-auto"
          style={{ lineHeight: '1.5' }}
          onInput={(e) => {
            e.target.style.height = 'auto';
            e.target.style.height = Math.min(e.target.scrollHeight, 160) + 'px';
          }}
        />

        {/* Voice button */}
        <button
          onClick={isRecording ? stopRecording : startRecording}
          aria-label={isRecording ? 'Zatrzymaj nagrywanie' : 'Nagraj wiadomość'}
          disabled={disabled || isTranscribing}
          className={`p-2.5 rounded-xl transition-colors ${
            isRecording
              ? 'bg-destructive text-destructive-foreground animate-pulse'
              : 'text-muted-foreground hover:text-primary hover:bg-primary/10'
          }`}
        >
          {isRecording ? <Square className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>

        {/* Send button */}
        <button
          onClick={handleSend}
          aria-label="Wyślij wiadomość"
          disabled={disabled || (!text.trim() && !imageUrl)}
          className="p-2.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          <Send className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}