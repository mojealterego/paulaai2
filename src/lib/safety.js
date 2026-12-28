// Bezpieczeństwo: wykrywanie kryzysu psychicznego i przekierowanie do pomocy.

const CRISIS_RE = /(zabi(ć|c) się|samobój|nie chcę żyć|nie chce zyc|skończyć z sobą|skonczyc z soba|zrobić sobie krzywdę|zrobic sobie krzywde|chcę umrzeć|chce umrzec)/i;

export function isCrisisMessage(text = '') {
  return CRISIS_RE.test(text);
}

export const CRISIS_NOTICE = `

---
💛 **Jestem AI i martwię się o Ciebie.** Nie zastąpię człowieka, który może Ci realnie pomóc. Jeśli myślisz o skrzywdzeniu siebie, zadzwoń teraz:
- **112** — numer alarmowy
- **116 123** — telefon wsparcia emocjonalnego dla dorosłych (bezpłatny)
- **800 70 2222** — Centrum Wsparcia dla osób w kryzysie (całodobowo)

Jeśli możesz, powiedz o tym komuś bliskiemu. Jestem tu i nie odchodzę.`;