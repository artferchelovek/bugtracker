import {
  useEffect,
  useId,
  useRef,
  type ReactNode,
  type SyntheticEvent,
} from "react";
import styles from "./Modal.module.css";

interface ModalProps {
  children?: ReactNode;
  title?: string;
  ariaLabel?: string;
  variant?: "sheet";
  onClose?: () => void;
  onCancel?: (event: SyntheticEvent<HTMLDialogElement>) => void;
}

export default function Modal({
  children,
  title,
  ariaLabel,
  variant,
  onClose,
  onCancel,
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className={
        variant === "sheet" ? `${styles.modal} ${styles.sheet}` : styles.modal
      }
      aria-label={ariaLabel}
      aria-labelledby={title ? titleId : undefined}
      onClose={onClose}
      onCancel={onCancel}
    >
      {title && (
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
      )}
      {children}
    </dialog>
  );
}
