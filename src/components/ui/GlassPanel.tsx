import type { HTMLAttributes } from "react";

type GlassPanelProps = HTMLAttributes<HTMLDivElement> & {
  glow?: boolean;
};

export function GlassPanel({ className = "", glow = false, ...props }: GlassPanelProps) {
  const classes = ["liquid-glass", glow && "liquid-glass--glow", className]
    .filter(Boolean)
    .join(" ");

  return <div className={classes} {...props} />;
}
