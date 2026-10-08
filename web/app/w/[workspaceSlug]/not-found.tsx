import { SearchX } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

/** Rendered inside the workspace shell for missing workspace-scoped routes. */
export default function WorkspaceNotFound() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="w-full max-w-md">
        <EmptyState
          icon={SearchX}
          title="We couldn't find that page"
          description="It may have been moved or deleted, or you may not have access."
          action={
            <Button variant="outline" asChild>
              <Link href="/w">Back to workspaces</Link>
            </Button>
          }
        />
      </div>
    </div>
  );
}
