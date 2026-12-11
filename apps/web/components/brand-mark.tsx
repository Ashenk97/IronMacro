import { brand } from "@ironmacro/config";

/** Geometric mark. The parent link owns the accessible name. */
export function BrandMark({
  variant = "wordmark",
  className = "h-4",
}: {
  variant?: "wordmark" | "monogram";
  className?: string;
}) {
  const svg = variant === "monogram" ? brand.logo.monogram : brand.logo.wordmark;
  return (
    <span
      aria-hidden
      className={`inline-flex text-foreground [&_svg]:h-full [&_svg]:w-auto ${className}`}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
