import { Migration } from "@mikro-orm/migrations";

export class Migration20261224000001 extends Migration {
  override async up(): Promise<void> {
    this.addSql(`
      create table if not exists "product_gift_card_eligibility" (
        "id" text not null,
        "product_id" text not null,
        "accepts_gift_cards" boolean not null default true,
        "updated_by_admin_id" text null,
        "created_at" timestamptz not null default now(),
        "updated_at" timestamptz not null default now(),
        "deleted_at" timestamptz null,
        constraint "product_gift_card_eligibility_pkey" primary key ("id")
      );
    `);

    this.addSql(`
      create unique index if not exists "IDX_pgce_product_id_unique"
        on "product_gift_card_eligibility" ("product_id")
        where "deleted_at" is null;
    `);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "product_gift_card_eligibility" cascade;`);
  }
}
