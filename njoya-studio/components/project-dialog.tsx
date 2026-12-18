"use client";

import type { NjoyaClickPayload } from "@/lib/njoya-carousel-types";

import {
  StudioDialog,
  StudioDialogPanel,
  useStudioDialog,
} from "./ui/studio-dialog";
import WorkDetail from "./work-detail";

function ProjectPanel({
  item,
  backLabel,
}: {
  item: NjoyaClickPayload["item"];
  backLabel: string;
}) {
  const { close } = useStudioDialog();

  return (
    <WorkDetail backLabel={backLabel} item={item} onBack={() => close()} />
  );
}

export default function ProjectDialog({
  clickPayload,
  backLabel,
  onClose,
}: {
  clickPayload: NjoyaClickPayload | null;
  backLabel: string;
  onClose: () => void;
}) {
  if (!clickPayload) return null;
  const { item, imgEl, instant } = clickPayload;
  const first = item.gallery?.[0];
  const matchesCover =
    !first || (first.type !== "video" && first.src === item.cover?.src);

  return (
    <StudioDialog
      key={item.id}
      aria-label={item.title}
      className="project-dialog"
      instant={instant}
      source={matchesCover ? { image: imgEl, instant } : undefined}
      onClose={onClose}
    >
      <StudioDialogPanel className="viewer-panel">
        <ProjectPanel backLabel={backLabel} item={item} />
      </StudioDialogPanel>
    </StudioDialog>
  );
}
