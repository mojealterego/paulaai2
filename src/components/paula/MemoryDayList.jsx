import React, { useState } from 'react';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';

export default function MemoryDayList({ day }) {
  const client = useQueryClient();
  const [editing, setEditing] = useState(null);
  const [content, setContent] = useState('');
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate());
  const end = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
  const dateKey = start.toISOString();
  const load = (entity, extra = {}) => async ({ pageParam }) => {
    const me = await base44.auth.me();
    return base44.entities[entity].filter({ created_by_id: me.id, created_date: { $gte: dateKey, $lt: end.toISOString() }, ...extra }, { sort: '-created_date', limit: 25, ...(pageParam ? { cursor: pageParam } : {}) });
  };
  const next = (page) => page.has_more ? page.next_cursor : undefined;
  const personal = useInfiniteQuery({ queryKey: ['calendarPersonal', dateKey], initialPageParam: null, queryFn: load('PaulaMemory'), getNextPageParam: next });
  const conversations = useInfiniteQuery({ queryKey: ['calendarConversations', dateKey], initialPageParam: null, queryFn: load('Conversation', { summary: { $exists: true, $ne: '' } }), getNextPageParam: next });
  const refresh = () => ['calendarPersonal', 'calendarConversations', 'personalMemories', 'personalMemoryList', 'memoryConversations', 'conversations'].forEach((key) => client.invalidateQueries({ queryKey: [key] }));
  const change = useMutation({ mutationFn: ({ kind, id, value }) => kind === 'edit' ? base44.entities.PaulaMemory.update(id, { content: value }) : kind === 'delete' ? base44.entities.PaulaMemory.delete(id) : base44.entities.Conversation.update(id, { summary: '' }), onSuccess: () => { setEditing(null); setContent(''); refresh(); } });
  const memories = personal.data?.pages.flatMap((page) => page.items) || [];
  const summaries = conversations.data?.pages.flatMap((page) => page.items) || [];

  return (
    <section className="space-y-4 rounded-2xl border border-primary/25 bg-card p-4 sm:p-6">
      <h3 className="font-heading text-lg text-foreground">{day.toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' })}</h3>
      {(personal.isLoading || conversations.isLoading) && <p className="text-sm text-muted-foreground">Ładowanie wspomnień…</p>}
      {(personal.isError || conversations.isError || change.isError) && <p role="alert" className="text-sm text-destructive">Nie udało się wczytać lub zapisać wspomnień. Spróbuj ponownie.</p>}
      {!personal.isLoading && !conversations.isLoading && !personal.isError && !conversations.isError && !memories.length && !summaries.length && <p className="text-sm text-muted-foreground">Brak wspomnień w tym dniu.</p>}
      {memories.map((item) => <article key={item.id} className="rounded-xl border border-primary/15 bg-background/60 p-4">
        <p className="text-xs text-primary">Osobiste wspomnienie</p>
        {editing === item.id ? <form className="mt-2 space-y-2" onSubmit={(event) => { event.preventDefault(); if (content.trim()) change.mutate({ kind: 'edit', id: item.id, value: content.trim() }); }}><textarea aria-label="Treść wspomnienia" value={content} onChange={(event) => setContent(event.target.value)} maxLength={1000} rows={3} className="w-full rounded-lg border border-input bg-background p-3 text-sm" /><div className="flex gap-2"><Button type="submit" disabled={change.isPending || !content.trim()}>Zapisz</Button><Button type="button" variant="outline" onClick={() => setEditing(null)}>Anuluj</Button></div></form> : <><p className="mt-2 whitespace-pre-wrap text-sm">{item.content}</p><div className="mt-3 flex gap-4 text-xs"><button type="button" className="text-primary" onClick={() => { setEditing(item.id); setContent(item.content); }}>Edytuj</button><button type="button" className="text-muted-foreground" disabled={change.isPending} onClick={() => { if (window.confirm('Usunąć to wspomnienie?')) change.mutate({ kind: 'delete', id: item.id }); }}>Usuń</button></div></>}
      </article>)}
      {personal.hasNextPage && <Button variant="outline" disabled={personal.isFetchingNextPage} onClick={() => personal.fetchNextPage()}>Pokaż więcej wspomnień</Button>}
      {summaries.map((item) => <article key={item.id} className="rounded-xl border border-primary/15 bg-background/60 p-4"><p className="text-xs text-primary">Podsumowanie rozmowy</p><h4 className="mt-1 font-heading text-foreground">{item.title}</h4><p className="mt-2 whitespace-pre-wrap text-sm text-foreground/85">{item.summary}</p><button type="button" className="mt-3 text-xs text-muted-foreground" disabled={change.isPending} onClick={() => { if (window.confirm('Usunąć podsumowanie tej rozmowy?')) change.mutate({ kind: 'forget', id: item.id }); }}>Usuń podsumowanie</button></article>)}
      {conversations.hasNextPage && <Button variant="outline" disabled={conversations.isFetchingNextPage} onClick={() => conversations.fetchNextPage()}>Pokaż więcej podsumowań</Button>}
    </section>
  );
}