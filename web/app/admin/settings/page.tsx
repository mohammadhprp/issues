import type { Metadata } from "next";

import { AdminSettingsPanel } from "@/features/admin/components/admin-settings";

export const metadata: Metadata = { title: "Settings" };

export default function AdminSettingsPage() {
  return <AdminSettingsPanel />;
}
