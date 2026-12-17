//! ALL SHAPE NUMBERS LIVE HERE. Metres. +Z = nose, +Y = up, +X = the car's left side, ground at y = 0.
//! The car is symmetric, so only the +X half is described.
//!
//! 1. `PROFILE`  - the side view of the car on its centre line, one closed loop.
//! 2. `SECTIONS` - cross-sections along the length: half-width at six heights.
//! 3. `BOW`      - how much the nose, windscreen and tail curve back towards the sides (plan view).
//! 4. `regions()`- outlines of windows, lamps, grille and shut lines, cut out of the body surface.

use crate::cut::{Region, View};
use Tag::*;

pub const LENGTH: f64 = 4.479;
pub const WIDTH: f64 = 1.735;
pub const HEIGHT: f64 = 1.514;
pub const WHEELBASE: f64 = 2.620;
pub const TRACK_FRONT: f64 = 1.504;
pub const TRACK_REAR: f64 = 1.509;

/// Length of the sedan that car3d.js shows today, in its own units. The root node is scaled to it.
pub const VIEWER_LENGTH: f64 = 2.55;

/// Front axle position. Front overhang = LENGTH / 2 - AXLE_FRONT.
pub const AXLE_FRONT: f64 = 1.365;
pub const AXLE_REAR: f64 = AXLE_FRONT - WHEELBASE;

pub const WHEEL_RADIUS: f64 = 0.316; // 195/65 R15
pub const WHEEL_WIDTH: f64 = 0.190;
pub const RIM_RADIUS: f64 = 0.208;
pub const ARCH_RADIUS: f64 = 0.362;
pub const ARCH_CENTRE_Y: f64 = 0.325;
pub const ARCH_INNER_X: f64 = 0.56;
pub const ARCH_FLARE: f64 = 0.009;

/// One control point of the side profile: z, y, edge radius towards the side of the car, sharp corner?
pub struct P(pub f64, pub f64, pub f64, pub bool);

/// Closed loop: underside front -> nose -> bonnet -> windscreen -> roof -> rear glass -> boot -> bumper.
pub const PROFILE: &[P] = &[
    // front bumper
    P(1.680, 0.172, 0.05, true),
    P(1.950, 0.175, 0.13, false),
    P(2.110, 0.188, 0.16, false),
    P(2.180, 0.228, 0.17, false),
    P(2.212, 0.310, 0.17, false),
    P(2.232, 0.430, 0.18, false),
    P(2.2405, 0.500, 0.18, false),
    P(2.228, 0.550, 0.17, false),
    // grille face, leaning back
    P(2.208, 0.650, 0.15, false),
    P(2.186, 0.735, 0.13, false),
    P(2.152, 0.800, 0.11, false),
    P(2.085, 0.850, 0.10, false),
    // bonnet
    P(1.860, 0.915, 0.10, false),
    P(1.600, 0.970, 0.10, false),
    P(1.290, 1.015, 0.08, true),
    // windscreen
    P(1.000, 1.175, 0.05, false),
    P(0.700, 1.330, 0.05, false),
    P(0.420, 1.450, 0.07, false),
    // roof
    P(0.100, 1.500, 0.10, false),
    P(-0.220, 1.514, 0.10, false),
    P(-0.600, 1.500, 0.10, false),
    P(-0.950, 1.442, 0.09, false),
    // rear glass
    P(-1.300, 1.315, 0.07, false),
    P(-1.600, 1.190, 0.06, false),
    P(-1.760, 1.130, 0.07, false),
    // boot lid
    P(-1.950, 1.117, 0.08, false),
    P(-2.130, 1.112, 0.09, true),
    P(-2.160, 1.020, 0.11, false),
    P(-2.174, 0.850, 0.15, false),
    P(-2.186, 0.720, 0.17, false),
    // rear bumper
    P(-2.222, 0.650, 0.17, false),
    P(-2.2405, 0.580, 0.17, false),
    P(-2.228, 0.430, 0.17, false),
    P(-2.185, 0.320, 0.17, false),
    P(-2.090, 0.262, 0.16, false),
    P(-1.900, 0.235, 0.13, false),
    P(-1.600, 0.190, 0.05, true),
];

