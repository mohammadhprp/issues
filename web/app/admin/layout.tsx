import type { Metadata } from "next";

import { AdminLayout } from "@/features/admin/components/admin-layout";

export const metadata: Metadata = { title: "Admin console" };

/**
 * Chrome + access gate for every `/admin/*` route. `AdminLayout` redirects
 * signed-out visitors to login and hides the panel from non-super-admins.
 */
export default function AdminSectionLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AdminLayout>{children}</AdminLayout>;
}
