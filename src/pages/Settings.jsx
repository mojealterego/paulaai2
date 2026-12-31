import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import FlirtLevel from '@/components/paula/FlirtLevel';
import { ArrowLeft, Save, Sparkles, AudioLines, RefreshCw } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import {
  addPaulaAvatarVideoUrls,
  getPaulaAvatarVideoUrls,
  MAX_PAULA_AVATAR_VIDEO_COUNT,
  removePaulaAvatarVideoUrl,
} from '@/lib/paulaAvatarMedia';


const MOODS = [
  { id: 'calm', label: 'Spokojny', emoji: '🌙' },
  { id: 'flirty', label: 'Zalotny', emoji: '💋' },
  { id: 'intellectual', label: 'Analityczny', emoji: '🧠' },
  { id: 'playful', label: 'Zabawowy', emoji: '🎉' },
];

// Public ElevenLabs voice identifier. The API key remains user-provided and is
// never stored in the client or repository.
const PAULA_VOICE_PRESETS = [
  {
    id: 'o8fvNKjXk1WzZzkASpxd',
    name: 'Weronika — Velvet Knife',
    description: 'Polski kobiecy głos: niski mezzo-alt, chłodny i wyrazisty.',
  },
];

const DEFAULT_SETTINGS = {
  user_name: '',
  preferred_mood: 'calm',
  flirt_level: 'subtle',
  tts_enabled: true,
  elevenlabs_external_processing_consent: false,
  paula_avatar_url: '',
  paula_avatar_video_url: '',
  paula_avatar_video_urls: [],
  video_background_enabled: true,
  mood_notifications_enabled: false,
  video_background_url: 'https://media.base44.com/videos/public/6974f81aacc31c60e817a245/7ebb3cb64_Woman_speaking_with_tattoo_202607040512.mp4',
};

