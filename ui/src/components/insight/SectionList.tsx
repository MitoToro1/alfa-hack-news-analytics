import { cleanDisplayText } from "@/utils/display-text";
import type { Section, Source } from "@/types/insight";
import { ClaimBadge } from "./ClaimBadge";
import { SourceRefs } from "./SourceRefs";

interface SectionListProps {
  items: Section[];
  sources: Source[];
}

export function SectionList({ items, sources }: SectionListProps) {
  if (!items || items.length === 0) {
    return <p className="text-sm text-muted-foreground">Нет данных.</p>;
  }
  return (
    <ul className="flex flex-col gap-3 text-sm">
      {items.map((item, i) => (
        <li key={i}>
          <ClaimBadge claimType={item.claim_type} />
          {cleanDisplayText(item.text)}
          <SourceRefs citations={item.citations} sources={sources} />
        </li>
      ))}
    </ul>
  );
}
