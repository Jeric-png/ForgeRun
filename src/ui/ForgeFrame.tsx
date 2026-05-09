import { PropsWithChildren, ReactNode } from "react";

type ForgeTab = "forge" | "sync" | "deploy";

type Props = PropsWithChildren<{
  active: ForgeTab;
  title: string;
  subtitle?: string;
  headerBadge?: string;
  sideTitle?: string;
  sideStatus?: string;
  rightSlot?: ReactNode;
  compact?: boolean;
}>;

const tabs: { id: ForgeTab; label: string; icon: string }[] = [
  { id: "forge", label: "Forge Chamber", icon: "precision_manufacturing" },
  { id: "sync", label: "Neural Sync", icon: "psychology" },
  { id: "deploy", label: "Deployment", icon: "rocket_launch" },
];

export default function ForgeFrame({
  active,
  title,
  subtitle,
  headerBadge,
  sideTitle = "OPERATOR_01",
  sideStatus = "SYNC_STABLE",
  rightSlot,
  compact,
  children,
}: Props) {
  return (
    <div className="absolute inset-0 overflow-hidden bg-forge-bg text-forge-onSurface">
      <div className="absolute inset-0">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(0,242,255,0.12),_transparent_36%)]" />
        <div className="absolute inset-0 terminal-grid opacity-15" />
      </div>
      <div className="pointer-events-none absolute inset-0 scanline-overlay crt-vignette opacity-50" />

      <header className="absolute inset-x-0 top-0 z-40 flex h-20 items-center justify-between border-b-2 border-forge-outlineVariant bg-forge-surface px-4 md:px-10">
        <div className="flex items-center gap-4">
          <div>
            <div className="font-display text-2xl font-black tracking-[0.04em] text-forge-primaryContainer md:text-[2rem] lg:text-3xl">
              FORGERUN-OS
            </div>
            <div className="font-label text-[10px] uppercase tracking-[0.24em] text-forge-onSurfaceVariant">
              {title}
            </div>
          </div>
          {headerBadge && <span className="forge-chip bg-forge-error text-[#690005] border-forge-error">{headerBadge}</span>}
        </div>

        <div className="hidden items-center gap-8 lg:flex">
          {tabs.map((tab) => (
            <div
              key={tab.id}
              className={
                "font-label text-xs uppercase tracking-[0.18em] " +
                (tab.id === active
                  ? "border-b-2 border-forge-primaryContainer pb-1 text-forge-primaryFixed"
                  : "text-forge-onSurfaceVariant")
              }
            >
              {tab.label}
            </div>
          ))}
        </div>

        <div className="flex items-center gap-3 text-forge-primaryFixed">
          <span className="material-symbols-outlined">settings_input_component</span>
          <span className="material-symbols-outlined">terminal</span>
          <span className="material-symbols-outlined">sensors</span>
        </div>
      </header>

      <aside className="absolute inset-y-0 left-0 z-30 hidden w-80 flex-col border-r-2 border-forge-outlineVariant bg-forge-low pt-24 pb-8 md:flex">
        <div className="px-6">
          <div className="mb-10 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center bg-forge-primaryContainer pixel-notch">
              <span className="material-symbols-outlined text-forge-onPrimaryContainer" style={{ fontVariationSettings: "'FILL' 1" }}>
                account_circle
              </span>
            </div>
            <div>
              <div className="font-label text-[11px] uppercase tracking-[0.18em] text-forge-primaryFixed">{sideTitle}</div>
              <div className="font-label text-[10px] uppercase tracking-[0.16em] text-forge-onSurfaceVariant">{sideStatus}</div>
            </div>
          </div>
        </div>

        <nav className="flex flex-1 flex-col gap-1">
          {tabs.map((tab) => {
            const isActive = tab.id === active;
            return (
              <div
                key={tab.id}
                className={
                  "flex items-center gap-4 px-6 py-4 transition-colors " +
                  (isActive
                    ? "border-l-4 border-forge-primary bg-forge-primaryContainer text-forge-onPrimaryContainer"
                    : "text-forge-onSurfaceVariant")
                }
              >
                <span
                  className="material-symbols-outlined"
                  style={isActive ? { fontVariationSettings: "'FILL' 1" } : undefined}
                >
                  {tab.icon}
                </span>
                <span className="font-label text-[11px] uppercase tracking-[0.18em]">{tab.label}</span>
              </div>
            );
          })}
        </nav>

        <div className="mt-auto px-6">
          <div className="h-px bg-forge-outlineVariant" />
        </div>
      </aside>

      <main className={`absolute inset-x-0 bottom-0 top-20 z-20 ${compact ? "overflow-y-auto overflow-x-hidden" : "overflow-hidden"} md:left-80`}>
        <div className={`${compact ? "min-h-full pb-10" : "h-full"} px-4 py-6 md:px-10`}>
          <div className="mb-5 flex items-center justify-between gap-4">
            <div className="border-l-4 border-forge-primaryContainer pl-5">
              <h1 className="font-display text-3xl font-extrabold uppercase tracking-[0.14em] text-forge-primary md:text-4xl">
                {title}
              </h1>
              {subtitle && (
                <p className="mt-2 font-label text-[10px] uppercase tracking-[0.18em] text-forge-primaryFixed">
                  {subtitle}
                </p>
              )}
            </div>
            {rightSlot}
          </div>
          <div className={`${compact ? "pb-8" : "h-[calc(100%-5rem)]"} forge-scrollbar`}>{children}</div>
        </div>
      </main>

      <footer className="absolute inset-x-0 bottom-0 z-40 flex h-16 items-center justify-around border-t-2 border-forge-outlineVariant bg-forge-container md:hidden">
        {tabs.map((tab) => {
          const isActive = tab.id === active;
          return (
            <div key={tab.id} className={`flex flex-col items-center gap-1 ${isActive ? "text-forge-primaryContainer" : "text-forge-onSurfaceVariant"}`}>
              <span
                className="material-symbols-outlined text-xl"
                style={isActive ? { fontVariationSettings: "'FILL' 1" } : undefined}
              >
                {tab.icon}
              </span>
              <span className="font-label text-[8px] uppercase tracking-[0.18em]">{tab.id}</span>
            </div>
          );
        })}
      </footer>
    </div>
  );
}
