import styles from "./Label.module.css";

interface LabelProps {
  text?: string;
  isActive?: boolean;
  onClick?: () => void;
  disabled?: boolean;
}

export default function Label({
  text = "Label",
  isActive,
  onClick,
  disabled,
}: LabelProps) {
  return (
    <button
      type="button"
      className={`${styles.labelContainer} ${isActive ? styles.active : ""}`}
      onClick={onClick}
      aria-pressed={isActive}
      disabled={disabled}
    >
      {text}
    </button>
  );
}
