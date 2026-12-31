/**
 * The drawing sheet's shot, handed to the Safari stage as the car drives off, so the drive-off and the start
 * are one shot: the drawing's car leaves its sheet and the stage's own car takes its place. Types only: the
 * page and the game's chunk both read this, and neither pulls the other in.
 */
export interface Handoff {
  /** Where the drawing's camera was, and the point it looked at, in the car model's own frame and units (+z to the front, -x to its right, y up). */
  eye: readonly [number, number, number];
  target: readonly [number, number, number];
  /** The drawing's lens, in degrees, and how far its picture was shifted off centre, as shares of the screen's width and height. */
  fov: number;
  shift: readonly [number, number];
  /** How fast the car was pulling away, and how far its wheels had turned, in model units. */
  speed: number;
  rolled: number;
  /** Put the drawing's car back on its sheet. */
  giveBack(): void;
}
