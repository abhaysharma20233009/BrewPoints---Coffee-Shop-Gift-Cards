
import { Gift, Plus, Ban, Coffee, Cookie } from "lucide-react";
import { formatInr } from "../config";
import type { StoreProduct } from "../types";

interface ProductCardProps {
  product: StoreProduct;
  quantityInCart: number;
  disabled: boolean;
  justUpdated: boolean;
  onAdd: (product: StoreProduct) => void;
}

function ProductIcon({ title }: { title: string }) {
  const lower = title.toLowerCase();

  if (
    lower.includes("cookie") ||
    lower.includes("cake") ||
    lower.includes("pastry")
  ) {
    return <Cookie className="h-9 w-9 text-crema-500" strokeWidth={1.5} />;
  }

  return <Coffee className="h-9 w-9 text-crema-500" strokeWidth={1.5} />;
}

export function ProductCard({
  product,
  quantityInCart,
  disabled,
  justUpdated,
  onAdd,
}: ProductCardProps) {
  const outOfStock = !product.inStock || product.stockQuantity <= 0;
  const maxReached = quantityInCart >= product.stockQuantity;

  return (
    <article
      className={`group relative flex h-full flex-col overflow-hidden rounded-2xl border bg-white transition-all duration-300 ${
        justUpdated
          ? "border-crema-500 shadow-[0_0_0_3px_rgba(193,143,91,0.16)] sync-flash"
          : "border-oat-200 shadow-[0_3px_14px_rgba(54,35,23,0.035)] hover:-translate-y-1 hover:border-crema-400 hover:shadow-[0_14px_32px_rgba(54,35,23,0.10)]"
      }`}
    >
      {/* Product image */}
      <div className="relative flex h-44 items-center justify-center overflow-hidden bg-gradient-to-br from-oat-100 via-crema-50 to-oat-200 sm:h-48">
        {product.images?.[0]?.url ? (
          <img
            src={product.images[0].url}
            alt={product.title}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-full border border-white/70 bg-espresso-900 shadow-lg shadow-espresso-900/15">
              <ProductIcon title={product.title} />
            </div>
          </div>
        )}

        {/* Stock status */}
        {outOfStock && (
          <div className="absolute inset-0 flex items-center justify-center bg-espresso-950/45">
            <span className="rounded-full border border-white/30 bg-espresso-950/85 px-4 py-2 text-xs font-bold uppercase tracking-[0.14em] text-white backdrop-blur-sm">
              Sold Out
            </span>
          </div>
        )}

        {/* Cart quantity */}
        {quantityInCart > 0 && (
          <div className="absolute right-3 top-3 flex items-center gap-1.5 rounded-full border border-white/70 bg-white/95 px-3 py-1.5 text-xs font-bold text-espresso-900 shadow-sm backdrop-blur-sm">
            <ShoppingBagIcon />
            {quantityInCart} in cart
          </div>
        )}
      </div>

      {/* Product information */}
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="mb-3 flex min-h-7 items-center justify-between gap-2">
          {product.acceptsGiftCards ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-emerald-800 ring-1 ring-inset ring-emerald-200">
              <Gift className="h-3 w-3" />
              Gift card eligible
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-amber-900 ring-1 ring-inset ring-amber-200">
              <Ban className="h-3 w-3" />
              Gift cards excluded
            </span>
          )}

          {product.sku && (
            <span
              className="max-w-[42%] truncate font-mono text-[10px] font-medium tracking-wide text-espresso-500"
              title={product.sku}
            >
              {product.sku}
            </span>
          )}
        </div>

        <h3 className="text-base font-bold leading-snug tracking-tight text-espresso-950 sm:text-lg">
          {product.title}
        </h3>

        {product.description ? (
          <p className="mt-2 line-clamp-2 min-h-10 text-xs leading-relaxed text-espresso-600 sm:text-sm">
            {product.description}
          </p>
        ) : (
          <div className="min-h-10" />
        )}

        {/* Price and purchase action */}
        <div className="mt-auto flex items-end justify-between gap-3 border-t border-oat-200 pt-4">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-espresso-500">
              Price
            </p>

            <p className="mt-1 text-xl font-extrabold tracking-tight text-espresso-950 tabular-nums sm:text-2xl">
              {formatInr(product.unitPrice)}
            </p>

            <p
              className={`mt-1 text-[11px] font-semibold tabular-nums ${
                outOfStock
                  ? "text-rose-700"
                  : product.stockQuantity <= 3
                  ? "text-amber-700"
                  : "text-espresso-500"
              }`}
            >
              {outOfStock
                ? "Currently unavailable"
                : product.stockQuantity <= 3
                ? `Only ${product.stockQuantity} left`
                : `${product.stockQuantity} available`}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onAdd(product)}
            disabled={disabled || outOfStock || maxReached}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-espresso-900 px-3.5 py-2.5 text-xs font-bold text-white shadow-sm shadow-espresso-900/10 transition-all duration-200 hover:-translate-y-0.5 hover:bg-espresso-800 hover:shadow-md active:translate-y-0 active:scale-[0.97] disabled:cursor-not-allowed disabled:bg-oat-200 disabled:text-espresso-600 disabled:shadow-none sm:px-4 sm:text-sm"
          >
            <Plus className="h-4 w-4" strokeWidth={2.5} />
            <span>
              {outOfStock
                ? "Unavailable"
                : maxReached
                ? "Max in Cart"
                : quantityInCart > 0
                ? `Add (${quantityInCart})`
                : "Add to Cart"}
            </span>
          </button>
        </div>
      </div>
    </article>
  );
}

function ShoppingBagIcon() {
  return <Coffee className="h-3 w-3 text-crema-600" />;
}
