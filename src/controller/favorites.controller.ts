import type { Request, Response } from 'express';
import { Prisma } from '@/generated/prisma/client';
import { favoriteFolderService, FolderNotFoundError } from '@/service/favorite-folder.service';
import { favoritesService } from '@/service/favorites.service';
import { favoriteBatchSchema, favoriteImportSchema, folderNameSchema } from '@/type/favorites';

function handleFolderError(error: unknown, res: Response) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') { res.status(409).json({ error: 'Folder name already exists' }); return; }
    if (error.code === 'P2025') { res.status(404).json({ error: 'Folder not found' }); return; }
  }
  throw error;
}

export const favoritesController = {
  async folders(req: Request, res: Response) {
    const folders = await favoriteFolderService.list(req.user!.uuid, req.params.uuid);
    if (!req.params.uuid) { res.json(folders); return; }
    if (!folders.length) { res.status(404).json({ error: 'Folder not found' }); return; }
    res.json(folders[0]);
  },

  async saveFolder(req: Request, res: Response) {
    const parsed = folderNameSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return; }
    const userUuid = req.user!.uuid;
    try {
      if (req.params.uuid) {
        res.json(await favoriteFolderService.rename(userUuid, req.params.uuid, parsed.data.name));
      } else {
        res.status(201).json(await favoriteFolderService.create(userUuid, parsed.data.name));
      }
    } catch (error) {
      handleFolderError(error, res);
    }
  },

  async deleteFolder(req: Request, res: Response) {
    try {
      await favoriteFolderService.delete(req.user!.uuid, req.params.uuid);
      res.sendStatus(204);
    } catch (error) {
      handleFolderError(error, res);
    }
  },

  async list(req: Request, res: Response) {
    res.json(await favoritesService.list(req.user!.uuid));
  },

  async submit(req: Request, res: Response) {
    const parsed = favoriteBatchSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return; }
    try {
      res.json(await favoritesService.submit(req.user!.uuid, parsed.data.operations));
    } catch (error) {
      if (error instanceof FolderNotFoundError) { res.status(404).json({ error: 'Folder not found' }); return; }
      if (!(error instanceof RangeError)) throw error;
      res.status(409).json({ error: error.message, serverTime: new Date().toISOString() });
    }
  },

  async importMangas(req: Request, res: Response) {
    const parsed = favoriteImportSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return; }
    await favoritesService.importMangas(req.user!.uuid, parsed.data.mangaUuids);
    res.sendStatus(204);
  },
};
