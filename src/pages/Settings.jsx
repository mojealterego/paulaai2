import { useState, useEffect } from 'react';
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


const MOODS = [
  { id: 'calm', label: 'Spokojny', emoji: '🌙' },
  { id: 'flirty', label: 'Zalotny', emoji: '💋' },
  { id: 'intellectual', label: 'Analityczny', emoji: '🧠' },
  { id: 'playful', label: 'Zabawowy', emoji: '🎉' },
];

const DEFAULT_SETTINGS = {
  user_name: '',
  preferred_mood: 'calm',
  flirt_level: 'subtle',
  tts_enabled: true,
  tts_voice: 'honey',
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
              <div className="space-y-3 rounded-xl border border-white/10 bg-white/5 p-4">
                <div className="flex items-center gap-2">
                  <AudioLines className="h-5 w-5 text-primary" />
                  <Label>Własny głos Pauli — ElevenLabs</Label>
                </div>
                <p className="text-sm text-white/60">
                  Klucz API i identyfikator głosu są odczytywane wyłącznie po stronie backendu.
                  Nie wpisuj klucza do profilu użytkownika ani do repozytorium.
                </p>
                <div className="text-xs text-white/50">
                  W Base44 Dashboard → Secrets dodaj:
                  <code className="mt-1 block rounded bg-black/30 p-2 text-white/80">ELEVENLABS_API_KEY</code>
                  <code className="mt-1 block rounded bg-black/30 p-2 text-white/80">ELEVENLABS_VOICE_ID</code>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Button type="button" variant="outline" disabled={checkingVoice} onClick={async () => {
                    setCheckingVoice(true);
                    setVoiceStatus('checking');
                    setVoiceName('');
                    try {
                      const { data } = await base44.functions.invoke('checkPaulaVoice', {});
                      setVoiceStatus(data?.status || 'provider_unavailable');
                      setVoiceName(data?.voiceName || '');
                    } catch {
                      setVoiceStatus('provider_unavailable');
                    } finally {
                      setCheckingVoice(false);
                    }
                  }}>
                    <RefreshCw className={`mr-2 h-4 w-4 ${checkingVoice ? 'animate-spin' : ''}`} />
                    {checkingVoice ? 'Sprawdzanie…' : 'Sprawdź połączenie'}
                  </Button>
                  <span className={`text-xs ${voiceStatus === 'connected' ? 'text-emerald-400' : voiceStatus === 'not_checked' ? 'text-white/40' : 'text-amber-400'}`}>
                    {voiceStatus === 'connected' ? `Połączono: ${voiceName}` :
                     voiceStatus === 'checking' ? 'Sprawdzanie integracji…' :
                     voiceStatus === 'not_checked' ? 'Nie sprawdzono jeszcze konfiguracji' :
                     voiceStatus === 'not_configured' ? 'Brak ELEVENLABS_API_KEY' :
                     voiceStatus === 'voice_not_configured' ? 'Brak ELEVENLABS_VOICE_ID' :
                     voiceStatus === 'invalid_credentials' ? 'Klucz API jest nieprawidłowy' :
                     voiceStatus === 'voice_not_found' ? 'Nie znaleziono głosu dla podanego ID' :
                     voiceStatus === 'rate_limited' ? 'Limit API — spróbuj później' :
                     'Integracja niedostępna — sprawdź konfigurację i logi backendu'}
                  </span>
                </div>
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