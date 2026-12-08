import Link from "next/link";
import { cn } from "./cn";

type Variant = "gold" | "dark" | "outline" | "ghost";

const base =
  "inline-flex items-center justify-center gap-2 px-7 py-3.5 text-xs font-medium uppercase tracking-luxe " +
  "transition-all duration-500 ease-luxe focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold " +
  "disabled:cursor-not-allowed disabled:opacity-50";

const variants: Record<Variant, string> = {
  gold: "bg-gold text-onyx hover:bg-gold-soft",
  dark: "bg-onyx text-ivory hover:bg-charcoal",
  outline: "border border-gold text-gold hover:bg-gold hover:text-onyx",
  ghost: "text-ivory/80 hover:text-gold",
};

type Common = { variant?: Variant; className?: string; children: React.ReactNode };

export function Button({ variant = "gold", className, children, ...rest }: Common & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button className={cn(base, variants[variant], className)} {...rest}>
      {children}
    </button>
  );
}

export function ButtonLink({ variant = "gold", className, children, href }: Common & { href: string }) {
  return (
    <Link href={href} className={cn(base, variants[variant], className)}>
      {children}
    </Link>
  );
}
