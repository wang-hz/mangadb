import { z } from 'zod';

const favoriteOperationSchema = z.object({
  kind: z.enum(['manga', 'tag']),
  uuid: z.string().uuid(),
  favorite: z.boolean(),
  updatedAt: z.iso.datetime({ precision: 3 }).refine(value => !value.startsWith('0000'), 'Invalid year'),
  operationId: z.string().uuid().transform(value => value.toLowerCase()),
}).strict();

export const favoriteBatchSchema = z.object({
  operations: z.array(favoriteOperationSchema).min(1).max(100),
}).strict();

export const favoriteImportSchema = z.object({
  mangaUuids: z.array(z.string().uuid()).min(1).max(100),
}).strict();

export type FavoriteOperation = z.infer<typeof favoriteOperationSchema>;
