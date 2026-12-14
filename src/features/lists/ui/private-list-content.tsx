"use client";

import type { ReactNode } from "react";
import { useEffect, useRef } from "react";

export function PrivateListContent({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const content = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function hide(event: PageTransitionEvent) {
      if (event.persisted && content.current) {
        content.current.hidden = true;
      }
    }
    function revalidate(event: PageTransitionEvent) {
      if (event.persisted) {
        window.location.reload();
      }
    }
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", revalidate);
    return () => {
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", revalidate);
    };
  }, []);

  return (
    <div className={className} ref={content}>
      {children}
    </div>
  );
}
