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
    <header className="sticky top-0 z-30 border-b border-oat-200 bg-oat-50/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-espresso-900 text-crema-400 shadow-sm">
            <Coffee className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold leading-tight tracking-tight text-espresso-950">
              BrewPoints
            </h1>
            <p className="text-xs font-medium text-espresso-600">
              Craft Coffee &amp; Digital Gift Cards
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div
            className="hidden items-center gap-1.5 rounded-full border border-oat-200 bg-white px-3 py-1.5 text-xs font-medium text-espresso-700 shadow-xs sm:inline-flex"
            title="Storefront syncs product & gift card eligibility changes from Medusa Admin within 2 seconds"
          >
            <span className={`h-2 w-2 rounded-full ${syncDotClass} ${syncStatus === "live" ? "animate-pulse" : ""}`} />
            <Radio className="h-3.5 w-3.5 text-espresso-600" />
            <span>{syncLabel}</span>
          </div>

          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex items-center gap-2 rounded-full bg-espresso-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-espresso-800 active:scale-[0.98] lg:hidden"
            aria-label={`Open cart with ${itemCount} items`}
          >
            <ShoppingBag className="h-4 w-4 text-crema-400" />
            <span>Cart</span>
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-crema-500 px-1.5 text-xs font-bold text-espresso-950 tabular-nums">
              {itemCount}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
