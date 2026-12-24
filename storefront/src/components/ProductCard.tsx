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
  if (lower.includes("cookie") || lower.includes("cake") || lower.includes("pastry")) {
    return <Cookie className="h-7 w-7 text-crema-500" />;
  }
  return <Coffee className="h-7 w-7 text-crema-500" />;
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
      className={`group relative flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-xs transition duration-200 hover:-translate-y-0.5 hover:shadow-md ${
        justUpdated
          ? "border-crema-500 sync-flash"
          : "border-oat-200"
      }`}
    >
      <div>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-crema-50 ring-1 ring-crema-100">
            <ProductIcon title={product.title} />
          </div>

          <div className="flex flex-col items-end gap-1.5">
            {product.acceptsGiftCards ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200">
                <Gift className="h-3 w-3" />
                Gift Card Eligible
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900 ring-1 ring-amber-200">
                <Ban className="h-3 w-3" />
                No Gift Cards
              </span>
            )}

            {product.sku && (
              <span className="rounded bg-oat-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-espresso-700">
                {product.sku}
              </span>
            )}
          </div>
        </div>

        <h3 className="text-lg font-bold text-espresso-950">{product.title}</h3>
        {product.description && (
          <p className="mt-1.5 text-sm leading-relaxed text-espresso-600 line-clamp-2">
            {product.description}
          </p>
        )}
      </div>

      <div className="mt-5 flex items-end justify-between border-t border-oat-100 pt-4">
        <div>
          <div className="text-xl font-bold text-espresso-950 tabular-nums">
            {formatInr(product.unitPrice)}
          </div>
          <div
            className={`mt-0.5 text-xs font-medium tabular-nums ${
              outOfStock
                ? "text-rose-700"
                : product.stockQuantity <= 3
                ? "text-amber-700"
                : "text-espresso-600"
            }`}
          >
            {outOfStock ? "Out of stock" : `${product.stockQuantity} in stock`}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onAdd(product)}
          disabled={disabled || outOfStock || maxReached}
          className="inline-flex items-center gap-1.5 rounded-xl bg-espresso-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-espresso-800 active:scale-[0.97] disabled:cursor-not-allowed disabled:bg-oat-200 disabled:text-espresso-600"
        >
          <Plus className="h-4 w-4" />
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
    </article>
  );
}
