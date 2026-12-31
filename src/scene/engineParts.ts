import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CYLINDERS } from '../engine/model';

/**
 * The engine's breathing and timing parts, drawn round the moving engine in its own units: x across the car
 * (the car's right is -x), y up, z forward. What they are and roughly where they sit is in docs/FACTS.md; their
 * shapes, sizes and the pipes between them are drawn for clarity, not measured.
 */

/** The car is built 100 units long; this scales it so the engine, drawn at its own size, fits the engine bay. */
export const CAR_SCALE = 0.273;

export interface PartTag {
  label: string;
  /** Where the name is pinned, in the engine's units. */
  at: [number, number, number];
  /** The engine sheets of the story (as in `CAMERA_KEYS`) where the name shows. */
  sheets: readonly number[];
}

/** Each part's name, where it goes, and the sheets it is named on: at most two names a sheet, so a phone's small drawing still shows. */
export const PART_TAGS = {
  intercooler: { label: 'Intercooler', at: [0.55, 1.75, -0.2], sheets: [1, 5] },
  intake: { label: 'Intake manifold', at: [-1.0, 1.2, 0.95], sheets: [1, 2] },
  timing: { label: 'Timing belt cover', at: [2.65, -0.45, 1.3], sheets: [3] },
  turbo: { label: 'Turbo', at: [-1.2, -0.45, -2.3], sheets: [4, 5] },
} as const satisfies Record<string, PartTag>;

export type EnginePart = keyof typeof PART_TAGS;
export const PART_NAMES = Object.keys(PART_TAGS) as EnginePart[];

/** Whether a part's name shows at this scroll position, in sheets of the story: on its sheets, and not between them. */
export function tagShown(tag: PartTag, sheet: number): boolean {
  return tag.sheets.some((s) => Math.abs(sheet - s) < 0.3);
}

export interface PartMaterials {
  alloy: THREE.Material;
  steel: THREE.Material;
  casting: THREE.Material;
  pipe: THREE.Material;
  ghost: THREE.Material;
  line: THREE.LineBasicMaterial;
  soft: THREE.LineBasicMaterial;
  hull: THREE.Material;
}

export interface EngineParts {
  group: THREE.Group;
  /** The middle of each part, in the engine's units, for checking where it sits. */
  centres: Record<EnginePart, THREE.Vector3>;
}

/** The top-mount intercooler: under the bonnet scoop, on top of the engine, its front a little lower, as the bonnet is. */
const INTERCOOLER = { centre: new THREE.Vector3(0, 1.5, -0.55), tilt: 0.12, width: 1.7, depth: 1.0, thick: 0.16 };
const TURBO = new THREE.Vector3(-1.2, 0.15, -1.75);
const PLENUM = new THREE.Vector3(0, 1.0, 0.1);
const COVER_Z = 1.16;

