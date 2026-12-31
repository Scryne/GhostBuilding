import { passwordStrength } from "@/lib/account";
import { cn } from "@/lib/cn";

export function PasswordMeter({ password }: { password: string }) {
  if (!password) return null;
  const { score, label } = passwordStrength(password);
  return (
    <span className="mt-1.5 flex items-center gap-2">
      <span className="flex flex-1 gap-1" aria-hidden>
        {[1, 2, 3, 4].map((step) => (
          <span key={step} className={cn("h-1 flex-1", step <= score ? "bg-ink" : "bg-rule")} />
        ))}
      </span>
      <span className="w-20 text-right">{label}</span>
    </span>
  );
}
