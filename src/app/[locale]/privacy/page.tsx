import { getTranslations } from "next-intl/server";

const sections = [
  "account",
  "lists",
  "reservations",
  "service",
  "control",
] as const;
const contact = "davidmariolc.dev@gmail.com";

export async function generateMetadata() {
  const t = await getTranslations("Privacy");
  return { title: `${t("title")} | Regalitos` };
}

export default async function PrivacyPage() {
  const t = await getTranslations("Privacy");

  return (
    <article className="border-border mx-auto max-w-prose rounded-3xl border bg-white p-6 sm:p-10">
      <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
        {t("title")}
      </h1>
      <p className="mt-4">{t("intro")}</p>
      {sections.map((section) => (
        <section className="mt-7" key={section}>
          <h2 className="text-xl font-extrabold">{t(`${section}.title`)}</h2>
          <p className="mt-2">{t(`${section}.body`)}</p>
        </section>
      ))}
      <p className="mt-3">
        {t.rich("contact", {
          email: (text) => (
            <a
              className="text-primary-hover font-bold underline underline-offset-4"
              href={`mailto:${contact}`}
            >
              {text}
            </a>
          ),
          address: contact,
        })}
      </p>
    </article>
  );
}
