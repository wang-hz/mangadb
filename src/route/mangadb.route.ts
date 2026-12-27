import { favoritesController } from '@/controller/favorites.controller';
import { readingProgressController } from '@/controller/reading-progress.controller';
import { MangadbController } from '@/controller/mangadb.controller';
import { requireAdmin } from '@/middleware/auth';
import { Router, type NextFunction, type Request, type Response } from 'express';

const router = Router();
const mangadbController = new MangadbController();

function favoriteSession(req: Request, res: Response, next: NextFunction) {
  res.set('Cache-Control', 'private, no-store');
  res.vary('X-MangaDB-User');
  const expectedUser = req.get('X-MangaDB-User');
  if (expectedUser && expectedUser !== req.user?.uuid) {
    res.status(403).json({ error: 'Favorites session changed' }); return;
  }
  next();
}

function favoriteFilterSession(req: Request, res: Response, next: NextFunction) {
  if (req.query.favoriteOnly === 'true' || req.query.favoriteFolderUuid !== undefined) {
    favoriteSession(req, res, next);
    return;
  }
  next();
}

// The assertion prevents an old browser tab's queue from following a changed cookie.
router.use('/reading-progress', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.vary('X-MangaDB-User');
  const expectedUser = req.get('X-MangaDB-User');
  if (expectedUser && expectedUser !== req.user?.uuid) {
    res.status(403).json({ error: 'Reading progress session changed' }); return;
  }
  next();
});
router.get('/reading-progress', readingProgressController.list);
router.get('/reading-progress/:uuid', readingProgressController.get);
router.post('/reading-progress', readingProgressController.submit);

router.use('/favorites', favoriteSession);
router.get('/favorites/folders', favoritesController.folders);
router.get('/favorites/folders/:uuid', favoritesController.folders);
router.post('/favorites/folders', favoritesController.saveFolder);
router.patch('/favorites/folders/:uuid', favoritesController.saveFolder);
router.delete('/favorites/folders/:uuid', favoritesController.deleteFolder);
router.get('/favorites', favoritesController.list);
router.post('/favorites', favoritesController.submit);
router.post('/favorites/import', favoritesController.importMangas);

router.get('/mangas', favoriteFilterSession, mangadbController.getMangasByPage);
router.get('/mangas/:uuid', mangadbController.getMangaByUuid);
router.patch('/mangas/:uuid', requireAdmin, mangadbController.updateManga);
router.get('/mangas/:uuid/folder-files', requireAdmin, mangadbController.getMangaFolderFiles);
router.put('/mangas/:uuid/pages', requireAdmin, mangadbController.updateMangaPages);
router.post('/mangas/:uuid/tags', requireAdmin, mangadbController.createMangaTags);
router.delete('/mangas/:uuid/tags/:tagUuid', requireAdmin, mangadbController.deleteMangaTag);
router.get('/tags/:uuid/mangas', mangadbController.getMangasByTagUuid);
router.post('/tags/:uuid/batch-add-tag', requireAdmin, mangadbController.batchAddTagToMangasByTag);
router.post('/tags/:uuid/batch-set-publish-date', requireAdmin, mangadbController.batchSetPublishDateByTag);
router.patch('/tags/:uuid', requireAdmin, mangadbController.updateTag);
router.delete('/tags/:uuid', requireAdmin, mangadbController.deleteTag);
router.get('/tags/:uuid', mangadbController.getTagByUuid);
router.get('/tags', favoriteFilterSession, mangadbController.getTagsByPage);
router.post('/tags', requireAdmin, mangadbController.createTag);
router.get('/tag_types', mangadbController.getTagTypesByPage);

export default router;
