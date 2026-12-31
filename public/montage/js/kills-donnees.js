// Les kills gardés avec un fichier. Sans page : se teste seul.
/** Kills d'un passage du fichier, dans l'ordre : [{ t, genre, nom, main }], t en secondes dans le fichier. */
export const killsDe = (m, de = 0, a = Infinity) => (m?.kills?.l ?? []).filter((k) => k.t >= de - 0.01 && k.t <= a + 0.01);
