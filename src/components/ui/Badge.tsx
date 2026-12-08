import { cn } from "./cn";

const tones = {
  gold: "bg-gold text-onyx",
  dark: "bg-onyx text-gold",
  light: "bg-ivory text-onyx ring-1 ring-onyx/15",
} as const;

export function Badge({ tone = "gold", children }: { tone?: keyof typeof tones; children: React.ReactNode }) {
  return (
    <span className={cn("inline-block px-2.5 py-1 text-[10px] font-medium uppercase tracking-luxe", tones[tone])}>
      {children}
    </span>
  );
}
