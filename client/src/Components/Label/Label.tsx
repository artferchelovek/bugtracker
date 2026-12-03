import styles from "./Label.module.css";

interface LabelProps {
  text?: string;
  isActive?: boolean;
  onClick?: () => void;
}

export default function Label({
  text = "Label",
  isActive = false,
  onClick,
}: LabelProps) {
  return (
    <div
      className={`${styles.labelContainer} ${isActive ? styles.active : ""}`}
      onClick={onClick}
    >
      <p>{text}</p>
    </div>
  );
}
