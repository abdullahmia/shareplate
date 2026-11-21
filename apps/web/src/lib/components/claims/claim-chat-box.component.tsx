'use client';

import { MAX_MESSAGE_LENGTH } from '@shareplate/common';
import { useQueryClient } from '@tanstack/react-query';
import { MessageSquare, Send } from 'lucide-react';
import * as React from 'react';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';
import { supabaseBrowserClient } from '@/lib/config/supabase.config';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';
import {
  useGetClaimMessages,
  useMarkClaimMessagesRead,
  useSendClaimMessage,
} from '@/lib/services/messages/use-claim-messages.service';
import { useUiStore } from '@/lib/stores/ui.store';
import { Button } from '@/lib/ui/button.ui';
import { cn } from '@/lib/utils/cn.utils';
import { formatLocalDateTime } from '@/lib/utils/date.utils';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';

/** "5h 20m" until the chat closes. */
function timeLeft(closesAt: string, now: number) {
  const minutes = Math.max(0, Math.round((new Date(closesAt).getTime() - now) / 60_000));
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}

/**
 * Real-time chat between the Donor and Recipient of an accepted claim (FR-41). New messages
 * arrive through Supabase Realtime (RLS limits them to the two parties), with polling as a
 * fallback. After the handover a banner counts down the 24 hours left; then it is read-only.
 */
export function ClaimChatBox({ claimId, readOnly = false }: { claimId: string; readOnly?: boolean }) {
  const locale = useUiStore((s) => s.locale);
  const queryClient = useQueryClient();
  const { data, isLoading } = useGetClaimMessages(claimId);
  const send = useSendClaimMessage(claimId);
  const markRead = useMarkClaimMessagesRead(claimId);
  const [text, setText] = React.useState('');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [now, setNow] = React.useState(() => Date.now());
  const listRef = React.useRef<HTMLOListElement>(null);

  React.useEffect(() => {
    const channel = supabaseBrowserClient
      .channel(`messages:${claimId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `claim_id=eq.${claimId}` },
        () => void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.CLAIM_MESSAGES(claimId) }),
      )
      .subscribe();
    return () => {
      void supabaseBrowserClient.removeChannel(channel);
    };
  }, [claimId, queryClient]);

  // Keep the countdown fresh
  React.useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const unreadFromOther = data?.items.some((m) => !m.mine && !m.isRead) ?? false;
  const markReadMutate = markRead.mutate;
  React.useEffect(() => {
    if (unreadFromOther && !readOnly) markReadMutate();
  }, [unreadFromOther, readOnly, markReadMutate]);

  const count = data?.items.length ?? 0;
  React.useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [count]);

  const canSend = !readOnly && data?.chat.canSend === true;
  const closesAt = data?.chat.closesAt ?? null;
  const expired = closesAt !== null && new Date(closesAt).getTime() <= now;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    setErrorMsg(null);
    try {
      await send.mutateAsync({ text: trimmed });
      setText('');
    } catch (err) {
      setErrorMsg(extractFormErrorMessage(err, 'Could not send your message'));
    }
  };

  const nameOf = (senderId: string) =>
    data?.participants.recipient.id === senderId ? data.participants.recipient.name : data?.participants.donor.name;

  return (
    <section aria-labelledby="claim-chat-title" className="space-y-3 rounded-xl border border-stone-200 bg-white p-5">
      <h2 id="claim-chat-title" className="flex items-center gap-2 text-base font-medium text-stone-900">
        <MessageSquare strokeWidth={1.5} className="h-4 w-4 text-stone-500" aria-hidden="true" />
        Chat
      </h2>

      {closesAt && !expired && (
        <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
          Chat closes in {timeLeft(closesAt, now)}.
        </p>
      )}
      {(expired || data?.chat.canSend === false) && (
        <p role="status" className="rounded-lg bg-stone-100 px-3 py-2 text-xs text-stone-700">
          This chat is closed. Messages are kept for 90 days.
        </p>
      )}

      {isLoading ? (
        <LoadingSkeleton rows={2} />
      ) : count === 0 ? (
        <p className="text-sm text-stone-500">No messages yet. Use the chat to coordinate the pickup.</p>
      ) : (
        <ol ref={listRef} aria-label="Messages" aria-live="polite" className="max-h-80 space-y-2 overflow-y-auto pr-1">
          {data!.items.map((message) => (
            <li key={message.id} className={cn('flex', message.mine ? 'justify-end' : 'justify-start')}>
              <div
                className={cn(
                  'max-w-[80%] rounded-2xl px-3 py-2 text-sm',
                  message.mine ? 'bg-emerald-600 text-white' : 'bg-stone-100 text-stone-900',
                )}
              >
                {!message.mine && <p className="text-xs font-medium text-stone-600">{nameOf(message.senderId)}</p>}
                <p className="whitespace-pre-wrap break-words">{message.text}</p>
                <p className={cn('mt-0.5 text-[10px]', message.mine ? 'text-emerald-100' : 'text-stone-500')}>
                  {formatLocalDateTime(message.sentAt, locale)}
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}

      {canSend && !expired && (
        <form method="post" onSubmit={(e) => void submit(e)} aria-label="Send a message" className="flex items-end gap-2">
          <label htmlFor="chat-message" className="sr-only">
            Message
          </label>
          <textarea
            id="chat-message"
            rows={1}
            maxLength={MAX_MESSAGE_LENGTH}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void submit(e);
              }
            }}
            placeholder="Write a message"
            className="min-h-10 flex-1 resize-none rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
          <Button type="submit" disabled={send.isPending || !text.trim()} aria-label="Send message">
            <Send className="h-4 w-4" aria-hidden="true" />
          </Button>
        </form>
      )}
      <FormAlert variant="error" message={errorMsg} />
    </section>
  );
}
