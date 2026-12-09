import buttonStyles from "../Button/Button.module.css";
import styles from "./GitHubForms.module.css";

export default function GitHubAppInstallLink() {
  return (
    <a
      className={`${buttonStyles.button} ${buttonStyles.secondary} ${buttonStyles.body} ${styles.installLink}`}
      href="https://github.com/apps/tsbugtracker"
      target="_blank"
      rel="noopener noreferrer"
    >
      Установить GitHub App
    </a>
  );
}
