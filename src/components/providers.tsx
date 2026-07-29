"use client";

import type { ReactNode } from "react";
import { ConfirmProvider } from "@/components/ui/confirm-dialog";
import { TRPCReactProvider } from "@/trpc/client";

/** Client-side app providers (tRPC, confirm dialog, etc.) */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <TRPCReactProvider>
      <ConfirmProvider>{children}</ConfirmProvider>
    </TRPCReactProvider>
  );
}