/// One cross-section: half-widths at sill, lower door, widest line, shoulder, belt (window sill) and roof.
pub struct Section {
    pub z: f64,
    pub belt_y: f64,
    pub half: [f64; 6],
}
const fn s(z: f64, belt_y: f64, half: [f64; 6]) -> Section {
    Section { z, belt_y, half }
}
pub const SILL_Y: f64 = 0.17;
pub const LOWER_Y: f64 = 0.32;
pub const WIDEST_Y: f64 = 0.60;
/// The shoulder sits this far below the belt.
pub const SHOULDER_DROP: f64 = 0.11;
pub const ROOF_Y: f64 = 1.45;

pub const SECTIONS: &[Section] = &[
    //  z      belt_y   sill   lower  widest shoulder belt  roof
    s(-2.24, 1.105, [0.640, 0.720, 0.740, 0.715, 0.660, 0.480]),
    s(-2.05, 1.105, [0.720, 0.790, 0.805, 0.785, 0.720, 0.500]),
    s(-1.80, 1.100, [0.770, 0.828, 0.840, 0.828, 0.755, 0.530]),
    s(-1.50, 1.090, [0.790, 0.842, 0.855, 0.850, 0.785, 0.550]),
    s(-1.20, 1.075, [0.795, 0.843, 0.858, 0.858, 0.803, 0.565]),
    s(-0.80, 1.048, [0.790, 0.841, 0.860, 0.858, 0.813, 0.575]),
    s(-0.40, 1.020, [0.790, 0.840, 0.8675, 0.862, 0.816, 0.580]),
    s(0.00, 0.995, [0.790, 0.840, 0.8675, 0.862, 0.816, 0.580]),
    s(0.40, 0.968, [0.790, 0.840, 0.8675, 0.861, 0.814, 0.578]),
    s(0.80, 0.955, [0.790, 0.841, 0.860, 0.857, 0.810, 0.570]),
    s(1.15, 0.945, [0.795, 0.843, 0.858, 0.853, 0.800, 0.560]),
    s(1.50, 0.935, [0.795, 0.843, 0.855, 0.846, 0.785, 0.550]),
    s(1.80, 0.925, [0.780, 0.835, 0.848, 0.828, 0.765, 0.540]),
    s(2.05, 0.910, [0.740, 0.790, 0.806, 0.785, 0.725, 0.520]),
    s(2.24, 0.900, [0.660, 0.725, 0.745, 0.715, 0.660, 0.500]),
];

/// Plan-view curve: (z, k). A point at half-width x is moved k * x^2 towards the middle of the car.
pub const BOW: &[(f64, f64)] = &[
    (-2.24, -0.26), (-1.75, -0.20), (-1.00, -0.12), (-0.20, 0.0),
    (0.45, 0.12), (1.25, 0.24), (1.80, 0.30), (2.24, 0.36),
];
/// Roof, bonnet and boot fall by CROWN * x^2 towards the sides.
pub const CROWN: f64 = 0.07;

/// What a piece of the body is made of. Everything except `Arch` ends up in the GLB.
#[derive(Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord, Debug)]
pub enum Tag { Paint, Trim, Glass, Headlight, Reflector, Lens, Taillight, TailClear, Grille, Chrome, Arch }

/// How deep each kind of region is sunk into the body.
pub fn recess(t: Tag) -> f64 {
    match t { Grille => 0.030, Glass => 0.005, _ => 0.0 }
}

const SIDE: View = View::Side;
const FRONT: View = View::Front;
const REAR: View = View::Rear;

/// Wheel arch outline (z, y): a 28-sided circle.
pub fn arch_outline(zc: f64) -> Vec<[f64; 2]> {
    (0..28).map(|i| {
        let a = (i as f64 + 0.5) / 28.0 * std::f64::consts::TAU;
        [zc + ARCH_RADIUS * a.cos(), ARCH_CENTRE_Y + ARCH_RADIUS * a.sin()]
    }).collect()
}

