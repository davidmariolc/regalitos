import type { Metadata } from "next";
import { headers } from "next/headers";
import Image from "next/image";
import { notFound } from "next/navigation";
import { cache } from "react";
import { sharedGallery, sharedMetadata } from "@/features/lists/data/share";
import { sharedPath } from "@/features/lists/domain/share";
import { ListPreview } from "@/features/lists/ui/list-preview";
import { SharedGallery } from "@/features/lists/ui/shared-gallery";
import { getPathname } from "@/i18n/navigation";

interface Props {
  params: Promise<{ token: string; locale: string }>;
}

const readMetadata = cache(sharedMetadata);
const unfurlers =
  /WhatsApp|facebookexternalhit|meta-externalagent|Twitterbot|Slackbot|Discordbot|LinkedInBot|TelegramBot|SkypeUriPreview|Google-InspectionTool|meta-externalfetcher/iu;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const list = await readMetadata(token);
  const robots = { index: false, follow: false };
  if (!list) {
    return { robots };
  }
  const title = `${list.name} | Regalitos`;
  const cover = `/share-covers/${list.cover === "none" ? "present" : list.cover}.png`;
  const site = process.env.SITE_URL;
  const image = site ? new URL(cover, site).href : cover;
  return {
    robots,
    title,
    openGraph: {
      title,
      siteName: "Regalitos",
      images: [{ url: image, width: 600, height: 350 }],
    },
    twitter: { card: "summary_large_image", title, images: [image] },
  };
}

export default async function SharedGiftList({ params }: Props) {
  const { token, locale } = await params;
  if (unfurlers.test((await headers()).get("user-agent") ?? "")) {
    const preview = await readMetadata(token);
    if (!preview) {
      notFound();
    }
    return (
      <div className="mx-auto grid max-w-lg justify-items-center gap-3 text-center">
        <Image
          alt=""
          height={350}
          src={`/share-covers/${preview.cover === "none" ? "present" : preview.cover}.png`}
          width={600}
        />
        <h1 className="text-3xl font-black">{preview.name}</h1>
      </div>
    );
  }

  const list = await sharedGallery(token);
  if (!list) {
    notFound();
  }
  return (
    <div className="mx-auto max-w-5xl">
      <div className="border-border overflow-hidden rounded-3xl border bg-white">
        <ListPreview list={list} primary />
      </div>
      <SharedGallery
        list={list}
        path={getPathname({ href: sharedPath(token), locale })}
        token={token}
      />
    </div>
  );
}
