import type { Request, Response } from 'express';
import { favoritesService } from '@/service/favorites.service';
import { favoriteBatchSchema, favoriteImportSchema } from '@/type/favorites';

export const favoritesController = {
  async list(req: Request, res: Response) {
    res.json(await favoritesService.list(req.user!.uuid));
  },

  async submit(req: Request, res: Response) {
    const parsed = favoriteBatchSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return; }
    try {
      res.json(await favoritesService.submit(req.user!.uuid, parsed.data.operations));
    } catch (error) {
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
