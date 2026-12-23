import styles from "./deck.module.css";

import {
  StudioDialog,
  StudioDialogClose,
  StudioDialogPanel,
} from "@/components/ui/studio-dialog";

export default function TermsDialog({
  instant,
  onClose,
}: {
  instant: boolean;
  onClose: () => void;
}) {
  return (
    <StudioDialog
      aria-labelledby="terms-title"
      instant={instant}
      onClose={onClose}
    >
      <StudioDialogPanel className={styles.termsPanel}>
        <header>
          <div>
            <h2 id="terms-title">Terms and Conditions</h2>
            <p>
              Last Updated: <time dateTime="2026-12-23">December 23, 2026</time>
            </p>
          </div>
          <StudioDialogClose label="Close terms and conditions" />
        </header>
        <div className={styles.termsCopy}>
          <p>
            By purchasing cards from NJOYA STUDIOS LIMITED, you agree to be
            bound by the following terms and conditions. Please read them
            carefully before placing an order.
          </p>
          <h3>1. Final Sale &amp; No Refunds</h3>
          <p>
            All purchases are final. Once an order has been placed and
            processed, it cannot be cancelled, returned, or refunded by the
            buyer.
          </p>
          <h3>2. Customs, Duties, and Taxes</h3>
          <p>
            UK prices include 20% VAT on the cards and delivery. For orders
            outside the UK, listed prices do not include import duties, taxes,
            or customs clearance fees. Any additional charges incurred upon the
            arrival of the item in the destination country are the sole
            responsibility of the buyer.
          </p>
          <h3>3. Shipping &amp; Bank Holidays</h3>
          <p>
            Estimated delivery timeframes are provided as a guideline only.
            Please note that shipping times may vary during bank holidays and
            peak periods, and delivery may take longer than the timeframe
            allocated to your selected shipping rate.
          </p>
          <h3>4. Incorrect Shipping Rates</h3>
          <p>
            Buyers are responsible for selecting the correct shipping rate for
            their destination at checkout. If an incorrect shipping rate is
            selected, the order will be cancelled, and the buyer will be
            required to place a new order with the appropriate shipping option.
          </p>
          <h3>5. Restriction on Resale</h3>
          <p>
            All cards sold by NJOYA STUDIOS LIMITED are for personal use only
            and are strictly not for resale. Commercial resale, redistribution,
            or auctioning of these products is prohibited unless a prior written
            agreement has been established with NJOYA STUDIOS LIMITED.
          </p>
          <h3>6. Right to Cancel</h3>
          <p>
            NJOYA STUDIOS LIMITED reserves the right to refuse or cancel any
            order or sale at any time, for any reason, at its sole discretion.
          </p>
        </div>
      </StudioDialogPanel>
    </StudioDialog>
  );
}
