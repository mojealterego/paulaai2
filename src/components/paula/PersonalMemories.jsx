import React, { useState } from 'react';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';

export default function PersonalMemories() {
  const client = useQueryClient();
  const [content, setContent] = useState('');
  const [editing, setEditing] = useState(null);
  const { data, isLoading, isError, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery({ queryKey: ['personalMemoryList'], initialPageParam: null, queryFn: async ({ pageParam }) => {
    const me = await base44.auth.me();
    return base44.entities.PaulaMemory.filter({ created_by_id: me.id }, { sort: '-updated_date', limit: 50, ...(pageParam ? { cursor: pageParam } : {}) });
  }, getNextPageParam: (page) => page.has_more ? page.next_cursor : undefined });
  const items = data?.pages.flatMap((page) => page.items) || [];
  const save = useMutation({ mutationFn: (text) => editing ? base44.entities.PaulaMemory.update(editing, { content: text }) : base44.entities.PaulaMemory.create({ content: text }), onSuccess: () => { setContent(''); setEditing(null); client.invalidateQueries({ queryKey: ['personalMemories'] }); client.invalidateQueries({ queryKey: ['personalMemoryList'] }); } });
  const remove = useMutation({ mutationFn: (id) => base44.entities.PaulaMemory.delete(id), onSuccess: (_, id) => { if (editing === id) { setEditing(null); setContent(''); } client.invalidateQueries({ queryKey: ['personalMemories'] }); client.invalidateQueries({ queryKey: ['personalMemoryList'] }); } });
  return <section className="space-y-4 rounded-2xl border border-primary/25 bg-card p-5">
    <div><h3 className="font-heading text-lg text-primary">Twoja trwała pamięć</h3><p className="mt-1 text-sm text-muted-foreground">Zapisz ważne informacje. Paula uwzględnia do 50 ostatnio zmienionych wspomnień w kolejnych rozmowach.</p></div>
    <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); if (content.trim()) save.mutate(content.trim()); }}>
      <textarea aria-label="Treść wspomnienia" value={content} onChange={(event) => setContent(event.target.value)} maxLength={1000} rows={3} className="w-full rounded-lg border border-input bg-background p-3 text-sm text-foreground" placeholder="Na przykład: wolę krótkie, konkretne odpowiedzi." />
      <div className="flex gap-2"><Button type="submit" disabled={save.isPending || !content.trim()}>{save.isPending ? 'Zapisywanie…' : editing ? 'Zapisz zmiany' : 'Dodaj wspomnienie'}</Button>{editing && <Button type="button" variant="outline" onClick={() => { setEditing(null); setContent(''); }}>Anuluj</Button>}</div>
      {(save.isError || remove.isError) && <p role="alert" className="text-sm text-destructive">Nie udało się zapisać zmiany. Spróbuj ponownie.</p>}
    </form>
    {isLoading ? <p className="text-sm text-muted-foreground">Ładowanie wspomnień…</p> : isError ? <p role="alert" className="text-sm text-destructive">Nie udało się wczytać wspomnień. Zaloguj się i spróbuj ponownie.</p> : !items.length ? <p className="text-sm text-muted-foreground">Nie masz jeszcze zapisanych wspomnień.</p> : <ul className="space-y-3">{items.map((item) => <li key={item.id} className="rounded-xl border border-border p-3"><p className="whitespace-pre-wrap text-sm text-foreground">{item.content}</p><div className="mt-2 flex gap-3 text-xs"><button type="button" className="text-primary" onClick={() => { setEditing(item.id); setContent(item.content); }}>Edytuj</button><button type="button" className="text-muted-foreground" disabled={remove.isPending} onClick={() => { if (window.confirm('Usunąć to wspomnienie?')) remove.mutate(item.id); }}>Usuń</button></div></li>)}</ul>}
    {hasNextPage && <Button type="button" variant="outline" disabled={isFetchingNextPage} onClick={() => fetchNextPage()}>{isFetchingNextPage ? 'Ładowanie…' : 'Pokaż więcej'}</Button>}
  </section>;
}