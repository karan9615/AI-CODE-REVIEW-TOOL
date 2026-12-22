import React, { useState } from "react";

const TINTS = [
  "bg-[#EDE7FE] text-[#5B2FD0] dark:bg-[#2F2558] dark:text-[#C9BAFF]",
  "bg-[#DDF3F7] text-[#0F6A7D] dark:bg-[#123743] dark:text-[#8BDDEE]",
  "bg-[#FCE8F1] text-[#A62467] dark:bg-[#431C31] dark:text-[#FFA9CF]",
  "bg-[#E2F4E6] text-[#1D6E3C] dark:bg-[#173A26] dark:text-[#8FE0AC]",
  "bg-[#FDEBD9] text-[#96480B] dark:bg-[#43290F] dark:text-[#FFC28F]",
  "bg-[#E2ECFD] text-[#2355B0] dark:bg-[#1B2F55] dark:text-[#A5C5FF]",
];

const tintFor = (name) => TINTS[[...name].reduce((sum, c) => sum + c.charCodeAt(0), 0) % TINTS.length];

const initials = (name) =>
  name
    .split(/[\s\-_.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("");

/** Decorative: always shown next to the name it stands for. */
export function Avatar({ name, src, round = false, className = "h-9 w-9 text-[13px]" }) {
  const [broken, setBroken] = useState(false);
  const shape = `${round ? "rounded-full" : "rounded-lg"} shrink-0 ${className}`;

  if (src && !broken)
    return <img src={src} alt="" onError={() => setBroken(true)} className={`${shape} object-cover`} />;
  return (
    <span aria-hidden="true" className={`flex items-center justify-center font-semibold ${shape} ${tintFor(name)}`}>
      {initials(name)}
    </span>
  );
}
