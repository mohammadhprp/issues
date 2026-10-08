"use client";

import * as React from "react";

import { ErrorState } from "@/components/common/error-state";
import { Section } from "@/components/common/section";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

import { useNotificationPreferences, useUpdateNotificationPreference } from "../hooks";
import { NOTIFICATION_EVENTS, notificationEventMeta } from "../lib/notification-events";
import type { NotificationPreference } from "../types";

function PreferenceRow({
  preference,
  pending,
  onChange,
}: {
  preference: NotificationPreference;
  pending: boolean;
  onChange: (patch: { in_app?: boolean; email?: boolean }) => void;
}) {
  const meta = notificationEventMeta(preference.event_type);
  const Icon = meta.icon;
  return (
    <div className="flex items-center gap-3 px-4 py-2.5">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted/60 text-muted-foreground">
        <Icon className="size-3.5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-foreground">{meta.label}</p>
        {meta.description ? (
          <p className="truncate text-2xs text-muted-foreground">{meta.description}</p>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-6">
        <Checkbox
          checked={preference.in_app}
          disabled={pending}
          aria-label={`${meta.label}: in-app`}
          onCheckedChange={(value) => onChange({ in_app: Boolean(value) })}
        />
        <Checkbox
          checked={preference.email}
          disabled={pending}
          aria-label={`${meta.label}: email`}
          onCheckedChange={(value) => onChange({ email: Boolean(value) })}
        />
      </div>
    </div>
  );
}

export interface NotificationPreferencesProps {
  className?: string;
  /** Render inside an existing page header instead of a titled Section. */
  embedded?: boolean;
}

/** Per-event in-app/email preference matrix (spec §16). */
export function NotificationPreferences({
  className,
  embedded = false,
}: NotificationPreferencesProps) {
  const query = useNotificationPreferences();
  const update = useUpdateNotificationPreference();

  const byType = React.useMemo(() => {
    const map = new Map<string, NotificationPreference>();
    for (const pref of query.data ?? []) map.set(pref.event_type, pref);
    return map;
  }, [query.data]);

  const known = NOTIFICATION_EVENTS.map((event) => {
    const pref = byType.get(event.eventType);
    return pref ?? { event_type: event.eventType, in_app: true, email: false };
  });

  const body = (
    <>
      {query.isPending ? (
        <div className="space-y-2 p-4" aria-busy="true">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-9 w-full" />
          ))}
        </div>
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} compact />
      ) : (
        <div>
          <div className="flex items-center justify-end gap-6 border-b border-border px-4 py-1.5 text-2xs font-medium uppercase tracking-wide text-muted-foreground">
            <span className="w-4 text-center">In-app</span>
            <span className="w-4 text-center">Email</span>
          </div>
          <div className="divide-y divide-border">
            {known.map((preference) => (
              <PreferenceRow
                key={preference.event_type}
                preference={preference}
                pending={
                  update.isPending &&
                  update.variables?.event_type === preference.event_type
                }
                onChange={(patch) =>
                  update.mutate({ event_type: preference.event_type, ...patch })
                }
              />
            ))}
          </div>
        </div>
      )}
    </>
  );

  if (embedded) {
    return <div className={cn("rounded-lg border border-border bg-card", className)}>{body}</div>;
  }

  return (
    <Section
      title="Notification preferences"
      description="Choose how you're notified for each event."
      flush
      className={className}
    >
      {body}
    </Section>
  );
}