export default function Settings() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState('not_checked');
  const [checkingVoice, setCheckingVoice] = useState(false);
  const [voiceName, setVoiceName] = useState('');
  const [realtimeAgentReady, setRealtimeAgentReady] = useState(false);
  const [elevenLabsKey, setElevenLabsKey] = useState('');
  const [elevenLabsVoiceId, setElevenLabsVoiceId] = useState('');
  const [savingVoiceKey, setSavingVoiceKey] = useState(false);
  const [deletingVoiceKey, setDeletingVoiceKey] = useState(false);
  const [hasSavedVoiceKey, setHasSavedVoiceKey] = useState(false);
  const [savingElevenLabsConsent, setSavingElevenLabsConsent] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingAvatarVideo, setUploadingAvatarVideo] = useState(false);
  const avatarInputRef = useRef(null);
  const avatarVideoInputRef = useRef(null);
  const avatarVideoUrls = getPaulaAvatarVideoUrls(settings);

  useEffect(() => {
    base44.auth.me()
      .then((user) => {
        if (user?.paula_settings) {
          setSettings({ ...DEFAULT_SETTINGS, ...user.paula_settings });
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const update = (key, value) => setSettings((s) => ({ ...s, [key]: value }));

  const updateElevenLabsConsent = async (value) => {
    if (savingElevenLabsConsent) return;
    setSavingElevenLabsConsent(true);
    try {
      const currentUser = await base44.auth.me();
      const currentSettings = currentUser?.paula_settings || {};
      await base44.auth.updateMe({
        paula_settings: {
          ...currentSettings,
          elevenlabs_external_processing_consent: value,
        },
      });
      setSettings((previous) => ({
        ...previous,
        elevenlabs_external_processing_consent: value,
      }));
      toast({
        title: value ? 'Zgoda na ElevenLabs została zapisana.' : 'Zgoda na ElevenLabs została cofnięta.',
      });
    } catch {
      toast({
        title: 'Nie udało się zapisać zgody',
        description: 'Ustawienie nie zostało zmienione po stronie serwera.',
        variant: 'destructive',
      });
    } finally {
      setSavingElevenLabsConsent(false);
    }
  };

  const checkElevenLabsConnection = async () => {
    setCheckingVoice(true);
    setVoiceStatus('checking');
    setVoiceName('');
    try {
      const { data } = await base44.functions.invoke('checkPaulaVoice', {});
      const status = data?.status || 'provider_unavailable';
      setVoiceStatus(status);
      setVoiceName(data?.voiceName || '');
      setRealtimeAgentReady(data?.agentReady === true);
      setHasSavedVoiceKey(!['key_not_configured', 'encryption_not_configured', 'voice_not_configured', 'credential_unavailable'].includes(status));
      return status;
    } catch {
      setVoiceStatus('provider_unavailable');
      return 'provider_unavailable';
    } finally {
      setCheckingVoice(false);
    }
  };

  const saveElevenLabsKey = async () => {
    if (elevenLabsKey.length < 20 || elevenLabsKey.length > 256 || /[\s\u0000-\u001f\u007f]/.test(elevenLabsKey) || !/^[a-zA-Z0-9_-]{8,128}$/.test(elevenLabsVoiceId.trim())) {
      toast({ title: 'Nieprawidłowy klucz API', description: 'Sprawdź wartość klucza ElevenLabs.', variant: 'destructive' });
      return;
    }
    setSavingVoiceKey(true);
    try {
      const { data } = await base44.functions.invoke('saveElevenLabsCredential', { apiKey: elevenLabsKey, voiceId: elevenLabsVoiceId.trim() });
      setElevenLabsKey('');
      setHasSavedVoiceKey(true);
      toast({
        title: 'Klucz ElevenLabs zapisany szyfrowanym kanałem.',
        description: data?.previousAgentDeleted === false
          ? 'Poprzedni prywatny agent może pozostać na koncie ElevenLabs. Usuń go ręcznie w panelu dostawcy.'
          : 'Głos Pauli jest gotowy do użycia.',
        variant: 'default',
      });
      await checkElevenLabsConnection();
    } catch {
      toast({ title: 'Nie udało się zapisać klucza', description: 'Sprawdź konfigurację szyfrowania i spróbuj ponownie.', variant: 'destructive' });
    } finally {
      setSavingVoiceKey(false);
    }
  };

  const deleteElevenLabsKey = async () => {
    const confirmed = window.confirm('Usunąć zapisany klucz ElevenLabs z Paula AI? Nie unieważni to klucza u dostawcy.');
    if (!confirmed) return;
    setDeletingVoiceKey(true);
    try {
      const { data } = await base44.functions.invoke('deleteElevenLabsCredential', {});
      setHasSavedVoiceKey(false);
      setVoiceStatus('key_not_configured');
      setVoiceName('');
      setRealtimeAgentReady(false);
      setElevenLabsKey('');
      setElevenLabsVoiceId('');
      toast({
        title: 'Klucz ElevenLabs usunięty z Paula AI.',
        description: data?.remoteAgentDeleted === false
          ? 'Prywatny agent może pozostać na koncie ElevenLabs. Usuń go ręcznie w panelu dostawcy.'
          : data?.remoteAgentDeleted === null
            ? 'Klucz usunięto. Nie było utworzonego agenta realtime.'
            : 'Prywatny agent został również usunięty u dostawcy.',
      });
    } catch {
      toast({ title: 'Nie udało się usunąć klucza', variant: 'destructive' });
    } finally {
      setDeletingVoiceKey(false);
    }
  };

  const uploadPaulaVideos = async (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const currentCount = getPaulaAvatarVideoUrls(settings).length;
    if (currentCount + files.length > MAX_PAULA_AVATAR_VIDEO_COUNT) {
      toast({
        title: 'Limit biblioteki klipów zostałby przekroczony',
        description: `Możesz przechowywać maksymalnie ${MAX_PAULA_AVATAR_VIDEO_COUNT} klipów. Aktualnie zapisano ${currentCount}.`,
        variant: 'destructive',
      });
      return;
    }

    const invalidFile = files.find((file) => file.type !== 'video/mp4' || file.size <= 0 || file.size > 25 * 1024 * 1024);
    if (invalidFile) {
      toast({
        title: 'Nieprawidłowy plik wideo',
        description: 'Każdy klip musi być plikiem MP4 o rozmiarze do 25 MB.',
        variant: 'destructive',
      });
      return;
    }

    setUploadingAvatarVideo(true);
    try {
      const results = await Promise.allSettled(
        files.map((file) => base44.integrations.Core.UploadFile({ file }))
      );
      const urls = [];
      let failedCount = 0;

      for (const result of results) {
        if (result.status !== 'fulfilled' || typeof result.value?.file_url !== 'string') {
          failedCount += 1;
          continue;
        }

        try {
          const parsedUrl = new URL(result.value.file_url);
          if (parsedUrl.protocol !== 'https:') throw new Error('invalid_upload_url');
          urls.push(parsedUrl.toString());
        } catch {
          failedCount += 1;
        }
      }

      if (urls.length === 0) throw new Error('all_uploads_failed');

      const currentUser = await base44.auth.me();
      const nextSettings = addPaulaAvatarVideoUrls(currentUser?.paula_settings || {}, urls);
      await base44.auth.updateMe({ paula_settings: nextSettings });
      setSettings({ ...DEFAULT_SETTINGS, ...nextSettings });

      toast({
        title: `Dodano ${urls.length} ${urls.length === 1 ? 'klip' : 'klipy'} Pauli.`,
        description: failedCount > 0
          ? `Nie udało się dodać ${failedCount} plików. Zapisane klipy będą rotować podczas rozmowy na żywo.`
          : 'Zapisane klipy będą rotować podczas rozmowy na żywo.',
        variant: failedCount > 0 ? 'destructive' : 'default',
      });
    } catch {
      toast({
        title: 'Nie udało się zapisać biblioteki klipów',
        description: 'Sprawdź połączenie i limit 10 klipów MP4 do 25 MB każdy.',
        variant: 'destructive',
      });
    } finally {
      setUploadingAvatarVideo(false);
    }
  };

  const uploadPaulaMedia = async (file, kind) => {
    if (kind === 'video') return uploadPaulaVideos([file]);

    const acceptedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    const maxBytes = 8 * 1024 * 1024;
    if (!acceptedTypes.includes(file.type) || file.size <= 0 || file.size > maxBytes) {
      toast({
        title: 'Nieprawidłowy plik',
        description: 'Wybierz JPG, PNG lub WebP do 8 MB.',
        variant: 'destructive',
      });
      return;
    }

    setUploadingAvatar(true);
    try {
      const upload = await base44.integrations.Core.UploadFile({ file });
      if (typeof upload?.file_url !== 'string') throw new Error('upload_failed');
      const parsedUrl = new URL(upload.file_url);
      if (parsedUrl.protocol !== 'https:') throw new Error('invalid_upload_url');

      const currentUser = await base44.auth.me();
      const nextSettings = {
        ...(currentUser?.paula_settings || {}),
        paula_avatar_url: parsedUrl.toString(),
      };
      await base44.auth.updateMe({ paula_settings: nextSettings });
      setSettings({ ...DEFAULT_SETTINGS, ...nextSettings });
      toast({ title: 'Portret Pauli zapisany.' });
    } catch {
      toast({
        title: 'Nie udało się przesłać materiału',
        description: 'Sprawdź połączenie i spróbuj ponownie.',
        variant: 'destructive',
      });
    } finally {
      setUploadingAvatar(false);
    }
  };

  const detachPaulaMedia = async (kind, videoUrl = '') => {
    try {
      const currentUser = await base44.auth.me();
      const currentSettings = currentUser?.paula_settings || {};
      const nextSettings = kind === 'avatar'
        ? { ...currentSettings, paula_avatar_url: '' }
        : removePaulaAvatarVideoUrl(
            currentSettings,
            videoUrl || getPaulaAvatarVideoUrls(currentSettings)[0]
          );
      await base44.auth.updateMe({ paula_settings: nextSettings });
      setSettings({ ...DEFAULT_SETTINGS, ...nextSettings });
      toast({ title: kind === 'avatar' ? 'Portret został odłączony.' : 'Klip został odłączony.' });
    } catch {
      toast({ title: 'Nie udało się zmienić awatara.', variant: 'destructive' });
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await base44.auth.updateMe({ paula_settings: settings });
      toast({ title: 'Zapisano ustawienia ✨' });
    } catch (e) {
      toast({ title: 'Nie udało się zapisać', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-2xl mx-auto p-4 sm:p-8">
        {/* Header */}
        <div className="flex items-center gap-3 mb-8">
          <Button variant="ghost" size="icon" onClick={() => navigate('/PaulaAI')} className="text-white/60 hover:text-white hover:bg-white/10">
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-gold to-obsidian-soft flex items-center justify-center shadow-lg shadow-gold/30 text-obsidian">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-heading text-2xl text-primary">Ustawienia Pauli</h1>
              <p className="text-xs text-white/50">Dostosuj swoją asystentkę AI</p>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-20">
            <div className="w-8 h-8 border-4 border-white/20 border-t-white rounded-full animate-spin" />
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
          >
            {/* User identity */}
            <Section title="Twoja tożsamość" desc="Jak Paula ma się do Ciebie zwracać">
              <div className="space-y-2">
                <Label htmlFor="user_name">Imię / pseudonim</Label>
                <Input
                  id="user_name"
                  value={settings.user_name}
                  onChange={(e) => update('user_name', e.target.value)}
                  placeholder="np. Andrzej"
                  className="bg-white/5 border-white/10 text-white placeholder:text-white/30"
                />
              </div>
            </Section>

            {/* Mood preference */}
            <Section title="Preferowany nastrój" desc="W jakim tonie Paula ma prowadzić rozmowę">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {MOODS.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => update('preferred_mood', m.id)}
                    className={`p-3 rounded-xl border transition-all flex flex-col items-center gap-1 ${
                      settings.preferred_mood === m.id
                        ? 'border-gold bg-gold/20 text-snow'
                        : 'border-white/10 bg-white/5 text-white/60 hover:bg-white/10'
                    }`}
                  >
                    <span className="text-2xl">{m.emoji}</span>
                    <span className="text-xs font-medium">{m.label}</span>
                  </button>
                ))}
              </div>
            </Section>

            <Section title="Styl rozmowy" desc="Wybierz, jak kokieteryjna ma być Paula">
              <FlirtLevel value={settings.flirt_level} onChange={(value) => update('flirt_level', value)} />
            </Section>

            {/* Voice */}
            <Section title="Głos Pauli" desc="Opcje syntezy mowy (TTS)">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <Label>Odczytuj odpowiedzi głosowo</Label>
                  <p className="text-xs text-white/40 mt-1">Paula będzie mówić swoje odpowiedzi</p>
                </div>
                <Switch
                  checked={settings.tts_enabled}
                  onCheckedChange={(v) => update('tts_enabled', v)}
                />
              </div>
              <div className="mb-4 rounded-lg border border-white/10 bg-black/20 p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Label htmlFor="elevenlabs_consent">Zgoda na przetwarzanie przez ElevenLabs</Label>
                    <p className="mt-1 text-xs text-white/50">
                      Zgadzam się na przekazywanie ElevenLabs tekstu odpowiedzi do syntezy mowy oraz dźwięku i transkrypcji podczas rozmów realtime. To osobna zgoda, niezależna od P17. Mogę ją wyłączyć w dowolnym momencie.
                    </p>
                  </div>
                  <Switch
                    id="elevenlabs_consent"
                    checked={settings.elevenlabs_external_processing_consent}
                    disabled={savingElevenLabsConsent}
                    onCheckedChange={updateElevenLabsConsent}
                  />
                </div>
              </div>
              <div className="space-y-4 rounded-xl border border-white/10 bg-white/5 p-4">
                <div className="flex items-center gap-2">
                  <AudioLines className="h-5 w-5 text-primary" />
                  <Label htmlFor="elevenlabs_api_key">Klucz API ElevenLabs</Label>
                </div>
                <p className="text-sm text-white/60">
                  Wklej klucz API i identyfikator własnego głosu. Klucz będzie zaszyfrowany AES-256-GCM i zapisany dla Twojego konta. Po udanym zapisie pole klucza zostanie wyczyszczone.
                </p>
                <div className="space-y-2">
                  <Input
                    id="elevenlabs_api_key"
                    type="password"
                    value={elevenLabsKey}
                    onChange={(event) => setElevenLabsKey(event.target.value)}
                    placeholder="Wklej klucz API ElevenLabs"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    aria-label="Klucz API ElevenLabs"
                    className="bg-black/30 border-white/10 text-white placeholder:text-white/30"
                  />
                  <Label htmlFor="elevenlabs_voice_id" className="mt-3 block">Voice ID własnego głosu Pauli</Label>
                  <Input
                    id="elevenlabs_voice_id"
                    type="text"
                    value={elevenLabsVoiceId}
                    onChange={(event) => setElevenLabsVoiceId(event.target.value)}
                    placeholder="Wklej Voice ID z ElevenLabs"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    aria-label="ElevenLabs Voice ID"
                    className="bg-black/30 border-white/10 text-white placeholder:text-white/30"
                  />
                  <div className="rounded-lg border border-primary/20 bg-primary/5 p-3">
                    <p className="text-xs font-medium text-white/80">Głos dostępny w workspace ElevenLabs</p>
                    {PAULA_VOICE_PRESETS.map((voice) => (
                      <div key={voice.id} className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0 text-xs text-white/55">
                          <span className="block text-white/80">{voice.name}</span>
                          <span>{voice.description}</span>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setElevenLabsVoiceId(voice.id)}
                          className="shrink-0"
                        >
                          Użyj tego głosu
                        </Button>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" disabled={savingVoiceKey || !elevenLabsKey.trim() || !elevenLabsVoiceId.trim()} onClick={saveElevenLabsKey}>
                      {savingVoiceKey ? 'Szyfrowanie i zapis…' : 'Zapisz klucz API'}
                    </Button>
                    {hasSavedVoiceKey && (
                      <Button type="button" variant="outline" disabled={deletingVoiceKey} onClick={deleteElevenLabsKey}>
                        {deletingVoiceKey ? 'Usuwanie…' : 'Usuń zapisany klucz'}
                      </Button>
                    )}
                    <Button type="button" variant="outline" disabled={checkingVoice} onClick={checkElevenLabsConnection}>
                      <RefreshCw className={`mr-2 h-4 w-4 ${checkingVoice ? 'animate-spin' : ''}`} />
                      {checkingVoice ? 'Sprawdzanie…' : 'Sprawdź połączenie'}
                    </Button>
                  </div>
                </div>
                <div className="rounded-lg border border-white/10 bg-black/20 p-3 text-xs text-white/60">
                  <p className="font-medium text-white/80">Jednorazowa konfiguracja administratora w Base44 → Secrets</p>
                  <code className="mt-2 block rounded bg-black/30 p-2 text-white/80">PAULA_CREDENTIAL_ENCRYPTION_KEY</code>
                  <p className="mt-1">Wartość: losowy sekret o długości co najmniej 32 znaków. Wygeneruj go poleceniem <code>openssl rand -base64 32</code>.</p>
                  <p className="mt-2 text-amber-300/80">Nie ustawiaj ELEVENLABS_API_KEY ani ELEVENLABS_VOICE_ID w Base44 Secrets. Obie wartości wprowadzasz w tym formularzu. Usunięcie klucza z Paula AI nie unieważnia go u dostawcy.</p>
                </div>
                <div className="text-xs" role="status" aria-live="polite">
                  {voiceStatus === 'connected' ? <span className="text-emerald-400">Połączono: {voiceName}. {realtimeAgentReady ? 'Agent realtime gotowy.' : 'Agent realtime utworzy się przy pierwszym połączeniu.'}</span> :
                   voiceStatus === 'checking' ? <span className="text-white/60">Sprawdzanie integracji…</span> :
                   voiceStatus === 'key_not_configured' ? <span className="text-amber-400">Nie zapisano jeszcze klucza API.</span> :
                   voiceStatus === 'encryption_not_configured' ? <span className="text-amber-400">Administrator musi skonfigurować PAULA_CREDENTIAL_ENCRYPTION_KEY.</span> :
                   voiceStatus === 'invalid_credentials' ? <span className="text-amber-400">ElevenLabs odrzucił zapisany klucz API.</span> :
                   voiceStatus === 'voice_not_configured' ? <span className="text-amber-400">Nie zapisano Voice ID — wklej go w formularzu.</span> :
                   voiceStatus === 'voice_not_found' ? <span className="text-amber-400">Nie znaleziono głosu dla podanego ID.</span> :
                   voiceStatus === 'rate_limited' ? <span className="text-amber-400">Limit API — spróbuj później.</span> :
                   voiceStatus === 'not_checked' ? <span className="text-white/40">Po zapisaniu klucza sprawdź połączenie z ElevenLabs.</span> :
                   <span className="text-amber-400">Integracja niedostępna. Sprawdź konfigurację.</span>}
                </div>
              </div>
            </Section>

            <Section title="Awatar Pauli" desc="Portret i klip używane podczas rozmów głosowych">
              <div className="space-y-4">
                <div className="flex items-center gap-4">
                  <div className="h-20 w-20 overflow-hidden rounded-full border border-primary/30 bg-black/30">
                    {avatarVideoUrls[0] ? (
                      <video
                        key={avatarVideoUrls[0]}
                        src={avatarVideoUrls[0]}
                        poster={settings.paula_avatar_url || undefined}
                        muted
                        autoPlay
                        loop
                        playsInline
                        className="h-full w-full object-cover"
                      />
                    ) : settings.paula_avatar_url ? (
                      <img src={settings.paula_avatar_url} alt="Portret Pauli" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-primary">
                        <AudioLines className="h-7 w-7" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="font-medium text-foreground">Tożsamość wizualna Pauli</p>
                    <p className="text-xs text-muted-foreground">Portret służy jako zdjęcie awatara i poster wideo.</p>
                  </div>
                </div>

                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={async (event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (file) await uploadPaulaMedia(file, 'avatar');
                  }}
                />
                <input
                  ref={avatarVideoInputRef}
                  type="file"
                  accept="video/mp4"
                  className="hidden"
                  multiple
                  onChange={async (event) => {
                    const files = Array.from(event.target.files || []);
                    event.target.value = '';
                    if (files.length) await uploadPaulaVideos(files);
                  }}
                />

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={uploadingAvatar}
                    onClick={() => avatarInputRef.current?.click()}
                  >
                    {uploadingAvatar ? 'Przesyłanie portretu…' : 'Wgraj portret'}
                  </Button>
                  {settings.paula_avatar_url && (
                    <Button type="button" variant="ghost" onClick={() => detachPaulaMedia('avatar')}>
                      Odłącz portret
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    disabled={uploadingAvatarVideo}
                    onClick={() => avatarVideoInputRef.current?.click()}
                  >
                    {uploadingAvatarVideo ? 'Przesyłanie wideo…' : 'Wgraj klip MP4'}
                  </Button>
                  {avatarVideoUrls.length > 0 && (
                    <span className="self-center text-xs text-white/50">
                      {avatarVideoUrls.length}/{MAX_PAULA_AVATAR_VIDEO_COUNT} zapisanych klipów
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  Obsługiwane pliki: portret JPG, PNG lub WebP do 8 MB; maksymalnie 10 klipów MP4 do 25 MB każdy. Zaznacz kilka klipów naraz. Podczas rozmowy na żywo Paula automatycznie przechodzi do następnego klipu.
                </p>
                {avatarVideoUrls.length > 0 && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {avatarVideoUrls.map((url, index) => (
                      <div key={url} className="overflow-hidden rounded-xl border border-white/10 bg-black/20">
                        <video
                          src={url}
                          muted
                          playsInline
                          preload="metadata"
                          className="aspect-[9/16] w-full object-cover"
                          aria-label={`Klip awatara Pauli ${index + 1}`}
                        />
                        <div className="flex items-center justify-between gap-2 p-2">
                          <span className="text-xs text-white/60">Klip {index + 1}</span>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => detachPaulaMedia('video', url)}
                          >
                            Usuń
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Section>

            {/* Video background */}
            <Section title="Tło wideo" desc="Wideo w tle na wzór rozmowy video">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <Label>Włącz tło wideo</Label>
                  <p className="text-xs text-white/40 mt-1">Wyświetlaj wideo w tle rozmowy</p>
                </div>
                <Switch
                  checked={settings.video_background_enabled}
                  onCheckedChange={(v) => update('video_background_enabled', v)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="video_url">Adres URL wideo</Label>
                <Input
                  id="video_url"
                  value={settings.video_background_url}
                  onChange={(e) => update('video_background_url', e.target.value)}
                  placeholder="https://..."
                  className="bg-white/5 border-white/10 text-white placeholder:text-white/30"
                />
                <p className="text-xs text-white/40">Wklej link do pliku wideo (mp4)</p>
              </div>
            </Section>

            {/* Mood notifications */}
            <Section title="Powiadomienia nastrojowe" desc="Dowiedz się, gdy nastrój Pauli się zmieni">
              <div className="flex items-center justify-between">
                <div>
                  <Label>Powiadomienia o nastroju</Label>
                  <p className="text-xs text-white/40 mt-1">Powiadomienie przeglądarki, gdy Paula zmieni nastrój rozmowy</p>
                </div>
                <Switch
                  checked={settings.mood_notifications_enabled}
                  onCheckedChange={async (v) => {
                    if (v && typeof Notification !== 'undefined' && Notification.permission === 'default') {
                      await Notification.requestPermission();
                    }
                    update('mood_notifications_enabled', v);
                  }}
                />
              </div>
            </Section>

            {/* API keys (informational — platform uses built-in LLM) */}
            <Section title="Klucze API (informacyjnie)" desc="Pola konfiguracyjne dla zewnętrznych dostawców">
              <div className="space-y-3">
                <div className="space-y-2">
                  <Label htmlFor="openai_key">Klucz OpenAI (opcjonalnie)</Label>
                  <Input
                    id="openai_key"
                    type="password"
                    value={settings.openai_key || ''}
                    onChange={(e) => update('openai_key', e.target.value)}
                    placeholder="sk-..."
                    className="bg-white/5 border-white/10 text-white placeholder:text-white/30"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="anthropic_key">Klucz Anthropic (opcjonalnie)</Label>
                  <Input
                    id="anthropic_key"
                    type="password"
                    value={settings.anthropic_key || ''}
                    onChange={(e) => update('anthropic_key', e.target.value)}
                    placeholder="sk-ant-..."
                    className="bg-white/5 border-white/10 text-white placeholder:text-white/30"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="gguf_path">Ścieżka do pliku GGUF (opcjonalnie)</Label>
                  <Input
                    id="gguf_path"
                    value={settings.gguf_path || ''}
                    onChange={(e) => update('gguf_path', e.target.value)}
                    placeholder="/models/model.gguf"
                    className="bg-white/5 border-white/10 text-white placeholder:text-white/30"
                  />
                  <p className="text-xs text-amber-400/70">
                    Uwaga: Pliki GGUF to modele lokalne (llama.cpp). Aplikacja korzysta z wbudowanej integracji LLM platformy, więc te pola służą jedynie do przechowania konfiguracji.
                  </p>
                </div>
              </div>
            </Section>

            {/* Save */}
            <div className="flex gap-3 pt-2">
              <Button
                onClick={handleSave}
                disabled={saving}
                className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90 border-0"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Zapisywanie...' : 'Zapisz ustawienia'}
              </Button>
              <Button
                variant="outline"
                onClick={() => navigate('/PaulaAI')}
                className="bg-white/5 border-white/10 text-white hover:bg-white/10"
              >
                Anuluj
              </Button>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}

function Section({ title, desc, children }) {
  return (
    <div className="bg-card rounded-2xl border border-primary/20 p-5 sm:p-6">
      <div className="mb-4">
        <h2 className="font-heading text-lg text-foreground">{title}</h2>
        {desc && <p className="text-xs text-white/40 mt-0.5">{desc}</p>}
      </div>
      {children}
    </div>
  );
}
