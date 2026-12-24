import { useEffect, useState } from "react";
import { defineWidgetConfig } from "@medusajs/admin-sdk";
import { Badge, Button, Container, Heading, Switch, Text, toast } from "@medusajs/ui";

interface AdminProductWidgetData {
  id: string;
  title?: string;
  metadata?: Record<string, unknown> | null;
}

interface EligibilityApiResponse {
  product_id: string;
  accepts_gift_cards: boolean;
  updated_at?: string | null;
}

/**
 * Medusa Admin Widget injected into the Product Details editor (`product.details.side.before`).
 *
 * Lets the shop owner toggle "Accepts gift cards" for any existing or newly created product.
 * Defaults to Yes (`true`) for new products.
 * Saving updates the linked `product_gift_card_eligibility` record (and syncs metadata),
 * then immediately broadcasts an SSE event to every open storefront (< 2s SLA).
 */
const ProductGiftCardEligibilityWidget = ({
  data: product,
}: {
  data: AdminProductWidgetData;
}) => {
  const initialFromMeta =
    typeof product.metadata?.accepts_gift_cards === "boolean"
      ? product.metadata.accepts_gift_cards
      : true;

  const [acceptsGiftCards, setAcceptsGiftCards] = useState<boolean>(initialFromMeta);
  const [savedValue, setSavedValue] = useState<boolean>(initialFromMeta);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    const loadEligibility = async () => {
      try {
        const res = await fetch(
          `/admin/products/${encodeURIComponent(product.id)}/gift-card-eligibility`,
          { credentials: "include" }
        );
        if (!res.ok) return;
        const json = (await res.json()) as EligibilityApiResponse;
        if (active && typeof json.accepts_gift_cards === "boolean") {
          setAcceptsGiftCards(json.accepts_gift_cards);
          setSavedValue(json.accepts_gift_cards);
        }
      } catch {
        // Fallback silently to metadata/default until next save
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadEligibility();
    return () => {
      active = false;
    };
  }, [product.id]);

  const handleSave = async () => {
    try {
      setSaving(true);
      const res = await fetch(
        `/admin/products/${encodeURIComponent(product.id)}/gift-card-eligibility`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ accepts_gift_cards: acceptsGiftCards }),
        }
      );

      if (!res.ok) {
        const err = (await res.json().catch(() => null)) as {
          error?: { message?: string };
          message?: string;
        } | null;
        throw new Error(
          err?.error?.message || err?.message || "Failed to save gift card eligibility."
        );
      }

      const json = (await res.json()) as EligibilityApiResponse;
      setAcceptsGiftCards(json.accepts_gift_cards);
      setSavedValue(json.accepts_gift_cards);

      toast.success("Gift card eligibility updated", {
        description: json.accepts_gift_cards
          ? `${product.title || "Product"} now accepts gift cards. Storefronts updated live.`
          : `${product.title || "Product"} no longer accepts gift cards. Storefronts updated live.`,
      });
    } catch (error) {
      toast.error("Update failed", {
        description:
          error instanceof Error ? error.message : "Could not save setting.",
      });
    } finally {
      setSaving(false);
    }
  };

  const isDirty = acceptsGiftCards !== savedValue;

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between px-6 py-4">
        <div className="flex items-center gap-2">
          <Heading level="h2">Gift Card Eligibility</Heading>
          <Badge color={savedValue ? "green" : "orange"} size="2xsmall">
            {savedValue ? "Accepts: Yes" : "Accepts: No"}
          </Badge>
        </div>
      </div>

      <div className="flex flex-col gap-y-4 px-6 py-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col gap-y-0.5">
            <Text size="small" weight="plus" className="text-ui-fg-base">
              Accepts gift cards
            </Text>
            <Text size="xsmall" className="text-ui-fg-subtle">
              Applies immediately to all issued gift cards and open storefront carts.
              Defaults to Yes for new products.
            </Text>
          </div>
          <Switch
            checked={acceptsGiftCards}
            disabled={loading || saving}
            onCheckedChange={setAcceptsGiftCards}
            aria-label="Accepts gift cards"
          />
        </div>

        <div className="flex items-center justify-end gap-2">
          {isDirty && (
            <Button
              size="small"
              variant="secondary"
              disabled={saving}
              onClick={() => setAcceptsGiftCards(savedValue)}
            >
              Reset
            </Button>
          )}
          <Button
            size="small"
            variant="primary"
            isLoading={saving}
            disabled={loading || !isDirty}
            onClick={() => void handleSave()}
          >
            Save
          </Button>
        </div>
      </div>
    </Container>
  );
};

export const config = defineWidgetConfig({
  zone: "product.details.side.before",
});

export default ProductGiftCardEligibilityWidget;
