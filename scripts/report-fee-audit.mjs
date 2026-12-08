// Local manual audit. Only categorical judgments enter the report.
import { readFileSync } from "node:fs";

const categories = ["bag", "change", "cancel"];
const strata = ["airline", "ota"];
const statuses = ["matched", "repriced", "unverifiable"];
const judgments = ["yes", "no", "na"];
const fields = ["sample", "sellerType", "category", "prediction", "status", "amount", "currency", "unit", "conditions"];
const header = fields.join(",");
if (process.argv[2] === "--template") {
  console.log(header);
} else {
  if (!process.argv[2]) throw new Error("Supply the audit CSV or use --template.");
  const [first, ...lines] = readFileSync(process.argv[2], "utf8").trim().split(/\r?\n/);
  if (first !== header) throw new Error("Use the header from --template.");
  const seen = new Set();
  const samples = lines.map((line, index) => {
    const [sample, seller, category, prediction, status, amount, currency, unit, conditions, ...extra] =
      line.split(",");
    const key = `${sample}/${category}`;
    const dims = [amount, currency, unit, conditions];
    if (
      !/^\d{1,6}$/.test(sample) ||
      seen.has(key) ||
      extra.length ||
      !strata.includes(seller) ||
      !categories.includes(category) ||
      !["amount", "rule", "none"].includes(prediction) ||
      !statuses.includes(status) ||
      !dims.every((v) => judgments.includes(v)) ||
      ((status !== "matched" || prediction === "none") && dims.some((v) => v !== "na")) ||
      (status === "matched" &&
        prediction !== "none" &&
        (conditions === "na" || (prediction === "amount" && dims.includes("na"))))
    ) {
      throw new Error(`Invalid or duplicate entry on line ${index + 2}`);
    }
    seen.add(key);
    return { seller, category, prediction, status, correct: !dims.includes("no") };
  });
  for (const category of categories)
    for (const seller of strata) {
      const rows = samples.filter((row) => row.category === category && row.seller === seller);
      const matched = rows.filter((row) => row.status === "matched" && row.prediction !== "none");
      const correct = matched.filter((row) => row.correct).length;
      console.log(
        JSON.stringify({
          category,
          sellerType: seller,
          sampled: rows.length,
          verifiedClaims: matched.length,
          correct,
          accuracy: matched.length ? correct / matched.length : null,
          repriced: rows.filter((row) => row.status === "repriced").length,
          unverifiable: rows.filter((row) => row.status === "unverifiable").length,
          matchedWithoutPrediction: rows.filter((row) => row.status === "matched" && row.prediction === "none").length,
        }),
      );
    }
}
