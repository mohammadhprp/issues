"use client";

import { GitMerge, GitPullRequest } from "lucide-react";
import * as React from "react";

import { useWorkspace } from "@/components/providers/workspace-provider";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { IntegrationProvider } from "../types";
import { useConnectProvider } from "../hooks";

export interface ConnectProviderDialogProps {
  provider: IntegrationProvider | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Connect a code provider to the workspace (spec §49 step 1). */
export function ConnectProviderDialog({
  provider,
  open,
  onOpenChange,
}: ConnectProviderDialogProps) {
  const { workspace } = useWorkspace();
  const connect = useConnectProvider(workspace.id);

  const [installId, setInstallId] = React.useState("");
  const [baseUrl, setBaseUrl] = React.useState("https://gitlab.com");
  const [accessToken, setAccessToken] = React.useState("");

  const isGitHub = provider === "github";
  const Icon = isGitHub ? GitPullRequest : GitMerge;

  function submit() {
    if (!provider) return;
    connect.mutate(
      {
        provider,
        installId: isGitHub ? installId.trim() || undefined : undefined,
        baseUrl: isGitHub ? undefined : baseUrl.trim() || undefined,
        accessToken: isGitHub ? undefined : accessToken.trim() || undefined,
      },
      { onSuccess: () => onOpenChange(false) },
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Icon className="size-4" />
            Connect {isGitHub ? "GitHub" : "GitLab"}
          </DialogTitle>
          <DialogDescription>
            {isGitHub
              ? "Link a GitHub App installation so pull requests can be matched to issues by key."
              : "Link a GitLab instance so merge requests can be matched to issues by key."}
          </DialogDescription>
        </DialogHeader>

        {isGitHub ? (
          <div className="space-y-1.5">
            <Label htmlFor="github-install-id">Installation ID</Label>
            <Input
              id="github-install-id"
              value={installId}
              placeholder="12345678"
              onChange={(event) => setInstallId(event.target.value)}
            />
            <p className="text-2xs text-muted-foreground">
              Optional. Leave blank to register the workspace connection first and add
              the installation ID later.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="gitlab-base-url">GitLab base URL</Label>
              <Input
                id="gitlab-base-url"
                value={baseUrl}
                placeholder="https://gitlab.com"
                onChange={(event) => setBaseUrl(event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="gitlab-token">Access token</Label>
              <Input
                id="gitlab-token"
                type="password"
                value={accessToken}
                autoComplete="new-password"
                onChange={(event) => setAccessToken(event.target.value)}
              />
              <p className="text-2xs text-muted-foreground">
                Stored encrypted. Without a token the connection stays pending until
                one is supplied.
              </p>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={connect.isPending} onClick={submit}>
            {connect.isPending ? "Connecting…" : "Connect"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
