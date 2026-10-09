"use client";

import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { Section } from "@/components/common/section";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

import { useAdminSettings, useUpdateAdminSettings } from "../hooks";
import type { AdminSettings } from "../types";

function SettingSwitch({
  id,
  checked,
  disabled,
  onCheckedChange,
}: {
  id: string;
  checked: boolean;
  disabled?: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      id={id}
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        "disabled:cursor-not-allowed disabled:opacity-50",
        checked ? "bg-primary" : "bg-input",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "pointer-events-none block size-4 rounded-full bg-background shadow-sm transition-transform",
          checked ? "translate-x-[18px]" : "translate-x-0.5",
        )}
      />
    </button>
  );
}

const SETTING_ROWS: {
  key: keyof AdminSettings;
  id: string;
  label: string;
  description: string;
}[] = [
  {
    key: "registration_enabled",
    id: "setting-registration",
    label: "Allow new user registration",
    description:
      "When off, people can only sign in. The register page and link are hidden.",
  },
  {
    key: "workspace_creation_enabled",
    id: "setting-workspace-creation",
    label: "Allow users to create workspaces",
    description:
      "When off, members can only join workspaces by invitation. Super admins can always create workspaces.",
  },
];

export function AdminSettingsPanel() {
  const settings = useAdminSettings();
  const update = useUpdateAdminSettings();

  if (settings.isError) {
    return (
      <div className="mx-auto w-full max-w-[1100px] p-4 md:p-6">
        <ErrorState error={settings.error} onRetry={() => void settings.refetch()} />
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-5 p-4 md:p-6">
      <PageHeader
        title="Settings"
        description="Instance-wide switches. Changes apply immediately."
      />

      <Section
        title="Access"
        description={update.isPending ? "Saving…" : "Applies to every workspace on this instance."}
        flush
      >
        {settings.isPending || !settings.data ? (
          <div className="space-y-4 p-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {SETTING_ROWS.map((row) => (
              <li key={row.key} className="flex items-center justify-between gap-4 px-4 py-3">
                <Label htmlFor={row.id} className="flex min-w-0 flex-col items-start gap-0.5">
                  <span className="text-sm font-medium text-foreground">{row.label}</span>
                  <span className="text-xs font-normal text-muted-foreground">
                    {row.description}
                  </span>
                </Label>
                <SettingSwitch
                  id={row.id}
                  checked={settings.data[row.key]}
                  disabled={update.isPending}
                  onCheckedChange={(checked) => update.mutate({ [row.key]: checked })}
                />
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
