// Dynamiczny routing modeli LLM oraz wykrywanie próśb o zdjęcie / wideo.

export const MODELS = {
  fast: { task: 'fast', label: 'P17 · Nemotron Fast' },
  deep: { task: 'deep', label: 'P17 · Nemotron Deep' },
  web: { task: null, label: 'Wyszukiwanie w sieci' },
  vision: { task: null, label: 'Analiza obrazu' },
};

const WEB_RE = /(dzisiaj|dziś|aktualn|najnowsz|wiadomości|pogod|kurs |cena |news|teraz w )/i;
const DEEP_RE = /(przeanalizuj|analiz|kod|program|funkcj|strategi|plan |porównaj|wyjaśnij|dlaczego|napisz (esej|artyku|opowiad)|oblicz|biznes)/i;

// Zadanie P17 jest logicznym aliasem. Konkretny model wybiera z allowlisty
// wyłącznie funkcja backendowa — przeglądarka nie przesyła identyfikatora modelu.
export function routeModel({ content = '', hasImage = false }) {
  if (hasImage) return { task: MODELS.vision.task, label: MODELS.vision.label, webSearch: false };
  if (WEB_RE.test(content)) return { task: MODELS.web.task, label: MODELS.web.label, webSearch: true };
  if (content.length > 280 || DEEP_RE.test(content)) {
    return { task: MODELS.deep.task, label: MODELS.deep.label, webSearch: false };
  }
  return { task: MODELS.fast.task, label: MODELS.fast.label, webSearch: false };
}

const PHOTO_RE = /(\/foto|\/zdj|(wygeneruj|zrób|stwórz|pokaż|wyślij).{0,25}(zdjęci|fotk|foto|selfie))/i;
const VIDEO_RE = /(\/wideo|\/video|(wygeneruj|zrób|stwórz|nagraj|pokaż).{0,25}(wideo|video|film))/i;

export function detectMediaIntent(content = '') {
  if (VIDEO_RE.test(content)) return 'video';
  if (PHOTO_RE.test(content)) return 'photo';
  return null;
}

const PAULA_LOOK = 'a beautiful elegant Polish woman, 28 years old, long hair, subtle tattoo, luxurious obsidian black and gold styling, cinematic soft lighting';

export function buildPhotoPrompt(request) {
  return `Photorealistic portrait photo of Paula: ${PAULA_LOOK}. Scene requested by the user: ${request}. Tasteful, elegant, fully clothed, high-end editorial photography.`;
}

// Wideo z natywnym dźwiękiem — model generuje mowę zsynchronizowaną z ustami.
export function buildVideoPrompt(request, spokenLine) {
  return `Vertical cinematic video of Paula: ${PAULA_LOOK}. She looks into the camera and says in Polish, with perfectly lip-synced natural speech and warm voice: "${spokenLine}". Scene: ${request}. Elegant, tasteful, fully clothed.`;
}