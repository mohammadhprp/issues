import { UserAvatar } from "@/components/domain/user-avatar";
import { cn } from "@/lib/utils";
import type { TeamMemberRecord } from "../types";

export interface MemberAvatarStackProps {
  members: TeamMemberRecord[];
  /** Maximum avatars shown before collapsing into a "+N" chip. */
  max?: number;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}

/** Overlapping avatar cluster used by the team rail and overview blocks. */
export function MemberAvatarStack({
  members,
  max = 5,
  size = "md",
  className,
}: MemberAvatarStackProps) {
  const shown = members.slice(0, max);
  const extra = members.length - shown.length;

  return (
    <div className={cn("flex items-center", className)}>
      <div className="flex items-center -space-x-1.5">
        {shown.map((member) => (
          <UserAvatar
            key={member.id}
            user={member}
            size={size}
            className="ring-2 ring-background"
          />
        ))}
      </div>
      {extra > 0 ? (
        <span className="ml-2 text-xs tabular-nums text-muted-foreground">
          +{extra}
        </span>
      ) : null}
    </div>
  );
}
