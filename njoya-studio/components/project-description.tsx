import type { NjoyaCarouselItem } from "@/lib/njoya-carousel-types";

import { ChevronDown, Plus } from "lucide-react";
import { useState } from "react";

export default function ProjectDescription({
  item,
  popup = false,
}: {
  item: NjoyaCarouselItem;
  popup?: boolean;
}) {
  const credits = item.metadata.filter(
    (credit) => credit.label !== "Client / publication",
  );
  const Title = popup ? "h2" : "h1";
  // Only popups mount on demand. Leave the gallery within reach on phones
  // and preserve the visitor's choice if the device rotates.
  const [initiallyOpen] = useState(
    () =>
      popup &&
      (!item.gallery?.length ||
        window.matchMedia("(min-width: 768px)").matches),
  );

  return (
    <div className="viewer-description">
      <p className="eyebrow">
        {item.category}
        {item.year && (
          <>
            <span> · </span>
            {item.year}
          </>
        )}
      </p>
      <Title>{item.title}</Title>
      {item.shootSettingLabel && (
        <p className="viewer-setting">{item.shootSettingLabel}</p>
      )}
      {item.metadata.length > 0 && (
        <details open={initiallyOpen}>
          <summary>
            Project credits{" "}
            {!popup && <small>{String(credits.length).padStart(2, "0")}</small>}
            {popup ? <ChevronDown size={18} /> : <Plus size={18} />}
          </summary>
          <dl>
            {item.metadata.map(({ label, value }, i) => (
              <div key={i}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </div>
  );
}
