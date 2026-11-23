import type { ReactNode } from "react";

import { LecturerPortalShell } from "@/components/features/lecturer-portal-shell";
import { ClientMessages } from "@/lib/client-messages";

export default function LecturerLayout({ children }: { children: ReactNode }) {
  return <ClientMessages namespaces={["lecturer", "student.timetable", "staffPassword"]}><LecturerPortalShell>{children}</LecturerPortalShell></ClientMessages>;
}
