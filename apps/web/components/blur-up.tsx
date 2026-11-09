"use client";

import { useState } from "react";

import { BLUR_PLACEHOLDER } from "@/lib/blur-placeholder";

export function BlurUp({
  src,
  alt,
  className = "",
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [shown, setShown] = useState<string | null>(null);
  const ready = shown === src;

  return (
    <span className={`relative block overflow-hidden ${className}`}>
      <img
        src={BLUR_PLACEHOLDER}
        alt=""
        aria-hidden
        className="absolute inset-0 h-full w-full scale-150 object-cover blur-xl"
      />
      <img
        src={src}
        alt={alt}
        decoding="async"
        onLoad={() => setShown(src)}
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ease-out ${
          ready ? "opacity-100" : "opacity-0"
        }`}
      />
    </span>
  );
}
