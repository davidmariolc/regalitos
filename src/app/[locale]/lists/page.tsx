import { myLists } from "@/features/lists/data/lists";
import { MyLists } from "@/features/lists/ui/my-lists";

export const metadata = { robots: { index: false, follow: false } };

export default async function Lists({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return <MyLists error={error} lists={await myLists()} />;
}
