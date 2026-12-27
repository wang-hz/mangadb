import { z } from 'zod';

export const folderNameSchema = z.object({
  name: z.string().trim().min(1).max(100),
}).strict();

const favoriteOperationSchema = z.object({
  kind: z.enum(['manga', 'tag']),
  uuid: z.string().uuid(),
  favorite: z.boolean(),
  folderUuids: z.array(z.string().uuid()).optional(),
  updatedAt: z.iso.datetime({ precision: 3 }).refine(value => !value.startsWith('0000'), 'Invalid year'),
  operationId: z.string().uuid().transform(value => value.toLowerCase()),
}).strict().refine(({ kind, favorite, folderUuids }) =>
  folderUuids === undefined || (kind === 'manga' && favorite === (folderUuids.length > 0)),
  'Only manga favorites accept folders, and the selection must match the favorite flag',
);

export const favoriteBatchSchema = z.object({
  operations: z.array(favoriteOperationSchema).min(1).max(100),
}).strict();

export const favoriteImportSchema = z.object({
  mangaUuids: z.array(z.string().uuid()).min(1).max(100),
}).strict();

export type FavoriteOperation = z.infer<typeof favoriteOperationSchema>;
