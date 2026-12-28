// Models asked for Traditional Chinese still answer in Simplified now and then. Every
// AI text a reader sees passes here (canon conv-690), after the cache as well as
// before it, so an entry stored before this existed is fixed on the way out.
import { detectLang, lockScriptSync, warmScript } from "@dawn-studio/zh-convert";

/** AI text for a Traditional reader. English and Japanese lines are left alone. */
export async function toTraditional(text: string): Promise<string> {
  if (!/\p{Script=Han}/u.test(text)) return text;
  await warmScript("zh-Hant");
  return text.split("\n").map((line) => lockScriptSync(line, "zh-Hant")).join("\n");
}

/** An Ask answer follows the script of its question; the site has no language switch. */
export async function answerInScriptOf(question: string, answer: string): Promise<string> {
  return detectLang(question) === "zh-Hant" ? toTraditional(answer) : answer;
}
