import type { LucideIcon } from "lucide-react";
import type { MouseEventHandler } from "react";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import styles from "./back-link.module.css";

type Props = {
  label: string;
  className?: string;
} & (
  | { href: string; onClick?: never }
  | { href?: never; onClick: MouseEventHandler<HTMLButtonElement> }
);

export function SlidingAction({
  label,
  className = "",
  href,
  onClick,
  icon: Icon,
  ariaLabel,
  leading = false,
}: Props & {
  icon: LucideIcon;
  ariaLabel?: string;
  leading?: boolean;
}) {
  const body = (
    <span className={styles.clip}>
      <span className={styles.track}>
        <Icon aria-hidden="true" size={19} strokeWidth={1.65} />
        {label}
        <Icon aria-hidden="true" size={19} strokeWidth={1.65} />
      </span>
    </span>
  );
  const classes = [styles.action, !leading && styles.trailing, className]
    .filter(Boolean)
    .join(" ");

  return href !== undefined ? (
    <Link aria-label={ariaLabel} className={classes} href={href}>
      {body}
    </Link>
  ) : (
    <button
      aria-label={ariaLabel}
      className={classes}
      type="button"
      onClick={onClick}
    >
      {body}
    </button>
  );
}

export default function BackLink(props: Props) {
  return (
    <SlidingAction
      {...props}
      leading
      ariaLabel={`Back to ${props.label}`}
      icon={ArrowLeft}
    />
  );
}
