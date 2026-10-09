"use client";

import { Link2, Plus, X } from "lucide-react";
import * as React from "react";

import { IssueKey } from "@/components/domain/issue-key";
import { StatusBadge } from "@/components/domain/status-badge";
import { TypeIcon } from "@/components/domain/type-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { IssueLink, IssueSummary } from "@/types";

import { SectionEmpty } from "@/components/issues/section-empty";

import { useLinkMutations } from "../hooks";

const RELATIONS: Array<{ value: string; label: string }> = [
  { value: "blocks", label: "blocks" },
  { value: "blocked_by", label: "is blocked by" },
  { value: "relates_to", label: "relates to" },
  { value: "duplicates", label: "duplicates" },
  { value: "duplicated_by", label: "is duplicated by" },
  { value: "parent", label: "is parent of" },
  { value: "child", label: "is a child of" },
];

function relationLabel(relation: string): string {
  return RELATIONS.find((item) => item.value === relation)?.label ?? relation.replace(/_/g, " ");
}

export interface LinkEditorProps {
  issueId: string;
  links: IssueLink[];
  candidates: IssueSummary[];
  disabled?: boolean;
}

/** Add/remove typed relationships between issues (spec §8). */
export function LinkEditor({ issueId, links, candidates, disabled }: LinkEditorProps) {
  const { create, remove } = useLinkMutations(issueId);
  const [open, setOpen] = React.useState(false);
  const [relation, setRelation] = React.useState("relates_to");
  const [query, setQuery] = React.useState("");
  const [selected, setSelected] = React.useState<IssueSummary | null>(null);

  const filtered = React.useMemo(() => {
    const needle = query.trim().toLowerCase();
    const available = candidates.filter(
      (candidate) => !links.some((link) => link.issue.id === candidate.id),
    );
    if (!needle) return available.slice(0, 30);
    return available
      .filter(
        (candidate) =>
          candidate.title.toLowerCase().includes(needle) ||
          candidate.key.toLowerCase().includes(needle),
      )
      .slice(0, 30);
  }, [candidates, links, query]);

  function submit() {
    if (!selected) return;
    create.mutate(
      { linkedIssueId: selected.id, relation },
      {
        onSuccess: () => {
          setSelected(null);
          setQuery("");
          setOpen(false);
        },
      },
    );
  }

  const hasLinks = links.length > 0;
  const addLink = (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs" disabled={disabled}>
          <Plus />
          Add link
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="end">
        <div className="space-y-2 border-b border-border p-3">
          <label className="block text-2xs font-medium uppercase tracking-wide text-muted-foreground">
            Relationship
          </label>
          <SearchableSelect
            value={relation}
            onValueChange={(value) => value && setRelation(value)}
            options={RELATIONS}
            placeholder="Relationship"
            searchPlaceholder="Search relationships…"
            aria-label="Relationship"
            className="h-8"
          />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search issues…"
            aria-label="Search issues to link"
            className="h-8"
          />
        </div>
        <div className="max-h-64 overflow-y-auto p-1">
          {filtered.length === 0 ? (
            <p className="px-2 py-6 text-center text-xs text-muted-foreground">
              No issues available.
            </p>
          ) : (
            filtered.map((candidate) => (
              <button
                key={candidate.id}
                type="button"
                onClick={() => setSelected(candidate)}
                className={cn(
                  "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-accent",
                  selected?.id === candidate.id && "bg-accent",
                )}
              >
                <TypeIcon type={candidate.type} withTooltip={false} />
                <IssueKey issueKey={candidate.key} muted />
                <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                  {candidate.title}
                </span>
              </button>
            ))
          )}
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-border p-2">
          <span className="truncate text-2xs text-muted-foreground">
            {selected ? `${relationLabel(relation)} ${selected.key}` : "Select an issue"}
          </span>
          <Button size="sm" onClick={submit} disabled={!selected || create.isPending}>
            Add
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Link2 className="size-4 text-muted-foreground" aria-hidden />
          <h3 className="text-sm font-semibold text-foreground">Linked issues</h3>
          {hasLinks ? (
            <span className="text-2xs text-muted-foreground">{links.length}</span>
          ) : null}
        </div>
        {hasLinks ? addLink : null}
      </div>

      {!hasLinks ? (
        <SectionEmpty
          icon={Link2}
          message="Link related work to keep context together."
          action={addLink}
        />
      ) : (
        <ul className="divide-y divide-border/70 overflow-hidden rounded-md border border-border">
          {links.map((link) => (
            <li key={link.id} className="group flex items-center gap-2 px-2.5 py-1.5">
              <span className="w-24 shrink-0 truncate text-2xs text-muted-foreground">
                {relationLabel(link.relation)}
              </span>
              <TypeIcon type={link.issue.type} withTooltip={false} />
              <IssueKey issueKey={link.issue.key} muted />
              <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                {link.issue.title}
              </span>
              <StatusBadge status={link.issue.status} showIcon={false} />
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove link to ${link.issue.key}`}
                disabled={disabled}
                onClick={() => remove.mutate(link.id)}
                className="size-6 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
              >
                <X />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
