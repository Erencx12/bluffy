ALTER TABLE "Contract"
ADD COLUMN "winnerId" VARCHAR(191),
ADD COLUMN "loserId" VARCHAR(191);

CREATE INDEX "Contract_winnerId_idx" ON "Contract"("winnerId");
CREATE INDEX "Contract_loserId_idx" ON "Contract"("loserId");

ALTER TABLE "Contract"
ADD CONSTRAINT "Contract_winnerId_fkey"
FOREIGN KEY ("winnerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Contract"
ADD CONSTRAINT "Contract_loserId_fkey"
FOREIGN KEY ("loserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
