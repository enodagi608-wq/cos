'use client';

import { useEffect, useRef } from 'react';
import { createClient } from '@/lib/supabase/client';

export type PostgresEvent = 'INSERT' | 'UPDATE' | 'DELETE' | '*';

export interface RealtimeChangePayload<T = Record<string, unknown>> {
  table: string;
  eventType: string;
  new: T | null;
  old: T | null;
}

interface UseRealtimeTableOptions<T = Record<string, unknown>> {
  table: string;
  event?: PostgresEvent;
  filter?: string;
  enabled?: boolean;
  /** Coalesces rapid bursts into a single callback invocation (default: 350ms). Set to 0 for immediate delivery. */
  debounceMs?: number;
  /** Optional predicate to ignore irrelevant row changes before debouncing or triggering updates. */
  shouldHandle?: (payload: RealtimeChangePayload<T>) => boolean;
  onChange: (payload: RealtimeChangePayload<T>) => void;
}

export interface RealtimeTableBinding<T = Record<string, unknown>> {
  table: string;
  event?: PostgresEvent;
  filter?: string;
  shouldHandle?: (payload: RealtimeChangePayload<T>) => boolean;
}

interface UseRealtimeTablesOptions<T = Record<string, unknown>> {
  channelKey: string;
  tables: RealtimeTableBinding<T>[];
  enabled?: boolean;
  debounceMs?: number;
  onChange: (payload: RealtimeChangePayload<T>) => void;
}

/**
 * Subscribes to one or more real-time Supabase Postgres tables on a single multiplexed
 * channel per view, filtering irrelevant rows and coalescing burst updates to minimize
 * websocket connections and redundant API refetches.
 */
export function useRealtimeTables<T = Record<string, unknown>>({
  channelKey,
  tables,
  enabled = true,
  debounceMs = 350,
  onChange,
}: UseRealtimeTablesOptions<T>) {
  const onChangeRef = useRef(onChange);
  const tablesRef = useRef(tables);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    tablesRef.current = tables;
  }, [tables]);

  const signature = tables
    .map((item) => `${item.table}:${item.event ?? '*'}:${item.filter ?? 'all'}`)
    .join('|');

  useEffect(() => {
    if (!enabled || tablesRef.current.length === 0) return;

    const supabase = createClient();
    const channelName = `rt:${channelKey}:${Math.random().toString(36).slice(2, 8)}`;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    let channel = supabase.channel(channelName);

    tablesRef.current.forEach((binding, index) => {
      const event = binding.event ?? '*';
      channel = channel.on(
        'postgres_changes' as never,
        {
          event,
          schema: 'public',
          table: binding.table,
          ...(binding.filter ? { filter: binding.filter } : {}),
        } as never,
        (rawPayload: { eventType?: string; new?: T; old?: T }) => {
          const normalized: RealtimeChangePayload<T> = {
            table: binding.table,
            eventType: rawPayload.eventType ?? event,
            new: rawPayload.new ?? null,
            old: rawPayload.old ?? null,
          };

          const latestBinding = tablesRef.current[index];
          if (latestBinding?.shouldHandle && !latestBinding.shouldHandle(normalized)) {
            return;
          }

          if (debounceMs <= 0) {
            onChangeRef.current(normalized);
            return;
          }

          if (debounceTimer) clearTimeout(debounceTimer);
          debounceTimer = setTimeout(() => {
            debounceTimer = null;
            onChangeRef.current(normalized);
          }, debounceMs);
        },
      );
    });

    channel.subscribe((status) => {
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        // Handled cleanly; avoid unhandled WebSocket rejection propagation
      }
    });

    return () => {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      void Promise.resolve(supabase.removeChannel(channel)).catch(() => undefined);
    };
  }, [channelKey, signature, enabled, debounceMs]);
}

/**
 * Convenience wrapper for a single table subscription with built-in debouncing
 * and optional relevance filtering.
 */
export function useRealtimeTable<T = Record<string, unknown>>({
  table,
  event = '*',
  filter,
  enabled = true,
  debounceMs = 350,
  shouldHandle,
  onChange,
}: UseRealtimeTableOptions<T>) {
  useRealtimeTables<T>({
    channelKey: `${table}:${filter ?? 'all'}`,
    tables: [{ table, event, filter, shouldHandle }],
    enabled,
    debounceMs,
    onChange,
  });
}

/**
 * Broadcasts local same-origin browser events (e.g. notification read across components/tabs)
 * so Header unread counts and notification/chat views synchronize instantaneously.
 */
export function emitLocalRealtimeEvent(topic: string, detail?: unknown) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(`cos:rt:${topic}`, { detail }));
  try {
    const bc = new BroadcastChannel(`cos:${topic}`);
    bc.postMessage(detail ?? null);
    bc.close();
  } catch {
    // BroadcastChannel unavailable in restricted environments
  }
}

export function useLocalRealtimeEvent(topic: string, handler: (detail: unknown) => void, enabled = true) {
  const handlerRef = useRef(handler);
  useEffect(() => {
    handlerRef.current = handler;
  }, [handler]);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    const onCustom = (e: Event) => {
      handlerRef.current((e as CustomEvent).detail);
    };
    window.addEventListener(`cos:rt:${topic}`, onCustom);

    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel(`cos:${topic}`);
      bc.onmessage = (msg) => handlerRef.current(msg.data);
    } catch {
      bc = null;
    }

    return () => {
      window.removeEventListener(`cos:rt:${topic}`, onCustom);
      bc?.close();
    };
  }, [topic, enabled]);
}
