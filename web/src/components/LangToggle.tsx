// Language toggle (EN / 繁) in the footer, next to the appearance switcher.
import { Button } from "@astryxdesign/core";
import { useLang } from "../lib/lang";
import AstryxScope from "./AstryxScope";

export default function LangToggle() {
  const { lang, setLang, t } = useLang();
  const next = lang === "en" ? "zh-Hant" : "en";
  return (
    <AstryxScope>
      <Button label={t("lang.label")} variant="secondary" size="sm" onClick={() => setLang(next)} aria-label={t("lang.name")} tooltip={t("lang.name")} />
    </AstryxScope>
  );
}
