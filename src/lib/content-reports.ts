/** Reasons a buyer can pick when reporting a listing or a review. */
export const REPORT_REASONS = [
  { value: "FAKE_REVIEW", label: "Fake or paid review", for: ["REVIEW"] },
  { value: "OFFENSIVE", label: "Offensive or abusive content", for: ["REVIEW", "PRODUCT"] },
  { value: "PROHIBITED_ITEM", label: "Prohibited or illegal item", for: ["PRODUCT"] },
  { value: "COUNTERFEIT", label: "Counterfeit or copy of a brand", for: ["PRODUCT"] },
  { value: "WRONG_INFO", label: "Wrong or misleading details", for: ["PRODUCT"] },
  { value: "SPAM", label: "Spam or contact details", for: ["REVIEW", "PRODUCT"] },
  { value: "OTHER", label: "Something else", for: ["REVIEW", "PRODUCT"] },
] as const;

export const reportReasonLabel = (value: string) => REPORT_REASONS.find((r) => r.value === value)?.label ?? value;
