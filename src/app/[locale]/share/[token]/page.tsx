import type { Metadata } from "next";
import { headers } from "next/headers";
import Image from "next/image";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { cache } from "react";
import type { z } from "zod";
import { sharedGallery, sharedMetadata } from "@/features/lists/data/share";
import type { ListDetails } from "@/features/lists/domain/list";
import type { previewMetadata } from "@/features/lists/domain/share";
import { sharedPath } from "@/features/lists/domain/share";
import { ListPreview } from "@/features/lists/ui/list-preview";
import { PrivateListContent } from "@/features/lists/ui/private-list-content";
import { SaveListButton } from "@/features/lists/ui/save-list-button";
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

function sharedCover(token: string, image: string, locale: string) {
  return getPathname({ href: `${sharedPath(token)}/cover/${image}`, locale });
}

function socialCover(
  list: z.infer<typeof previewMetadata>,
  token: string,
  locale: string
) {
  return list.cover_image_id
    ? sharedCover(token, list.cover_image_id, locale)
    : previewCover(list.cover);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token, locale } = await params;
  const list = await readMetadata(token);
  const robots = { index: false, follow: false };
  if (!list) {
    return { robots };
  }
  const title = `${list.name} | Regalitos`;
  const cover = socialCover(list, token, locale);
  const site = process.env.SITE_URL;
  const image = site ? new URL(cover, site).href : cover;
  return {
    robots,
    title,
    openGraph: {
      title,
      siteName: "Regalitos",
      images: [
        list.cover_image_id
          ? { url: image }
          : { url: image, width: 600, height: 350 },
      ],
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
          src={socialCover(preview, token, locale)}
          unoptimized={!!preview.cover_image_id}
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
  const t = await getTranslations("SavedLists");
  return (
    <PrivateListContent className="mx-auto max-w-5xl">
      <div className="border-border overflow-hidden rounded-3xl border bg-white">
        <ListPreview
          cover={
            list.cover_image_id
              ? sharedCover(token, list.cover_image_id, locale)
              : undefined
          }
          list={list}
          primary
        />
      </div>
      {!!list.can_save && (
        <div className="mt-4 flex flex-wrap items-start gap-3">
          <SaveListButton saved={list.is_saved} token={token} />
          <a
            className="inline-flex min-h-11 items-center font-bold hover:underline"
            href={getPathname({ href: "/lists/saved", locale })}
          >
            {t("title")}
          </a>
        </div>
      )}
      <SharedGallery
        list={list}
        path={getPathname({ href: sharedPath(token), locale })}
        realtime={reservationRealtime()}
        token={token}
      />
    </PrivateListContent>
  );
}
