import type { ButtonHTMLAttributes, ReactNode } from "react";

type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  label: string;
  icon: ReactNode;
  active?: boolean;
};

export function IconButton({ label, icon, active = false, className = "", ...props }: IconButtonProps) {
  return (
    <button
      className={["icon-button", active && "icon-button--active", className].filter(Boolean).join(" ")}
      type="button"
      aria-label={label}
      aria-current={active ? "page" : undefined}
      title={label}
      {...props}
    >
      {icon}
    </button>
  );
}
