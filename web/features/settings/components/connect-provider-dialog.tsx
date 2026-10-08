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

  const [baseUrl, setBaseUrl] = React.useState("https://gitlab.com");
  const [accessToken, setAccessToken] = React.useState("");

  const isGitHub = provider === "github";
  const Icon = isGitHub ? GitPullRequest : GitMerge;

  function submit() {
    if (!provider) return;
    connect.mutate(
      {
        provider,
        baseUrl: isGitHub ? undefined : baseUrl.trim() || undefined,
        accessToken: accessToken.trim() || undefined,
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
              ? "Link GitHub so pull requests can be matched to issues by key."
              : "Link a GitLab instance so merge requests can be matched to issues by key."}
          </DialogDescription>
        </DialogHeader>

        {isGitHub ? (
          <div className="space-y-1.5">
            <Label htmlFor="github-token">Personal access token</Label>
            <Input
              id="github-token"
              type="password"
              value={accessToken}
              autoComplete="new-password"
              onChange={(event) => setAccessToken(event.target.value)}
            />
            <p className="text-2xs text-muted-foreground">
              Stored encrypted. Fine-grained tokens need Metadata (read) and Webhooks
              (read and write); classic tokens need the <code>repo</code> and{" "}
              <code>admin:repo_hook</code> scopes. Admin access to a repository is
              required to link it.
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
          <Button
            disabled={connect.isPending || (isGitHub && !accessToken.trim())}
            onClick={submit}
          >
            {connect.isPending ? "Connecting…" : "Connect"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
