"use client";

import { UserRound } from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { avatarColor, cn, initials } from "@/lib/utils";
import type { User, UserSummary } from "@/types";

type AvatarUser = Pick<User, "id" | "name" | "avatar_url"> &
  Partial<Pick<User, "email">>;
type UserLike = AvatarUser | UserSummary | null | undefined;

const sizeClasses = {
  xs: "size-5 text-[9px]",
  sm: "size-6 text-[10px]",
  md: "size-7 text-xs",
  lg: "size-9 text-sm",
} as const;

export interface UserAvatarProps {
  user: UserLike;
  size?: keyof typeof sizeClasses;
  showTooltip?: boolean;
  className?: string;
  /** Rendered when `user` is null — e.g. "Unassigned". */
  fallbackLabel?: string;
}

/** Domain avatar: initials fallback with a deterministic tint + tooltip. */
function UserAvatar({
  user,
  size = "md",
  showTooltip = true,
  className,
  fallbackLabel = "Unassigned",
}: UserAvatarProps) {
  if (!user) {
    const empty = (
      <span
        className={cn(
          "inline-flex items-center justify-center rounded-full border border-dashed border-border text-muted-foreground",
          sizeClasses[size],
          className,
        )}
        role="img"
        aria-label={fallbackLabel}
      >
        <UserRound className="size-[55%]" />
      </span>
    );
    if (!showTooltip) return empty;
    return (
      <Tooltip>
        <TooltipTrigger asChild>{empty}</TooltipTrigger>
        <TooltipContent>{fallbackLabel}</TooltipContent>
      </Tooltip>
    );
  }

  const avatar = (
    <Avatar className={cn(sizeClasses[size], className)}>
      {user.avatar_url ? <AvatarImage src={user.avatar_url} alt={user.name} /> : null}
      <AvatarFallback
        style={{ backgroundColor: avatarColor(user.id), color: "white" }}
        className="font-semibold"
      >
        {initials(user.name)}
      </AvatarFallback>
    </Avatar>
  );

  if (!showTooltip) return avatar;

  const email = "email" in user ? user.email : undefined;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{avatar}</TooltipTrigger>
      <TooltipContent>
        <span className="block">{user.name}</span>
        {email ? (
          <span className="block text-muted-foreground">{email}</span>
        ) : null}
      </TooltipContent>
    </Tooltip>
  );
}

export { UserAvatar };
