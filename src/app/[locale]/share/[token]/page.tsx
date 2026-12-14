import type { Metadata } from "next";
import { headers } from "next/headers";
import Image from "next/image";
import { notFound } from "next/navigation";
import { cache } from "react";
import { sharedGallery, sharedMetadata } from "@/features/lists/data/share";
import type { ListDetails } from "@/features/lists/domain/list";
import { sharedPath } from "@/features/lists/domain/share";
import { ListPreview } from "@/features/lists/ui/list-preview";
import { SharedGallery } from "@/features/lists/ui/shared-gallery";
import { reservationRealtime } from "@/features/reservations/data/reservations";
import { getPathname } from "@/i18n/navigation";

interface Props {
  params: Promise<{ token: string; locale: string }>;
}

const readMetadata = cache(sharedMetadata);
const previewAgents =
  /WhatsApp|facebookexternalhit|facebookcatalog|Facebot|meta-external|bot\b|crawler|spider|SkypeUriPreview|vkShare|quora link preview|tumblr|Pinterest|Google-InspectionTool/iu;

const browserAgent = /^Mozilla\/5\.0 \(/u;

function previewCover(cover: ListDetails["cover"]) {
  return `/share-covers/${cover === "none" ? "present" : cover}.png`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const list = await readMetadata(token);
  const robots = { index: false, follow: false };
  if (!list) {
    return { robots };
  }
  const title = `${list.name} | Regalitos`;
  const cover = previewCover(list.cover);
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
  const request = await headers();
  const agent = request.get("user-agent") ?? "";
  const navigation =
    request.get("sec-fetch-mode") === "navigate" || request.has("rsc");
  if (
    !(navigation || (browserAgent.test(agent) && !previewAgents.test(agent)))
  ) {
    const preview = await readMetadata(token);
    if (!preview) {
      notFound();
    }
    return (
      <div className="mx-auto grid max-w-lg justify-items-center gap-3 text-center">
        <Image
          alt=""
          height={350}
          src={previewCover(preview.cover)}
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
    <div className="mx-auto max-w-5xl" id="shared-list-content">
      <div className="border-border overflow-hidden rounded-3xl border bg-white">
        <ListPreview list={list} primary />
      </div>
      <SharedGallery
        list={list}
        path={getPathname({ href: sharedPath(token), locale })}
        realtime={reservationRealtime()}
        token={token}
      />
    </div>
  );
}
