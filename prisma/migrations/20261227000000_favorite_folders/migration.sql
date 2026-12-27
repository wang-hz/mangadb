BEGIN;
-- CreateTable
CREATE TABLE "favorite_folder" (
    "uuid" TEXT NOT NULL,
    "user_uuid" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "favorite_folder_pkey" PRIMARY KEY ("uuid")
);

-- CreateTable
CREATE TABLE "favorite_folder_item" (
    "user_uuid" TEXT NOT NULL,
    "folder_uuid" TEXT NOT NULL,
    "manga_uuid" TEXT NOT NULL,

    CONSTRAINT "favorite_folder_item_pkey" PRIMARY KEY ("user_uuid","folder_uuid","manga_uuid")
);

-- CreateIndex
CREATE UNIQUE INDEX "favorite_folder_user_uuid_uuid_key" ON "favorite_folder"("user_uuid", "uuid");

-- CreateIndex
CREATE UNIQUE INDEX "favorite_folder_user_uuid_name_key" ON "favorite_folder"("user_uuid", "name");

-- CreateIndex
CREATE INDEX "favorite_folder_item_user_uuid_manga_uuid_idx" ON "favorite_folder_item"("user_uuid", "manga_uuid");

-- AddForeignKey
ALTER TABLE "favorite_folder" ADD CONSTRAINT "favorite_folder_user_uuid_fkey" FOREIGN KEY ("user_uuid") REFERENCES "user"("uuid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "favorite_folder_item" ADD CONSTRAINT "favorite_folder_item_user_uuid_folder_uuid_fkey" FOREIGN KEY ("user_uuid", "folder_uuid") REFERENCES "favorite_folder"("user_uuid", "uuid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "favorite_folder_item" ADD CONSTRAINT "favorite_folder_item_user_uuid_manga_uuid_fkey" FOREIGN KEY ("user_uuid", "manga_uuid") REFERENCES "manga_favorite"("user_uuid", "manga_uuid") ON DELETE CASCADE ON UPDATE CASCADE;

-- Preserve the sync timestamps and removal records in manga_favorite.
INSERT INTO "favorite_folder" ("uuid", "user_uuid", "name")
SELECT gen_random_uuid()::text, "user_uuid", 'Default'
FROM "manga_favorite" WHERE "favorite"
GROUP BY "user_uuid";

INSERT INTO "favorite_folder_item" ("user_uuid", "folder_uuid", "manga_uuid")
SELECT f."user_uuid", d."uuid", f."manga_uuid"
FROM "manga_favorite" f
JOIN "favorite_folder" d ON d."user_uuid" = f."user_uuid"
WHERE f."favorite";

COMMIT;
