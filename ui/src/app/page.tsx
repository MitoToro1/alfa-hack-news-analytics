import { Workspace } from "@/components/layout/Workspace";
import { DEFAULT_CLIENT_ID } from "@/lib/api";

export default function Home() {
  return <Workspace clientId={DEFAULT_CLIENT_ID} />;
}
