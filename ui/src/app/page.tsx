import { Suspense } from "react";
import { Workspace } from "@/components/layout/Workspace";
import { DEFAULT_CLIENT_ID } from "@/lib/api";
import { parseMockMode } from "@/lib/mock-mode";

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={null}>
      <HomeContent searchParams={searchParams} />
    </Suspense>
  );
}

/** searchParams читаем внутри Suspense, иначе страница не собирается. */
async function HomeContent({
  searchParams,
}: {
  searchParams: PageProps<"/">["searchParams"];
}) {
  const params = await searchParams;
  return <Workspace clientId={DEFAULT_CLIENT_ID} mockMode={parseMockMode(params.mock)} />;
}
