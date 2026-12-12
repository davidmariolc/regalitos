import { UserRound } from "lucide-react";
import type { ReactNode } from "react";

export function AccountPanel({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="border-border mx-auto mt-6 max-w-md rounded-[2rem] border bg-white p-6 text-center shadow-[0_4px_12px_#39224606] sm:mt-14 sm:p-9">
      <div className="bg-accent text-primary mx-auto mb-5 grid size-16 place-items-center rounded-full">
        <UserRound aria-hidden="true" className="size-8" />
      </div>
      <h1 className="text-3xl font-black tracking-tight">{title}</h1>
      <div className="mt-4 grid gap-5">{children}</div>
    </section>
  );
}
