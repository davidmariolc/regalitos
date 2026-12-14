import { notFound } from "next/navigation";
import { getPersonalReservation } from "@/features/reservations/data/reservations";
import { reservationCode } from "@/features/reservations/domain";
import {
  ConfirmReservation,
  ManageReservation,
} from "@/features/reservations/ui/personal-reservation";

export const metadata = { robots: { index: false, follow: false } };

export default async function ReservationPage({
  params,
}: {
  params: Promise<{ purpose: string; code: string }>;
}) {
  const { purpose, code } = await params;
  if (!reservationCode.safeParse(code).success) {
    notFound();
  }

  let content: React.ReactNode;
  if (purpose === "confirm") {
    content = <ConfirmReservation code={code} />;
  } else if (purpose === "manage") {
    const reservation = await getPersonalReservation(code);
    if (!reservation) {
      notFound();
    }
    content = <ManageReservation code={code} reservation={reservation} />;
  } else {
    notFound();
  }

  return (
    <section className="border-border mx-auto grid max-w-lg gap-4 rounded-3xl border bg-white p-6 shadow-sm sm:p-8">
      {content}
    </section>
  );
}
