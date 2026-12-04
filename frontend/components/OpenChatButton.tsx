"use client";

import type { ReactNode } from "react";

export default function OpenChatButton({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new CustomEvent("bcs:open-chat"))}
      className={className}
    >
      {children}
    </button>
  );
}
