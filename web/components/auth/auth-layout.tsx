import { Check } from "lucide-react";
import Link from "next/link";
import * as React from "react";

const HIGHLIGHTS = [
  "Boards, backlog and sprints built for software teams",
  "Issues, epics, labels and GitHub/GitLab links",
  "Fast, keyboard-first and self-hosted",
];

export interface AuthLayoutProps {
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

/**
 * Centered auth layout (spec §7.1) with an unobtrusive product panel on large
 * screens. Keeps focus on the form at every breakpoint.
 */
function AuthLayout({ title, description, children, footer }: AuthLayoutProps) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="hidden flex-col justify-between border-r border-border bg-sidebar p-10 lg:flex">
        <Link href="/" className="flex items-center gap-2">
          <span className="flex size-8 items-center justify-center rounded-md bg-primary text-sm font-bold text-primary-foreground">
            I
          </span>
          <span className="text-base font-semibold tracking-tight">Issues</span>
        </Link>
        <div className="space-y-6">
          <h2 className="max-w-sm text-2xl font-semibold leading-tight tracking-tight text-foreground">
            The Agile workspace your team will actually enjoy using.
          </h2>
          <ul className="space-y-2.5">
            {HIGHLIGHTS.map((item) => (
              <li key={item} className="flex items-start gap-2 text-sm text-muted-foreground">
                <Check className="mt-0.5 size-4 shrink-0 text-success" />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-2xs text-muted-foreground">
          Self-hosted with Docker Compose · Your data stays yours
        </p>
      </aside>

      <main className="flex items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2 lg:hidden">
            <span className="flex size-8 items-center justify-center rounded-md bg-primary text-sm font-bold text-primary-foreground">
              I
            </span>
            <span className="text-base font-semibold tracking-tight">Issues</span>
          </div>
          <div className="mb-6 space-y-1.5">
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              {title}
            </h1>
            {description ? (
              <p className="text-sm text-muted-foreground">{description}</p>
            ) : null}
          </div>
          {children}
          {footer ? <div className="mt-6 text-sm text-muted-foreground">{footer}</div> : null}
        </div>
      </main>
    </div>
  );
}

export { AuthLayout };