/// Regions are applied in order; each one may only cut the materials listed in `over`.
pub fn regions() -> Vec<Region> {
    let mut v: Vec<Region> = Vec::new();
    let add = |v: &mut Vec<Region>, tag, over: &'static [Tag], view, pts: &[[f64; 2]]| v.push(Region::polygon(tag, over, view, pts));

    // Dark lower edge all round, and the underside.
    add(&mut v, Trim, &[Paint], SIDE, &[[-3.0, 0.0], [3.0, 0.0], [3.0, 0.212], [-3.0, 0.212]]);

    // Wheel arches (z, y).
    for zc in [AXLE_FRONT, AXLE_REAR] {
        add(&mut v, Arch, &[Paint, Trim], View::SideOuter(ARCH_INNER_X), &arch_outline(zc));
    }

    // Side windows: one black surround, two panes; the small rear triangle stays black. (z, y)
    add(&mut v, Trim, &[Paint], SIDE, &[
        [0.985, 0.955], [0.900, 1.020], [0.740, 1.130], [0.560, 1.235], [0.380, 1.318], [0.180, 1.372], [-0.060, 1.398],
        [-0.330, 1.400], [-0.580, 1.380], [-0.780, 1.335], [-0.930, 1.270], [-1.060, 1.175], [-1.145, 1.092], [-1.125, 1.077],
        [-0.400, 1.027], [0.400, 0.980],
    ]);
    add(&mut v, Glass, &[Trim], SIDE, &[
        [0.790, 0.983], [0.730, 1.095], [0.560, 1.205], [0.380, 1.290], [0.180, 1.346], [0.020, 1.368], [-0.015, 1.018],
    ]);
    add(&mut v, Glass, &[Trim], SIDE, &[
        [-0.095, 1.023], [-0.070, 1.374], [-0.330, 1.376], [-0.570, 1.357], [-0.750, 1.318], [-0.850, 1.270], [-0.900, 1.077],
    ]);

    // Windscreen and rear glass, looking straight at the pane; points (x, y, z) near the surface. The first point
    // lies across the centre line and closes the half outline.
    let pane = View::Pane([-0.87, 0.44], 1.36);
    v.push(Region::polygon3(Trim, &[Paint], pane, &[
        [-0.1, 1.005, 1.315], [0.30, 1.000, 1.300], [0.55, 0.985, 1.245], [0.680, 0.985, 1.195], [0.720, 1.020, 1.120],
        [0.560, 1.375, 0.440], [0.520, 1.425, 0.370], [0.30, 1.448, 0.385], [-0.1, 1.455, 0.395],
    ], 1.0));
    v.push(Region::polygon3(Glass, &[Trim], pane, &[
        [-0.1, 1.030, 1.250], [0.30, 1.025, 1.235], [0.55, 1.010, 1.185], [0.640, 1.015, 1.145], [0.655, 1.050, 1.090],
        [0.525, 1.360, 0.480], [0.490, 1.405, 0.415], [0.30, 1.428, 0.425], [-0.1, 1.435, 0.430],
    ], 1.0));
    let pane = View::Pane([0.81, 0.31], 1.55);
    v.push(Region::polygon3(Trim, &[Paint], pane, &[
        [-0.1, 1.135, -1.745], [0.30, 1.130, -1.730], [0.55, 1.120, -1.685], [0.625, 1.130, -1.630], [0.640, 1.160, -1.560],
        [0.545, 1.385, -1.000], [0.500, 1.425, -0.930], [0.30, 1.440, -0.925], [-0.1, 1.445, -0.930],
    ], 1.0));
    v.push(Region::polygon3(Glass, &[Trim], pane, &[
        [-0.1, 1.150, -1.700], [0.30, 1.145, -1.685], [0.54, 1.135, -1.640], [0.595, 1.145, -1.600], [0.605, 1.170, -1.540],
        [0.515, 1.375, -1.030], [0.480, 1.410, -0.970], [0.30, 1.425, -0.962], [-0.1, 1.430, -0.967],
    ], 1.0));

    // Grille: slim slot above, deep one below, body-colour bar between them. (x, y)
    add(&mut v, Grille, &[Paint], FRONT, &[[-0.1, 0.738], [0.425, 0.738], [0.455, 0.758], [0.425, 0.790], [0.30, 0.797], [-0.1, 0.800]]);
    add(&mut v, Grille, &[Paint], FRONT, &[[-0.1, 0.530], [0.22, 0.538], [0.325, 0.555], [0.385, 0.595], [0.455, 0.700], [0.440, 0.706], [-0.1, 0.706]]);
    // Lower intake and fog-lamp pockets.
    add(&mut v, Grille, &[Paint], FRONT, &[[-0.1, 0.268], [0.33, 0.275], [0.420, 0.360], [0.405, 0.372], [-0.1, 0.372]]);

    // Headlamp: seen from 42 degrees off the nose. Points are (x, y, z) near the surface.
    let lamp = View::Azimuth(42.0);
    let head = [
        [0.525, 0.605, 2.11], [0.700, 0.598, 2.04], [0.790, 0.635, 1.95], [0.838, 0.735, 1.83], [0.825, 0.872, 1.66],
        [0.800, 0.895, 1.66], [0.710, 0.850, 1.89], [0.605, 0.765, 2.04],
    ];
    v.push(Region::polygon3(Trim, &[Paint], lamp, &head, 1.07));
    v.push(Region::polygon3(Headlight, &[Trim], lamp, &head, 1.0));
    v.push(Region::disc(Reflector, &[Headlight], lamp, [0.742, 0.716, 1.94], 0.083, 16));
    v.push(Region::disc(Lens, &[Reflector], lamp, [0.742, 0.716, 1.94], 0.052, 12));
    v.push(Region::disc(Reflector, &[Headlight], lamp, [0.622, 0.662, 2.07], 0.038, 12));

    // Fog lamp.
    let fog = View::Azimuth(30.0);
    v.push(Region::disc(Trim, &[Paint], fog, [0.690, 0.390, 2.02], 0.048, 12));
    v.push(Region::disc(Reflector, &[Trim], fog, [0.690, 0.390, 2.02], 0.036, 10));

    // Tail lamp: tall, wraps round the corner.
    let tail = View::Azimuth(135.0);
    let t = [
        [0.555, 0.748, -2.10], [0.585, 1.025, -2.07], [0.615, 1.038, -2.03], [0.755, 1.034, -1.90], [0.775, 1.015, -1.89],
        [0.800, 0.830, -1.93], [0.765, 0.760, -1.99], [0.700, 0.742, -2.04],
    ];
    v.push(Region::polygon3(Taillight, &[Paint], tail, &t, 1.0));
    for (lo, hi) in [(0.832, 0.878), (0.906, 0.952)] {
        let c = [[0.592, lo, -2.08], [0.598, hi, -2.07], [0.735, hi, -1.95], [0.745, lo, -1.97]];
        v.push(Region::polygon3(TailClear, &[Taillight], tail, &c, 1.0));
    }

    // Chrome strip on the rear bumper, over the number plate.
    v.push(Region::polygon(Chrome, &[Paint], REAR, &[[-0.1, 0.590], [0.43, 0.590], [0.43, 0.612], [-0.1, 0.612]]));

    // Shut lines.
    let w = 0.0045;
    v.extend(Region::line(Trim, &[Paint], SIDE, w, &[[0.985, 0.955], [1.000, 0.800], [0.985, 0.320], [0.960, 0.285], [-0.760, 0.285]]));
    v.extend(Region::line(Trim, &[Paint], SIDE, w, &[[-0.055, 1.015], [-0.060, 0.285]]));
    v.extend(Region::line(Trim, &[Paint], SIDE, w, &[[-1.140, 1.088], [-1.165, 1.000], [-1.145, 0.900], [-1.070, 0.770], [-0.920, 0.590], [-0.830, 0.420], [-0.795, 0.320], [-0.760, 0.285]]));
    // Bonnet: front edge and the line along the wing.
    v.extend(Region::line(Trim, &[Paint], FRONT, w, &[[-0.1, 0.846], [0.35, 0.838], [0.590, 0.812]]));
    v.extend(Region::line(Trim, &[Paint], View::TopAbove(0.80), w, &[[0.705, 1.86], [0.735, 1.50], [0.745, 1.24]]));
    // Boot lid and rear bumper.
    v.extend(Region::line(Trim, &[Paint], REAR, w, &[[-0.1, 0.672], [0.530, 0.672], [0.540, 0.740], [0.568, 1.060]]));
    v.extend(Region::line(Trim, &[Paint], SIDE, w, &[[-1.570, 0.620], [-1.700, 0.712], [-1.960, 0.738]]));
    v.extend(Region::line(Trim, &[Paint], SIDE, w, &[[1.665, 0.555], [1.760, 0.600], [1.930, 0.618]]));
    v
}

/// Base colour (sRGB hex), metalness, roughness. Change `paint` to repaint the car.
pub const MATERIALS: &[(&str, u32, f32, f32)] = &[
    ("paint", 0xF3F4F3, 0.0, 0.38),
    ("glass", 0x1C242C, 0.0, 0.12),
    ("rubber", 0x1E1F21, 0.0, 0.92),
    ("trim", 0x25272A, 0.0, 0.65),
    ("chrome", 0xC3C8CD, 0.35, 0.30),
    ("headlight", 0x7F8B97, 0.10, 0.18),
    ("lens", 0xDDE5EA, 0.0, 0.10),
    ("plate", 0xF4F5F5, 0.0, 0.50),
    ("taillight", 0xB3161C, 0.0, 0.25),
];