export function createEngineParts(mat: PartMaterials): EngineParts {
  const group = new THREE.Group();
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const curve = (points: THREE.Vector3[]) => new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.35);
  /** One draw for all of `pieces`, in `fill`, with the drawing's ink edges as a second. */
  function solid(pieces: THREE.BufferGeometry[], fill: THREE.Material, line: THREE.LineBasicMaterial | null = mat.line): THREE.Mesh {
    const geometry = mergeGeometries(pieces.map((p) => (p.index ? p.toNonIndexed() : p)));
    const mesh = new THREE.Mesh(geometry, fill);
    if (line) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 25), line));
    group.add(mesh);
    return mesh;
  }
  /** Pipes as the headers are drawn: metal, with an outline from a slightly larger tube seen from inside. */
  function pipes(paths: THREE.Curve<THREE.Vector3>[], radius: number): void {
    group.add(new THREE.Mesh(mergeGeometries(paths.map((p) => new THREE.TubeGeometry(p, 40, radius, 10))), mat.pipe));
    group.add(new THREE.Mesh(mergeGeometries(paths.map((p) => new THREE.TubeGeometry(p, 40, radius + 0.018, 10))), mat.hull));
  }
  const at = (g: THREE.BufferGeometry, x: number, y: number, z: number) => g.translate(x, y, z);
  const alongX = (r: number, len: number, seg = 28) => new THREE.CylinderGeometry(r, r, len, seg).rotateZ(Math.PI / 2);
  const alongZ = (r: number, len: number, seg = 28) => new THREE.CylinderGeometry(r, r, len, seg).rotateX(Math.PI / 2);

  // Intercooler: a see-through core with its fins drawn as lines, between two cast end tanks.
  const cooler = new THREE.Group();
  cooler.position.copy(INTERCOOLER.centre);
  cooler.rotation.x = INTERCOOLER.tilt;
  group.add(cooler);
  const { width, depth, thick } = INTERCOOLER;
  const core = new THREE.BoxGeometry(width, thick, depth);
  const coreMesh = new THREE.Mesh(core, mat.ghost);
  coreMesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(core), mat.line));
  const fins: number[] = [];
  for (let x = -width / 2 + 0.08; x < width / 2 - 0.04; x += 0.08) fins.push(x, thick / 2, -depth / 2, x, thick / 2, depth / 2);
  const finLines = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(fins, 3));
  coreMesh.add(new THREE.LineSegments(finLines, mat.soft));
  cooler.add(coreMesh);
  const tanks = solid([at(new THREE.BoxGeometry(0.16, 0.24, depth + 0.04), -width / 2 - 0.08, 0, 0), at(new THREE.BoxGeometry(0.16, 0.24, depth + 0.04), width / 2 + 0.08, 0, 0)], mat.alloy);
  cooler.add(tanks);
  cooler.updateMatrix();
  const onCooler = (x: number, y: number, z: number) => v(x, y, z).applyMatrix4(cooler.matrix);

  // Intake manifold: a plenum along the top of the engine, see-through like the rest of the casings so the crank
  // shows from above, and a runner down to each cylinder's head.
  solid([at(new THREE.BoxGeometry(0.42, 0.3, 1.7), PLENUM.x, PLENUM.y, PLENUM.z)], mat.ghost);
  const runners = CYLINDERS.map((c) =>
    curve([v(c.side * 0.18, 1.02, c.z), v(c.side * 0.9, 1.06, c.z), v(c.side * 1.55, 0.96, c.z), v(c.side * 1.92, 0.6, c.z)]),
  );

  // Turbocharger, behind the right bank: the hot turbine housing, the centre section and the compressor.
  solid([at(alongX(0.3, 0.26), TURBO.x - 0.2, TURBO.y, TURBO.z), at(alongX(0.13, 0.2), TURBO.x + 0.03, TURBO.y, TURBO.z)], mat.pipe);
  solid([at(alongX(0.34, 0.24), TURBO.x + 0.25, TURBO.y, TURBO.z), at(alongX(0.17, 0.2), TURBO.x + 0.47, TURBO.y, TURBO.z)], mat.alloy);
  // The compressor's air up to the intercooler, and the cooled air down to the manifold. How the exhaust reaches
  // the turbine is not drawn: the headers' collector moves with the header switch.
  const charge = [
    curve([v(TURBO.x + 0.25, TURBO.y + 0.34, TURBO.z), v(TURBO.x + 0.25, 1.1, TURBO.z + 0.1), onCooler(-width / 2 - 0.08, 0, -depth / 2 - 0.02).add(v(0, 0, -0.1))]),
    curve([onCooler(width / 2 + 0.08, 0, -depth / 2 - 0.02).add(v(0, 0, -0.1)), v(0.55, 1.35, -1.05), v(0.12, 1.15, -0.72)]),
  ];
  pipes(charge, 0.1);
  pipes(runners, 0.085);

  // Timing belt cover at the front: over each head's two cam pulleys and the crank's, drawn see-through like the
  // casing, with the pulleys and the belt inside it.
  const outline = new THREE.Shape();
  outline.moveTo(-1.95, 0.67);
  outline.absarc(-1.95, 0.05, 0.62, Math.PI / 2, (3 * Math.PI) / 2, false);
  outline.lineTo(-0.48, -0.28);
  outline.absarc(0, 0, 0.55, Math.PI + 0.54, 2 * Math.PI - 0.54, false);
  outline.lineTo(1.95, -0.57);
  outline.absarc(1.95, 0.05, 0.62, -Math.PI / 2, Math.PI / 2, false);
  outline.lineTo(0.5, 0.3);
  outline.lineTo(-0.5, 0.3);
  outline.closePath();
  const cover = new THREE.ExtrudeGeometry(outline, { depth: 0.1, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, COVER_Z);
  const coverMesh = new THREE.Mesh(cover, mat.ghost);
  coverMesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(cover, 25), mat.line));
  group.add(coverMesh);
  const pulleys = [-1, 1].flatMap((side) => [at(alongZ(0.22, 0.05), side * 1.95, 0.3, COVER_Z + 0.05), at(alongZ(0.22, 0.05), side * 1.95, -0.2, COVER_Z + 0.05)]);
  solid([...pulleys, at(alongZ(0.17, 0.05), 0, 0, COVER_Z + 0.05)], mat.steel);
  const belt = new THREE.CatmullRomCurve3(
    [v(0, -0.18, 0), v(-1.0, -0.36, 0), v(-1.95, -0.43, 0), v(-2.18, -0.2, 0), v(-2.18, 0.3, 0), v(-1.95, 0.53, 0), v(-1.7, 0.3, 0), v(-1.0, 0.1, 0), v(0, 0.18, 0), v(1.0, 0.1, 0), v(1.7, 0.3, 0), v(1.95, 0.53, 0), v(2.18, 0.3, 0), v(2.18, -0.2, 0), v(1.95, -0.43, 0), v(1.0, -0.36, 0)],
    true,
  );
  const beltLine = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(belt.getPoints(120)), mat.line);
  beltLine.position.z = COVER_Z + 0.05;
  group.add(beltLine);

  return {
    group,
    centres: { intercooler: INTERCOOLER.centre.clone(), intake: PLENUM.clone(), turbo: TURBO.clone(), timing: v(0, 0, COVER_Z + 0.05) },
  };
}
