import { ArrowRight, ClipboardList, Gift, Send } from "lucide-react";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { GiftList } from "@/features/gifts/ui/gift-list";
import { Link } from "@/i18n/navigation";
import { buttonVariants } from "@/shared/ui/button";

export const metadata = { robots: { index: false, follow: false } };

const steps = [
  { key: "make", Icon: ClipboardList, color: "bg-[#ffe2e6]" },
  { key: "share", Icon: Send, color: "bg-[#fae8bd]" },
  { key: "surprise", Icon: Gift, color: "bg-[#d9f2e8]" },
] as const;

const questions = ["account", "surprise", "payment"] as const;

export default async function Home() {
  const t = await getTranslations("Home");
  return (
    <>
      <section className="bg-accent grid items-center overflow-hidden rounded-[2rem] md:grid-cols-[1.15fr_1fr]">
        <div className="px-6 pt-9 pb-2 sm:px-10 sm:pt-12 md:py-14 lg:px-14">
          <h1 className="max-w-[14ch] text-4xl leading-[1.04] font-black tracking-tight sm:text-5xl lg:text-6xl">
            {t("title")}
          </h1>
          <p className="mt-4 max-w-lg text-lg font-semibold sm:text-xl">
            {t("intro")}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link className={buttonVariants()} href="/lists" prefetch={false}>
              {t("create")}
              <ArrowRight aria-hidden className="size-5" />
            </Link>
            <a
              className="text-primary-hover inline-flex min-h-12 items-center rounded-full px-3 font-extrabold underline decoration-2 underline-offset-4 hover:bg-white/60"
              href="#demo"
            >
              {t("try")}
            </a>
          </div>
        </div>
        <Image
          alt=""
          className="mx-auto h-auto w-full max-w-[28rem] md:scale-105"
          height={264}
          loading="eager"
          src="/birthday.svg"
          width={440}
        />
      </section>

      <GiftList />

      <section aria-labelledby="steps" className="mt-14 sm:mt-20">
        <h2
          className="text-3xl font-black tracking-tight sm:text-4xl"
          id="steps"
        >
          {t("steps")}
        </h2>
        <ol aria-labelledby="steps" className="mt-5 grid gap-3 sm:grid-cols-3">
          {steps.map(({ key, Icon, color }) => (
            <li
              className="border-border rounded-3xl border bg-white p-5 sm:p-6"
              key={key}
            >
              <span className={`${color} inline-flex rounded-2xl p-3`}>
                <Icon aria-hidden className="size-6" />
              </span>
              <h3 className="mt-3 text-xl font-black">
                {t(`step.${key}.title`)}
              </h3>
              <p className="text-muted-foreground mt-1 font-semibold">
                {t(`step.${key}.description`)}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section
        aria-labelledby="faq"
        className="border-border mt-14 grid gap-5 rounded-[2rem] border bg-white p-6 sm:mt-20 sm:p-8 md:grid-cols-[1fr_2fr] md:gap-10"
      >
        <h2 className="text-3xl font-black tracking-tight sm:text-4xl" id="faq">
          {t("faq")}
        </h2>
        <div className="divide-border divide-y">
          {questions.map((question) => (
            <details key={question}>
              <summary className="hover:text-primary-hover cursor-pointer rounded-sm py-3 text-lg font-extrabold">
                {t(`questions.${question}.question`)}
              </summary>
              <p className="text-muted-foreground pb-4 font-semibold">
                {t(`questions.${question}.answer`)}
              </p>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}
