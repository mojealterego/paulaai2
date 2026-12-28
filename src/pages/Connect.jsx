import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, Copy, ExternalLink } from 'lucide-react';

export default function Connect() {
  const [copyState, setCopyState] = useState('');
  const serverUrl = new URL('/api/mcp', window.location.origin).toString();
  const claudeUrl = `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=${encodeURIComponent('Paula AI')}&connectorUrl=${encodeURIComponent(serverUrl)}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(serverUrl); setCopyState('Skopiowano'); }
    catch { setCopyState('Nie udało się skopiować. Zaznacz i skopiuj adres ręcznie.'); }
  };
  const sections = [
    { title: 'Claude', body: <>Otwórz formularz za pomocą przycisku poniżej i wybierz „Add”. Jeśli adres nie zostanie uzupełniony, wklej go ręcznie.<a href={claudeUrl} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 text-primary hover:underline">Add connector <ExternalLink className="h-4 w-4" /></a></> },
    { title: 'ChatGPT', body: <>W aplikacji komputerowej otwórz Settings → Plugins → MCPs, wybierz „Add server”, wpisz nazwę, ustaw typ „Streamable HTTP”, wklej adres i zapisz. Uruchom aplikację ponownie i włącz serwer. W wersji przeglądarkowej użyj trybu deweloperskiego.</> },
    { title: 'Cursor', body: <>Wybierz Customize → MCPs → „New MCP Server”. W otwartym pliku mcp.json dodaj wpis serwera, ustawiając jego pole <code className="text-primary">url</code> na powyższy adres, zapisz plik i włącz serwer.</> },
    { title: 'Inne aplikacje', body: <>Skopiuj adres, dodaj serwer MCP typu Streamable HTTP, podaj nazwę i adres, a następnie przeładuj aplikację kliencką.</> },
  ];
  return <main className="min-h-screen bg-background px-5 py-10 text-foreground sm:px-8 sm:py-16">
    <div className="mx-auto max-w-3xl">
      <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary"><ArrowLeft className="h-4 w-4" /> Wróć do rozmowy</Link>
      <header className="mb-8 mt-10"><p className="mb-3 text-xs font-semibold uppercase tracking-widest text-primary">Paula AI · Połączenia</p><h1 className="font-heading text-4xl font-medium sm:text-5xl">Połącz asystenta</h1><p className="mt-4 max-w-2xl leading-relaxed text-muted-foreground">Połącz swojego asystenta AI z Paula AI, korzystając z poniższego adresu serwera.</p></header>
      <div className="rounded-xl border border-primary/25 bg-card p-5"><label htmlFor="mcp-address" className="text-sm font-medium">Adres serwera MCP</label><div className="mt-3 flex flex-col gap-3 sm:flex-row"><input id="mcp-address" readOnly value={serverUrl} onFocus={e => e.target.select()} className="min-w-0 flex-1 rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground" /><button type="button" onClick={copy} className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">{copyState === 'Skopiowano' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} Kopiuj</button></div><p aria-live="polite" className="mt-2 text-xs text-muted-foreground">{copyState}</p></div>
      <div className="mt-6 space-y-4">{sections.map(section => <section key={section.title} className="rounded-xl border border-border bg-card p-6"><h2 className="font-heading text-2xl text-primary">{section.title}</h2><div className="mt-3 text-sm leading-7 text-muted-foreground">{section.body}</div></section>)}</div>
      <div className="mt-6 rounded-xl border border-primary/20 bg-card p-6 text-sm leading-7 text-muted-foreground"><p>Zaloguj się na swoje konto aplikacji i zatwierdź dostęp na ekranie zgody. Asystent działa w ramach uprawnień Twojego konta.</p><p className="mt-2">Po zmianach w narzędziach aplikacji odśwież połączenie i w razie potrzeby ponownie zatwierdź dostęp.</p></div>
    </div>
  </main>;
}