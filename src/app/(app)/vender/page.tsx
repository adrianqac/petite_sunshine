import { SellScreen } from "@/components/sell-screen";
import { PageHeader } from "@/components/ui";
import { getMessages } from "@/lib/i18n/server";

export default async function VenderPage({ searchParams }: PageProps<"/vender">) {
  const params = await searchParams;
  const codigo = typeof params.codigo === "string" ? params.codigo : undefined;
  const t = (await getMessages()).sell.page;

  return (
    <>
      <PageHeader title={t.title} subtitle={t.subtitle} />
      <SellScreen initialCode={codigo} />
    </>
  );
}
