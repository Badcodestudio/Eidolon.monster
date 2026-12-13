import { Artwork, ARTWORK_GALLERY } from '@/data/artworks';

// The browser-only "community" list is retired. It seeded invented authors and like counts and only ever
// lived in one browser. Real sharing is in the database (the "community" function) and every picture a person
// makes is already saved to their account (see the Gallery page). These helpers stay so the pages that still
// import them keep working, but they no longer store or invent anything.

export function getCommunityArtworks(): Artwork[] {
  return [];
}

export function saveArtworkToCommunity(artwork: Omit<Artwork, 'id' | 'likes' | 'author'> & { author?: string }): Artwork {
  return { ...artwork, id: `local-${Date.now()}`, likes: 0, author: artwork.author || '' };
}

export function getAllGalleryArtworks(): Artwork[] {
  return ARTWORK_GALLERY;
}
