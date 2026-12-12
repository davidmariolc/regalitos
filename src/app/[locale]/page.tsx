import { GiftList } from "@/features/gifts/ui/gift-list";

export const metadata = { robots: { index: false, follow: false } };

export default function Home() {
  return <GiftList />;
}
