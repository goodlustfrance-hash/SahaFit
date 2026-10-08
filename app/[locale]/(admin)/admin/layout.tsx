import { redirect } from "next/navigation";
import { UserRole } from "@prisma/client";

import type { ReactNode } from "react";

import { AdminSidebar } from "@/features/admin/layout/admin-sidebar/ui/admin-sidebar";
import { AdminHeader } from "@/features/admin/layout/admin-sidebar/ui/admin-header";
import { serverRequiredUser } from "@/entities/user/model/get-server-session-user";

interface AdminLayoutProps {
  params: Promise<{ locale: string }>;
  children: ReactNode;
}

export default async function AdminLayout({ children }: AdminLayoutProps) {
  const user = await serverRequiredUser();

  if (user.role !== UserRole.admin) {
    redirect("/");
  }

  return (
    // The root layout puts the store app's status bar inset above (0 in a browser)
    <div className="flex min-h-[calc(100vh-env(safe-area-inset-top))] bg-gray-50 dark:bg-gray-900">
      {/* Sidebar */}
      <AdminSidebar />

      {/* Main content */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Header */}
        <AdminHeader user={user} />

        {/* Page content */}
        <main className="min-w-0 flex-1 overflow-y-auto bg-white p-4 sm:p-6 dark:bg-gray-800">
          <div className="mx-auto max-w-7xl w-full">{children}</div>
        </main>
      </div>
    </div>
  );
}
