import type { ComponentProps } from "react";
import { cn } from "@/shared/lib/utils";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "border-input placeholder:text-muted-foreground aria-invalid:border-destructive h-12 w-full min-w-0 rounded-xl border bg-transparent px-3 text-base shadow-xs disabled:cursor-not-allowed disabled:opacity-60",
        className
      )}
      data-slot="input"
      {...props}
    />
  );
}
