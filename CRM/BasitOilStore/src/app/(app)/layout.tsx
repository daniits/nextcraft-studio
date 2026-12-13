import { Toaster } from "sonner";
import { Sidebar } from "@/components/sidebar";
import { UiGuard } from "@/components/ui-guard";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />
      <main className="flex-1 overflow-y-auto">{children}</main>
      <Toaster richColors position="top-right" closeButton />
      <UiGuard />
    </div>
  );
}
