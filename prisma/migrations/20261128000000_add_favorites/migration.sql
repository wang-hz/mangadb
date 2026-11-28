-- CreateTable
CREATE TABLE "manga_favorite" (
    "user_uuid" TEXT NOT NULL,
    "manga_uuid" TEXT NOT NULL,
    "favorite" BOOLEAN NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "operation_id" TEXT NOT NULL,

    CONSTRAINT "manga_favorite_pkey" PRIMARY KEY ("user_uuid","manga_uuid")
);

-- CreateTable
CREATE TABLE "tag_favorite" (
    "user_uuid" TEXT NOT NULL,
    "tag_uuid" TEXT NOT NULL,
    "favorite" BOOLEAN NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "operation_id" TEXT NOT NULL,

    CONSTRAINT "tag_favorite_pkey" PRIMARY KEY ("user_uuid","tag_uuid")
);

-- CreateIndex
CREATE INDEX "manga_favorite_manga_uuid_idx" ON "manga_favorite"("manga_uuid");

-- CreateIndex
CREATE INDEX "tag_favorite_tag_uuid_idx" ON "tag_favorite"("tag_uuid");

-- AddForeignKey
ALTER TABLE "manga_favorite" ADD CONSTRAINT "manga_favorite_user_uuid_fkey" FOREIGN KEY ("user_uuid") REFERENCES "user"("uuid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manga_favorite" ADD CONSTRAINT "manga_favorite_manga_uuid_fkey" FOREIGN KEY ("manga_uuid") REFERENCES "manga"("uuid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tag_favorite" ADD CONSTRAINT "tag_favorite_user_uuid_fkey" FOREIGN KEY ("user_uuid") REFERENCES "user"("uuid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tag_favorite" ADD CONSTRAINT "tag_favorite_tag_uuid_fkey" FOREIGN KEY ("tag_uuid") REFERENCES "tag"("uuid") ON DELETE CASCADE ON UPDATE CASCADE;
