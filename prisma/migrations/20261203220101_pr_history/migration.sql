-- CreateTable
CREATE TABLE "PrHistory" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "source" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PrHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PrHistory_userId_field_at_idx" ON "PrHistory"("userId", "field", "at");

-- AddForeignKey
ALTER TABLE "PrHistory" ADD CONSTRAINT "PrHistory_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
