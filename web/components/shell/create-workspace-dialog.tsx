"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import * as React from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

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
import { toast } from "@/components/ui/toast";
import { WORKSPACE_CREATION_DISABLED_REASON } from "@/features/admin/lib/gating";
import { createWorkspace } from "@/lib/api/workspaces";
import { ApiError } from "@/lib/api/client";
import { useCanCreateWorkspace } from "@/lib/hooks/use-auth-config";
import { queryKeys } from "@/lib/query/keys";

const schema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and dashes")
    .max(60)
    .optional()
    .or(z.literal("")),
});

type FormValues = z.infer<typeof schema>;

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export interface CreateWorkspaceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateWorkspaceDialog({ open, onOpenChange }: CreateWorkspaceDialogProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const canCreate = useCanCreateWorkspace();

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", slug: "" },
  });

  const mutation = useMutation({
    mutationFn: (values: FormValues) =>
      createWorkspace({
        name: values.name,
        slug: values.slug ? values.slug : undefined,
      }),
    onSuccess: async (workspace) => {
      toast.success(`Workspace “${workspace.name}” created`);
      onOpenChange(false);
      form.reset();
      await queryClient.invalidateQueries({ queryKey: queryKeys.session });
      router.push(`/w/${workspace.slug}`);
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : "Could not create workspace",
      );
    },
  });

  if (!canCreate) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Workspace creation is disabled</DialogTitle>
            <DialogDescription>{WORKSPACE_CREATION_DISABLED_REASON}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Create a workspace</DialogTitle>
          <DialogDescription>
            Workspaces group projects, teams and members.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
        >
          <div className="space-y-1.5">
            <Label htmlFor="workspace-name">Name</Label>
            <Input
              id="workspace-name"
              placeholder="Acme Software"
              autoFocus
              aria-invalid={Boolean(form.formState.errors.name)}
              {...form.register("name", {
                onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
                  if (!form.getValues("slug")) {
                    form.setValue("slug", slugify(event.target.value));
                  }
                },
              })}
            />
            {form.formState.errors.name ? (
              <p className="text-xs text-destructive">
                {form.formState.errors.name.message}
              </p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="workspace-slug">URL slug</Label>
            <Input
              id="workspace-slug"
              placeholder="acme-software"
              aria-invalid={Boolean(form.formState.errors.slug)}
              {...form.register("slug")}
            />
            {form.formState.errors.slug ? (
              <p className="text-xs text-destructive">
                {form.formState.errors.slug.message}
              </p>
            ) : (
              <p className="text-2xs text-muted-foreground">
                Used in URLs. Leave blank to generate automatically.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Creating…" : "Create workspace"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
