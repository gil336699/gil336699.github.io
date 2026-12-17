// Where the shark is, for the cursor flock (src/client/cursorflock.ts), which scatters from it as the fish do. The school
// of fish on About and Contact (src/client/boids.ts) writes it each frame; other pages have no shark (n stays 0).
export const sharkSpots = {
  /** how many sharks */
  n: 0,
  /** x, y of each, in window px */
  xy: new Float32Array(8),
  /** each one's mouth: x, y in window px and how far round it a bite reaches (px) */
  mouth: new Float32Array(12),
}
