# Catalog Search, Sorting, and Local State

## Query ownership

- Title search and sorting are part of the manga library's server query and its
  paginated React Query key.
- The manga library and tag list each have a favorites filter that the server
  applies before pagination. The filter combines with search and sort, plus
  tag type on the tag list. Its selection starts off on a new screen visit.
- Legacy saved catalog filter fields are ignored.
- Reading progress, favorites, and download state remain visible on manga cards.
- Stable manga UUIDs are used to deduplicate shifting offset pages.
- Tag details use the same sort controls as the manga library: recently updated,
  recently added, and publication date, with ascending/descending order. The tag
  UUID, search, sort field, and order are included in the paginated query key.
  Sort choices belong to the current tag screen only, default to updated time
  descending on a new visit, and survive opening a manga or reader and returning.

## Persistence and privacy

The last library search and sort state is stored per normalized server URL and
user UUID using the existing catalog storage format. The mobile favorites
snapshot and pending changes are stored separately by the same identity. The
authenticated server shares favorites with clients signed in to that identity.

Favorites changed offline are saved and sent after reconnecting. When two
devices change the same item, the server keeps the operation with the later
timestamp and uses the operation UUID for ties. Existing mobile manga favorites
are imported on upgrade. The import adds only entries without a server record, so
an old device cannot restore a favorite canceled elsewhere.

## Recent searches

Recent-search history is intentionally omitted. Retaining the single current
search provides continuity without accumulating sensitive title queries or
requiring another history-clearing surface. The search field can be cleared
directly.
