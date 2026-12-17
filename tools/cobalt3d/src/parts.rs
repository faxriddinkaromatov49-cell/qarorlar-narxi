//! Parts that are not cut from the body: wheels, mirrors, door handles, number plates, aerial.

use crate::glb::MeshBuf;
use crate::shape::*;
use glam::DVec3;
use std::f64::consts::TAU;

/// Turned part round the X axis. `prof` is (x, radius) from the inner to the outer side; normals are smoothed
/// along the profile except at points marked sharp.
fn lathe(m: &mut MeshBuf, prof: &[(f64, f64, bool)], n: usize) {
    let dir = |a: f64| DVec3::new(0.0, a.sin(), a.cos());
    let seg = |k: usize| { let (a, b) = (prof[k], prof[k + 1]); let (dx, dr) = (b.0 - a.0, b.1 - a.1); let l = dx.hypot(dr); (-dr / l, dx / l) };
    for k in 0..prof.len() - 1 {
        let flat = seg(k);
        let mix = |o: Option<(f64, f64)>, sharp: bool| match o { Some(o) if !sharp => (flat.0 + o.0, flat.1 + o.1), _ => flat };
        let na = mix(if k > 0 { Some(seg(k - 1)) } else { None }, prof[k].2);
        let nb = mix(if k + 2 < prof.len() { Some(seg(k + 1)) } else { None }, prof[k + 1].2);
        for i in 0..n {
            let (d0, d1) = (dir(i as f64 / n as f64 * TAU), dir((i + 1) as f64 / n as f64 * TAU));
            let p = |q: (f64, f64, bool), d: DVec3| DVec3::X * q.0 + d * q.1;
            let nn = |q: (f64, f64), d: DVec3| (DVec3::X * q.0 + d * q.1).normalize();
            let (a, b) = (prof[k], prof[k + 1]);
            if a.1 > 0.0 { m.tri([p(a, d0), p(b, d1), p(a, d1)], [nn(na, d0), nn(nb, d1), nn(na, d1)]); }
            if b.1 > 0.0 { m.tri([p(a, d0), p(b, d0), p(b, d1)], [nn(na, d0), nn(nb, d0), nn(nb, d1)]); }
        }
    }
}

/// Tyre, centred on its axle, outer side towards +X.
pub fn tyre() -> MeshBuf {
    let (w, r, i) = (WHEEL_WIDTH / 2.0, WHEEL_RADIUS, RIM_RADIUS);
    let mut m = MeshBuf::default();
    lathe(&mut m, &[
        (-w * 0.80, i, true), (-w, (r + i) / 2.0, false), (-w * 0.80, r * 0.975, false), (-w * 0.55, r, true),
        (w * 0.55, r, true), (w * 0.80, r * 0.975, false), (w, (r + i) / 2.0, false), (w * 0.80, i, true),
    ], 28);
    m
}

/// Rim: (bright parts, dark parts).
pub fn rim() -> (MeshBuf, MeshBuf) {
    let (w, r) = (WHEEL_WIDTH / 2.0, RIM_RADIUS);
    let (mut bright, mut dark) = (MeshBuf::default(), MeshBuf::default());
    lathe(&mut bright, &[(w * 0.80, r, true), (w * 0.86, r * 0.96, false), (w * 0.72, r * 0.885, true), (w * 0.30, r * 0.87, true)], 28);
    lathe(&mut dark, &[(w * 0.30, r * 0.87, true), (w * 0.22, 0.0, true)], 28);
    lathe(&mut dark, &[(-w * 0.80, 0.0, true), (-w * 0.80, r, true)], 28);
    lathe(&mut bright, &[(w * 0.30, 0.050, true), (w * 0.62, 0.048, false), (w * 0.74, 0.030, false), (w * 0.76, 0.0, true)], 16);
    // Eight spokes, symmetric front to back so the same mesh serves both sides of the car.
    let n = 8;
    for s in 0..n {
        let a = s as f64 / n as f64 * TAU;
        let (d, t) = (DVec3::new(0.0, a.sin(), a.cos()), DVec3::new(0.0, a.cos(), -a.sin()));
        let (r0, r1, h0, h1) = (0.040, r * 0.90, 0.016, 0.030);
        let p = |rad: f64, side: f64, x: f64| DVec3::X * x + d * rad + t * side;
        let (top0, top1, low) = (w * 0.66, w * 0.70, w * 0.28);
        let (a0, a1, b0, b1) = (p(r0, -h0, top0), p(r0, h0, top0), p(r1, -h1, top1), p(r1, h1, top1));
        let (c0, c1, e0, e1) = (p(r0, -h0, low), p(r0, h0, low), p(r1, -h1, low), p(r1, h1, low));
        for q in [[a0, b0, b1, a1], [c0, e0, b0, a0], [a1, b1, e1, c1]] {
            let out = if (q[1] - q[0]).cross(q[2] - q[0]).dot((q[0] + q[2]) / 2.0 - p((r0 + r1) / 2.0, 0.0, low)) > 0.0 { q } else { [q[3], q[2], q[1], q[0]] };
            bright.flat([out[0], out[1], out[2]]);
            bright.flat([out[0], out[2], out[3]]);
        }
    }
    (bright, dark)
}

