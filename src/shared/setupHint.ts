import type { AppLanguage } from "./types";

// Only change this when there are new setup choices. Patch releases stay quiet.
export const SETUP_HINT_KEY = "mooFlightsSetupHint";
export const SETUP_HINT_REVISION = "rewards-and-reporting-v1";

const messages: Record<AppLanguage, [string, string, string, string]> = {
  en: [
    "Calculate card rewards",
    "Compare net fares. Review sharing and error reporting.",
    "Review settings",
    "Dismiss setup",
  ],
  es: [
    "Calcular recompensas de tarjetas",
    "Compara precios netos y revisa el envío de datos e informes de errores.",
    "Revisar ajustes",
    "Cerrar guía",
  ],
  "zh-Hans": ["计算信用卡奖励", "比较实际票价，查看数据分享和错误报告设置。", "查看设置", "关闭提示"],
  "zh-Hant": ["計算信用卡回饋", "比較實際票價，查看資料分享與錯誤報告設定。", "查看設定", "關閉提示"],
  ja: [
    "カード特典を計算",
    "実質運賃を比較し、データ共有とエラー報告の設定を確認できます。",
    "設定を確認",
    "案内を閉じる",
  ],
  ko: ["카드 혜택 계산", "실질 요금을 비교하고 공유 및 오류 보고 설정을 확인하세요.", "설정 검토", "안내 닫기"],
};
export function setupText(language: AppLanguage) {
  const [title, description, review, close] = messages[language] ?? messages.en;
  return { title, description, review, close };
}
export async function claimSetupHint(): Promise<boolean> {
  try {
    return (await chrome.runtime.sendMessage({ command: "claimSetupHint" }))?.show === true;
  } catch {
    return false;
  }
}
