// Compare the sector's radial baseline with the horizontal axis on screen.
export function radialLabelFlipped(midpointRadians, rotationDegrees) {
  const direction = midpointRadians + rotationDegrees * Math.PI / 180;
  const horizontal = Math.cos(direction);
  // At the vertical boundary, prefer reading upward. Use the same tolerance
  // on either side to avoid floating-point differences across full turns.
  return Math.abs(horizontal) < 1e-9 ? Math.sin(direction) > 0 : horizontal < 0;
}
