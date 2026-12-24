CREATE TABLE "PasscodeEnrollment" (
    "id" VARCHAR(191) NOT NULL,
    "role" "UserRole" NOT NULL,
    "codeHash" CHAR(64) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "redeemedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PasscodeEnrollment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PasscodeEnrollment_role_key" ON "PasscodeEnrollment"("role");
CREATE UNIQUE INDEX "PasscodeEnrollment_codeHash_key" ON "PasscodeEnrollment"("codeHash");