/// Rounded box (superellipsoid) in both halves of the car.
fn pebble(m: &mut MeshBuf, c: DVec3, r: DVec3, e: f64, n: usize, rows: usize, shape: impl Fn(DVec3) -> DVec3) {
    let pw = |v: f64| v.signum() * v.abs().powf(e);
    let at = |i: usize, j: usize| {
        let (u, v) = (i as f64 / n as f64 * TAU, (j as f64 / rows as f64 - 0.5) * TAU / 2.0);
        let (cu, su, cv, sv) = (u.cos(), u.sin(), if j == 0 || j == rows { 0.0 } else { v.cos() }, v.sin());
        let p = DVec3::new(pw(cv) * pw(cu), pw(sv), pw(cv) * pw(su));
        let q = |v: f64| v.signum() * v.abs().powf(2.0 - e);
        let nn = DVec3::new(q(cv) * q(cu) / r.x, q(sv) / r.y, q(cv) * q(su) / r.z).normalize();
        (c + shape(p * r), nn)
    };
    for i in 0..n { for j in 0..rows {
        let (a, b, c, d) = (at(i, j), at((i + 1) % n, j), at((i + 1) % n, j + 1), at(i, j + 1));
        if j > 0 { m.tri_both([a.0, c.0, b.0], [a.1, c.1, b.1]); }
        if j + 1 < rows { m.tri_both([a.0, d.0, c.0], [a.1, d.1, c.1]); }
    } }
}

/// Door mirrors: (painted shell, dark foot and glass side).
pub fn mirrors() -> (MeshBuf, MeshBuf) {
    let (mut paint, mut dark) = (MeshBuf::default(), MeshBuf::default());
    let c = DVec3::new(0.910, 1.050, 0.800);
    // The shell narrows outwards.
    let taper = |p: DVec3| DVec3::new(p.x, p.y * (1.0 - 1.6 * p.x.max(0.0)), p.z - 0.25 * p.x);
    pebble(&mut paint, c, DVec3::new(0.105, 0.068, 0.060), 0.55, 12, 6, taper);
    pebble(&mut dark, c - DVec3::new(0.006, 0.045, 0.002), DVec3::new(0.094, 0.032, 0.056), 0.55, 10, 6, taper);
    pebble(&mut dark, DVec3::new(0.825, 0.995, 0.810), DVec3::new(0.060, 0.022, 0.045), 0.6, 8, 4, |p| p);
    (paint, dark)
}

/// Door handles, following the body at (z, y).
pub fn handles(body: &crate::body::Body) -> MeshBuf {
    let mut m = MeshBuf::default();
    for (z, y) in [(0.090, 0.880), (-0.890, 0.920)] {
        let mut x = 0.95;
        while body.f(DVec3::new(x, y, z)) > 0.0 { x -= 0.001; }
        pebble(&mut m, DVec3::new(x + 0.006, y, z), DVec3::new(0.022, 0.020, 0.095), 0.7, 10, 4, |p| p);
    }
    m
}

/// Number plates as plain white plates: (plate, dark frame).
pub fn plates(body: &crate::body::Body) -> (MeshBuf, MeshBuf) {
    let (mut white, mut dark) = (MeshBuf::default(), MeshBuf::default());
    for (y, dir) in [(0.425, 1.0), (0.500, -1.0)] {
        // Rest on the most forward point of the bumper behind the plate.
        let mut z: f64 = 0.0;
        for (x, dy) in [(0.0, -0.05), (0.0, 0.0), (0.0, 0.05)] {
            let mut t: f64 = 2.4;
            while body.f(DVec3::new(x, y + dy, t * dir)) > 0.0 { t -= 0.001; }
            z = z.max(t);
        }
        let slab = |m: &mut MeshBuf, hx: f64, hy: f64, z0: f64, z1: f64| {
            let p = |x: f64, yy: f64, z: f64| DVec3::new(x * hx, y + yy * hy, z * dir);
            let mut quad = |q: [DVec3; 4]| { let q = if dir > 0.0 { q } else { [q[3], q[2], q[1], q[0]] }; m.flat([q[0], q[1], q[2]]); m.flat([q[0], q[2], q[3]]); };
            quad([p(-1., -1., z1), p(1., -1., z1), p(1., 1., z1), p(-1., 1., z1)]);
            quad([p(-1., -1., z0), p(-1., 1., z0), p(1., 1., z0), p(1., -1., z0)]);
            quad([p(-1., 1., z1), p(1., 1., z1), p(1., 1., z0), p(-1., 1., z0)]);
            quad([p(-1., -1., z0), p(1., -1., z0), p(1., -1., z1), p(-1., -1., z1)]);
            quad([p(1., -1., z1), p(1., -1., z0), p(1., 1., z0), p(1., 1., z1)]);
            quad([p(-1., -1., z0), p(-1., -1., z1), p(-1., 1., z1), p(-1., 1., z0)]);
        };
        slab(&mut dark, 0.268, 0.064, z - 0.06, z + 0.004);
        slab(&mut white, 0.258, 0.055, z - 0.01, z + 0.009);
    }
    (white, dark)
}

/// Short raked aerial at the front of the roof.
pub fn aerial() -> MeshBuf {
    let mut m = MeshBuf::default();
    let (base, tip) = (DVec3::new(0.0, 1.458, 0.330), DVec3::new(0.0, 1.660, 0.140));
    let n = 6;
    let ring = |c: DVec3, r: f64, i: usize| { let a = i as f64 / n as f64 * TAU; c + DVec3::new(a.sin() * r, 0.0, a.cos() * r) };
    for i in 0..n {
        let (a, b, c, d) = (ring(base, 0.014, i), ring(base, 0.014, i + 1), ring(tip, 0.004, i + 1), ring(tip, 0.004, i));
        m.flat([a, b, c]); m.flat([a, c, d]); m.flat([d, c, tip]); m.flat([b, a, base]);
    }
    m
}
