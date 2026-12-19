-- Library files can now be videos of any size, so the size no longer fits a 32-bit column.
-- AlterTable
ALTER TABLE "Media" ALTER COLUMN "sizeBytes" SET DATA TYPE BIGINT;
