// Public hook for a corridor guide's appearance. The default is a no-op:
// every partner keeps the ordinary floating bug sprite. A private overlay
// may decorate a partner with `{ lifesize, sprite, height, aspect }` and/or
// return a custom mesh from buildGuideMesh. This module must stay art-agnostic.
export function decorateGuide(bug) {
  return bug || null;
}

/** Return a custom mesh, or null to use the default bug billboard (or the generic life-size billboard when `bug.lifesize` is set). */
export function buildGuideMesh(_bug) {
  return null;
}
