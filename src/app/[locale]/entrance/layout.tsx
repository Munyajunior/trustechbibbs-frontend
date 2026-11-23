import type { ReactNode } from "react";

import { ClientMessages } from "@/lib/client-messages";

export default function EntranceLayout({ children }: { children: ReactNode }) {
  return <ClientMessages namespaces={["entrance"]}>{children}</ClientMessages>;
}
