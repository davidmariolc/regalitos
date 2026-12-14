import { notFound } from "next/navigation";
import { ReservationEmailLink } from "@/features/reservations/ui/reservation-email-link";

export const metadata = { robots: { index: false, follow: false } };

export default async function ReservationEmailPage({
  params,
}: {
  params: Promise<{ purpose: string }>;
}) {
  const { purpose } = await params;
  if (purpose !== "confirm" && purpose !== "manage") {
    notFound();
  }
  return (
    <section className="border-border mx-auto grid max-w-lg gap-4 rounded-3xl border bg-white p-6 shadow-sm sm:p-8">
      <ReservationEmailLink purpose={purpose} />
    </section>
  );
}
