
import { Coffee, ShoppingBag, Radio } from "lucide-react";
import type { SyncStatus } from "../types";

interface HeaderProps {
  itemCount: number;
  syncStatus: SyncStatus;
  onOpenCart: () => void;
}

export function Header({ itemCount, syncStatus, onOpenCart }: HeaderProps) {
  const syncLabel =
    syncStatus === "live"
      ? "Live Menu"
      : syncStatus === "polling"
      ? "Auto-Sync"
      : "Connecting";

  const syncDotClass =
    syncStatus === "live"
      ? "bg-emerald-500"
      : syncStatus === "polling"
      ? "bg-amber-500"
      : "bg-stone-400";

  return (
    <header className="sticky top-0 z-30 border-b border-oat-200/80 bg-oat-50/95 shadow-[0_4px_24px_rgba(54,35,23,0.04)] backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 sm:py-4 lg:px-8">
        {/* Brand */}
        <div className="flex min-w-0 items-center gap-3">
          <div className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-espresso-900 text-crema-400 shadow-md shadow-espresso-900/15">
            <Coffee className="h-5 w-5" strokeWidth={1.8} />
            <span className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full border-2 border-espresso-900 bg-crema-500" />
          </div>

          <div className="min-w-0">
            <h1 className="text-xl font-extrabold leading-none tracking-[-0.045em] text-espresso-950 sm:text-2xl">
              BrewPoints<span className="text-crema-600">.</span>
            </h1>
            <p className="mt-1.5 truncate text-[10px] font-semibold uppercase tracking-[0.16em] text-espresso-600 sm:text-[11px]">
              Craft Coffee · Digital Gift Cards
            </p>
          </div>
        </div>

        {/* Store status and cart */}
        <div className="flex shrink-0 items-center gap-2.5 sm:gap-4">
          <div
            className="hidden items-center gap-2 rounded-full border border-oat-200 bg-white/80 px-3.5 py-2 shadow-sm sm:inline-flex"
            title="Storefront syncs product & gift card eligibility changes from Medusa Admin within 2 seconds"
          >
            <span className="relative flex h-2 w-2">
              {syncStatus === "live" && (
                <span className={`absolute inline-flex h-full w-full animate-ping rounded-full ${syncDotClass} opacity-40`} />
              )}
              <span className={`relative inline-flex h-2 w-2 rounded-full ${syncDotClass}`} />
            </span>
            <Radio className="h-3.5 w-3.5 text-espresso-500" strokeWidth={1.8} />
            <span className="text-xs font-semibold tracking-wide text-espresso-700">
              {syncLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenCart}
            className="group inline-flex items-center gap-2.5 rounded-full border border-espresso-900 bg-espresso-900 py-2 pl-3.5 pr-2 text-sm font-semibold text-white shadow-md shadow-espresso-900/15 transition duration-200 hover:-translate-y-0.5 hover:bg-espresso-800 hover:shadow-lg hover:shadow-espresso-900/20 active:translate-y-0 active:scale-[0.98] lg:hidden"
            aria-label={`Open cart with ${itemCount} items`}
          >
            <ShoppingBag
              className="h-4 w-4 text-crema-400 transition-transform duration-200 group-hover:-rotate-6"
              strokeWidth={2}
            />
            <span>Cart</span>
            <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-crema-500 px-1.5 text-[11px] font-extrabold tabular-nums text-espresso-950">
              {itemCount}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
