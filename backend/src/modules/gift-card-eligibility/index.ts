import { Module } from "@medusajs/framework/utils";
import GiftCardEligibilityModuleService from "./service";

export const GIFT_CARD_ELIGIBILITY_MODULE = "giftCardEligibility";

export default Module(GIFT_CARD_ELIGIBILITY_MODULE, {
  service: GiftCardEligibilityModuleService,
});
