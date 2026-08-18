"use client";

import type { ReactNode } from "react";
import { FeedbackProvider } from "@/components/feedback/feedback-provider";

export default function AppProviders({ children }: { children: ReactNode }) {
  return <FeedbackProvider>{children}</FeedbackProvider>;
}
