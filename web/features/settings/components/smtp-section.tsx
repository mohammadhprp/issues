"use client";

import { Mail, Send, ShieldCheck } from "lucide-react";
import * as React from "react";

import { ErrorState } from "@/components/common/error-state";
import { Section } from "@/components/common/section";
import { useSession } from "@/components/providers/session-provider";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

import { useSmtp, useTestSmtp, useUpdateSmtp } from "../hooks";
import { isWorkspaceAdmin } from "../lib/roles";
import type { SmtpSettings } from "../types";

const TLS_OPTIONS = [
  { value: "none", label: "None" },
  { value: "starttls", label: "STARTTLS" },
  { value: "tls", label: "TLS / SSL" },
];

function SmtpForm({ settings }: { settings: SmtpSettings }) {
  const { workspace } = useWorkspace();
  const update = useUpdateSmtp(workspace.id);

  const [host, setHost] = React.useState(settings.host);
  const [port, setPort] = React.useState(String(settings.port || 587));
  const [username, setUsername] = React.useState(settings.username);
  const [password, setPassword] = React.useState("");
  const [fromEmail, setFromEmail] = React.useState(settings.from_email);
  const [fromName, setFromName] = React.useState(settings.from_name);
  const [replyTo, setReplyTo] = React.useState(settings.reply_to);
  const [tls, setTls] = React.useState(settings.tls || "starttls");

  const portNumber = Number.parseInt(port, 10);
  const portValid = Number.isInteger(portNumber) && portNumber > 0 && portNumber <= 65535;
  const hostValid = host.trim().length > 0;
  const fromValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fromEmail.trim());

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="space-y-1.5">
        <Label htmlFor="smtp-host">Host</Label>
        <Input
          id="smtp-host"
          value={host}
          placeholder="smtp.example.com"
          aria-invalid={!hostValid}
          onChange={(event) => setHost(event.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="smtp-port">Port</Label>
        <Input
          id="smtp-port"
          value={port}
          inputMode="numeric"
          aria-invalid={!portValid}
          onChange={(event) => setPort(event.target.value.replace(/[^0-9]/g, ""))}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="smtp-username">Username</Label>
        <Input
          id="smtp-username"
          value={username}
          autoComplete="off"
          onChange={(event) => setUsername(event.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="smtp-password">Password</Label>
        <Input
          id="smtp-password"
          type="password"
          value={password}
          autoComplete="new-password"
          placeholder={settings.configured ? "Leave blank to keep current" : ""}
          onChange={(event) => setPassword(event.target.value)}
        />
        <p className="text-2xs text-muted-foreground">
          Stored encrypted. It is never returned by the API.
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="smtp-from-email">From address</Label>
        <Input
          id="smtp-from-email"
          type="email"
          value={fromEmail}
          placeholder="notifications@example.com"
          aria-invalid={!fromValid}
          onChange={(event) => setFromEmail(event.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="smtp-from-name">From name</Label>
        <Input
          id="smtp-from-name"
          value={fromName}
          placeholder="Issues"
          onChange={(event) => setFromName(event.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="smtp-reply-to">Reply-to</Label>
        <Input
          id="smtp-reply-to"
          value={replyTo}
          placeholder="support@example.com"
          onChange={(event) => setReplyTo(event.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="smtp-tls">TLS mode</Label>
        <Select value={tls} onValueChange={setTls}>
          <SelectTrigger id="smtp-tls">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TLS_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex items-center justify-end gap-2 md:col-span-2">
        <Button
          disabled={!hostValid || !portValid || !fromValid || update.isPending}
          onClick={() =>
            update.mutate({
              host: host.trim(),
              port: portNumber,
              username: username.trim(),
              password: password ? password : undefined,
              from_email: fromEmail.trim(),
              from_name: fromName.trim(),
              reply_to: replyTo.trim(),
              tls,
            })
          }
        >
          {update.isPending ? "Saving…" : "Save SMTP settings"}
        </Button>
      </div>
    </div>
  );
}

function TestEmailForm() {
  const { workspace } = useWorkspace();
  const { user } = useSession();
  const test = useTestSmtp(workspace.id);
  const [to, setTo] = React.useState(user?.email ?? "");
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to.trim());

  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="min-w-[220px] flex-1 space-y-1.5">
        <Label htmlFor="smtp-test-to">Send a test email to</Label>
        <Input
          id="smtp-test-to"
          type="email"
          value={to}
          aria-invalid={!valid}
          onChange={(event) => setTo(event.target.value)}
        />
      </div>
      <Button
        variant="outline"
        disabled={!valid || test.isPending}
        onClick={() => test.mutate(to.trim())}
      >
        <Send />
        {test.isPending ? "Sending…" : "Send test email"}
      </Button>
    </div>
  );
}

/** Workspace settings → SMTP (admin only, spec §16, §48). */
export function SmtpSection() {
  const { workspace } = useWorkspace();
  const canManage = isWorkspaceAdmin(workspace.role);
  const query = useSmtp(workspace.id, canManage);

  if (!canManage) {
    return (
      <Section title="SMTP" description="Email delivery for notifications.">
        <div className="flex items-center gap-2 rounded-md border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
          <ShieldCheck className="size-4 shrink-0" />
          Only workspace owners and admins can view or change SMTP settings.
        </div>
      </Section>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <Section
        title="SMTP"
        description="Outgoing mail used for notifications and password resets."
        action={
          query.data ? (
            <Badge variant={query.data.configured ? "success" : "muted"}>
              {query.data.configured ? "Configured" : "Not configured"}
            </Badge>
          ) : undefined
        }
      >
        {query.isPending ? (
          <div className="grid gap-4 md:grid-cols-2" aria-busy="true">
            {Array.from({ length: 6 }).map((_, index) => (
              <Skeleton key={index} className="h-9 w-full" />
            ))}
          </div>
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} compact />
        ) : query.data ? (
          <SmtpForm settings={query.data} />
        ) : null}
      </Section>

      <Section
        title="Send test email"
        description="Verify delivery before relying on notifications."
      >
        <TestEmailForm />
      </Section>

      <div className="flex items-start gap-2 rounded-lg border border-border bg-card p-4 text-xs text-muted-foreground">
        <Mail className="mt-0.5 size-4 shrink-0" />
        <p>
          Secrets are never returned by the API after saving. Email is delivered
          asynchronously through the worker, so notifications never block requests.
        </p>
      </div>
    </div>
  );
}
