import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import styles from "./back-link.module.css";

type Props = {
  label: string;
  className?: string;
} & ({ href: string; onClick?: never } | { href?: never; onClick: () => void });

export default function BackLink({
  label,
  className = "",
  href,
  onClick,
}: Props) {
  const body = (
    <span className={styles.clip}>
      <span className={styles.track}>
        <ArrowLeft aria-hidden="true" size={19} strokeWidth={1.65} />
        {label}
        <ArrowLeft aria-hidden="true" size={19} strokeWidth={1.65} />
      </span>
    </span>
  );
  const classes = styles.back + " " + className;

  return href !== undefined ? (
    <Link aria-label={`Back to ${label}`} className={classes} href={href}>
      {body}
    </Link>
  ) : (
    <button
      aria-label={`Back to ${label}`}
      className={classes}
      type="button"
      onClick={onClick}
    >
      {body}
    </button>
  );
}
