import { Toaster as Sonner, ToasterProps } from "sonner";

/** Toasts con la estética de Joyas Meliá: superficie blanca, borde lavanda y acento por estado. */
const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="light"
      position="top-center"
      className="toaster group"
      style={
        {
          "--normal-bg": "var(--jm-surface)",
          "--normal-text": "var(--jm-text)",
          "--normal-border": "var(--jm-border)",
          "--success-bg": "var(--jm-surface)",
          "--success-text": "var(--jm-text)",
          "--success-border": "var(--jm-vibrant)",
          "--error-bg": "var(--jm-surface)",
          "--error-text": "var(--jm-text)",
          "--error-border": "var(--jm-danger)",
          "--border-radius": "16px",
          fontFamily: "var(--jm-font-sans)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "!shadow-jm-md !gap-3 !py-3.5",
          success: "[&_[data-icon]]:!text-jm-vibrant-ink",
          error: "[&_[data-icon]]:!text-jm-danger",
          warning: "[&_[data-icon]]:!text-jm-warning",
          info: "[&_[data-icon]]:!text-jm-info",
          description: "!text-jm-muted-strong",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
