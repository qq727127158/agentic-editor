"use client";

import { useEffect, useState } from "react";
import type { Character } from "@/lib/types";

export function Avatar({
  character,
  size = 32,
  className = "",
}: {
  character: Character;
  size?: number;
  className?: string;
}) {
  const src = character.portrait;
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [src]);

  if (src && !broken) {
    return (
      <img
        src={src}
        alt={character.name}
        width={size}
        height={size}
        className={`avatar-img ${className}`}
        style={{ width: size, height: size }}
        onError={() => setBroken(true)}
      />
    );
  }
  return (
    <span className={`avatar-emoji ${className}`} style={{ width: size, height: size, fontSize: size * 0.55 }}>
      {character.avatar || "🎧"}
    </span>
  );
}

export default Avatar;
