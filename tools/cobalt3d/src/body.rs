//! Body surface. The cross-sections are lofted into a half-width map W(z, y); the side profile trims it from
//! above, below and both ends, with a rounded edge. Points are found by shooting rays from a spine inside the car.

use crate::cut::{Poly, Surface};
use crate::glb::MeshBuf;
use crate::shape::{self, Tag, *};
use glam::{DVec2, DVec3};
use std::collections::{BTreeMap, HashMap, HashSet};

/// Monotone cubic through (x, y): smooth, and never overshoots the numbers in shape.rs.
fn pchip(xs: &[f64], ys: &[f64], x: f64) -> f64 {
    let n = xs.len();
    if x <= xs[0] { return ys[0]; }
    if x >= xs[n - 1] { return ys[n - 1]; }
    let i = xs.partition_point(|v| *v <= x) - 1;
    let d = |k: usize| (ys[k + 1] - ys[k]) / (xs[k + 1] - xs[k]);
    let m = |k: usize| {
        if k == 0 { return d(0); }
        if k == n - 1 { return d(n - 2); }
        let (a, b) = (d(k - 1), d(k));
        if a * b <= 0.0 { 0.0 } else { 2.0 * a * b / (a + b) }
    };
    let h = xs[i + 1] - xs[i];
    let t = (x - xs[i]) / h;
    let (t2, t3) = (t * t, t * t * t);
    ys[i] * (2.0 * t3 - 3.0 * t2 + 1.0) + m(i) * h * (t3 - 2.0 * t2 + t) + ys[i + 1] * (3.0 * t2 - 2.0 * t3) + m(i + 1) * h * (t3 - t2)
}

fn smoothstep(a: f64, b: f64, x: f64) -> f64 { let t = ((x - a) / (b - a)).clamp(0.0, 1.0); t * t * (3.0 - 2.0 * t) }

pub struct Body { loop_: Vec<DVec3>, sec_z: Vec<f64>, sec: [Vec<f64>; 7], bow_z: Vec<f64>, bow_k: Vec<f64> }

impl Body {
    pub fn new() -> Body {
        // Smooth closed curve through PROFILE (z, y, radius); sharp points break the tangent.
        let p = PROFILE;
        let n = p.len();
        let at = |i: usize| { let q = &p[i % n]; DVec3::new(q.0, q.1, q.2) };
        let mut loop_ = Vec::new();
        for i in 0..n {
            let (a, b) = (at(i), at(i + 1));
            let len = |u: DVec3, v: DVec3| u.truncate().distance(v.truncate());
            let h = len(a, b);
            let tan = |k: usize, other: DVec3| {
                let (prev, here, next) = (at(k + n - 1), at(k), at(k + 1));
                if p[k % n].3 { return (other - here) / h; }
                let (l0, l1) = (len(prev, here), len(here, next));
                ((here - prev) / l0 * l1 + (next - here) / l1 * l0) / (l0 + l1)
            };
            let (ma, mb) = (tan(i, b) * h, if p[(i + 1) % n].3 { b - a } else { tan(i + 1, a) * h });
            for s in 0..10 {
                let t = s as f64 / 10.0;
                let (t2, t3) = (t * t, t * t * t);
                loop_.push(a * (2.0 * t3 - 3.0 * t2 + 1.0) + ma * (t3 - 2.0 * t2 + t) + b * (3.0 * t2 - 2.0 * t3) + mb * (t3 - t2));
            }
        }
        let col = |f: fn(&Section) -> f64| SECTIONS.iter().map(f).collect::<Vec<_>>();
        Body {
            loop_, sec_z: col(|s| s.z),
            sec: [col(|s| s.belt_y), col(|s| s.half[0]), col(|s| s.half[1]), col(|s| s.half[2]), col(|s| s.half[3]), col(|s| s.half[4]), col(|s| s.half[5])],
            bow_z: BOW.iter().map(|b| b.0).collect(), bow_k: BOW.iter().map(|b| b.1).collect(),
        }
    }

    /// Signed distance to the side profile (negative inside) and the edge radius there.
    fn profile(&self, p: DVec2) -> (f64, f64) {
        let (mut best, mut r, mut inside) = (f64::MAX, 0.0, false);
        for i in 0..self.loop_.len() {
            let (a3, b3) = (self.loop_[i], self.loop_[(i + 1) % self.loop_.len()]);
            let (a, b) = (a3.truncate(), b3.truncate());
            let t = ((p - a).dot(b - a) / (b - a).length_squared()).clamp(0.0, 1.0);
            let d = p.distance_squared(a.lerp(b, t));
            if d < best { best = d; r = a3.z + (b3.z - a3.z) * t; }
            if (a.y > p.y) != (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x { inside = !inside; }
        }
        (if inside { -best.sqrt() } else { best.sqrt() }, r)
    }

    /// Half-width of the lofted sections at (z, y).
    fn half_width(&self, z: f64, y: f64) -> f64 {
        let v: Vec<f64> = self.sec.iter().map(|c| pchip(&self.sec_z, c, z)).collect();
        let ys = [SILL_Y, LOWER_Y, WIDEST_Y, v[0] - SHOULDER_DROP, v[0], ROOF_Y];
        let flare: f64 = [AXLE_FRONT, AXLE_REAR].iter().map(|c| {
            let d = (DVec2::new(z - c, y - ARCH_CENTRE_Y).length() - ARCH_RADIUS) / 0.055;
            ARCH_FLARE * (-d * d).exp()
        }).sum();
        pchip(&ys, &v[1..], y) + flare
    }

    /// Implicit body: negative inside, zero on the surface.
    pub fn f(&self, p: DVec3) -> f64 {
        let x = p.x.abs();
        let z = p.z + pchip(&self.bow_z, &self.bow_k, p.z) * x * x;
        let y = p.y + CROWN * x * x * smoothstep(0.7, 1.0, p.y);
        let (a, r) = self.profile(DVec2::new(z, y));
        let b = x - self.half_width(p.z, p.y);
        a.max(b).min(-r) + DVec2::new((a + r).max(0.0), (b + r).max(0.0)).length()
    }

    pub fn normal(&self, p: DVec3) -> DVec3 {
        let h = 0.004;
        let d = |e: DVec3| self.f(p + e * h) - self.f(p - e * h);
        let mut n = DVec3::new(d(DVec3::X), d(DVec3::Y), d(DVec3::Z));
        if p.x.abs() < 1e-9 { n.x = 0.0; }
        n.normalize()
    }

    fn shoot(&self, c: DVec3, target: DVec3) -> DVec3 {
        let d = (target - c).normalize();
        let (mut lo, mut hi) = (0.0, 0.02);
        while self.f(c + d * hi) < 0.0 { lo = hi; hi += 0.02; assert!(hi < 4.0, "ray left the body"); }
        for _ in 0..40 { let m = 0.5 * (lo + hi); if self.f(c + d * m) < 0.0 { lo = m } else { hi = m } }
        c + d * lo
    }

    /// Nearest surface point, for vertices created by cutting.
    fn settle(&self, mut p: DVec3) -> DVec3 {
        for _ in 0..3 { let n = self.normal(p); p -= n * self.f(p); }
        p
    }

    /// Quad grid over the +X half.
    fn grid(&self) -> Surface {
        const FAN: f64 = 1.62; // beyond this the rays fan out from one point
        const SPINE_Y: f64 = 0.60;
        // Stations along the length, denser where the profile bends.
        let mut zs: Vec<f64> = vec![FAN, 1.50, 1.38, 1.27, 1.18, 1.08];
        let mut z: f64 = 0.96;
        while z > -FAN + 0.06 { zs.push(z); z -= 0.12; }
        zs.push(-FAN);
        let top = |z: f64| self.shoot(DVec3::new(0.0, SPINE_Y, z), DVec3::new(0.0, 3.0, z));
        let bottom = |z: f64| self.shoot(DVec3::new(0.0, SPINE_Y, z), DVec3::new(0.0, -3.0, z));
        // Ends: equal angles round the fan centre.
        let fan = |c: f64, from: DVec3, sweep: f64, n: usize| -> Vec<DVec3> {
            let c = DVec3::new(0.0, SPINE_Y, c);
            let a0 = (from.y - c.y).atan2(from.z - c.z);
            (1..n).map(|i| { let a = a0 + sweep * i as f64 / n as f64; self.shoot(c, c + DVec3::new(0.0, a.sin(), a.cos())) }).collect()
        };
        let pi = std::f64::consts::PI;
        let mut ring: Vec<DVec3> = zs.iter().map(|z| top(*z)).collect();
        ring.extend(fan(-FAN, top(-FAN), pi, 24));
        ring.extend(zs.iter().rev().map(|z| bottom(*z)));
        ring.extend(fan(FAN, bottom(FAN), pi, 26));

        const BOX_X: f64 = 0.84;
        let (across, down) = (7, 8);
        let mut s = Surface::default();
        let rows: Vec<Vec<usize>> = ring.iter().map(|p| {
            let c = DVec3::new(0.0, SPINE_Y, p.z.clamp(-FAN, FAN));
            let mut row = vec![s.vertex(DVec3::new(0.0, p.y, p.z))];
            for j in 1..=across { let t = *p + DVec3::X * BOX_X * j as f64 / across as f64; row.push(s.vertex(self.shoot(c, t))); }
            let corner = *p + DVec3::X * BOX_X;
            for j in 1..=down { let t = corner.lerp(c + DVec3::X * BOX_X, j as f64 / down as f64); row.push(s.vertex(self.shoot(c, t))); }
            row
        }).collect();
        for i in 0..rows.len() {
            let (a, b) = (&rows[i], &rows[(i + 1) % rows.len()]);
            for j in 0..a.len() - 1 {
                // Two triangles per cell, split along the shorter diagonal so curved cells stay convex.
                let q = [a[j], b[j], b[j + 1], a[j + 1]];
                let d = |x: usize, y: usize| s.pos[q[x]].distance(s.pos[q[y]]);
                let t = if d(0, 2) < d(1, 3) { [[0, 2, 1], [0, 3, 2]] } else { [[0, 3, 1], [1, 3, 2]] };
                for k in t {
                    let v = k.map(|m| q[m]);
                    if v[0] != v[1] && v[1] != v[2] && v[2] != v[0] { s.polys.push(Poly { v: v.to_vec(), tag: Tag::Paint }); }
                }
            }
        }
        s
    }

    /// Cut all regions, sink the recessed ones, open the wheel arches. Returns one buffer per material tag.
    pub fn build(&self) -> BTreeMap<Tag, MeshBuf> {
        let mut s = self.grid();
        for r in shape::regions() { s.cut(&r); }
        let tris = s.triangulate();
        let mut pos: Vec<DVec3> = s.pos.iter().map(|p| {
            let mut q = self.settle(*p);
            if p.x.abs() < 1e-9 { q.x = 0.0; }
            q
        }).collect();
        // Settling moves points a little off the arch outline. Put the low ones back on it, or the arch lining
        // would fold over the underside there.
        for (i, o) in s.pos.iter().enumerate() {
            for zc in [AXLE_FRONT, AXLE_REAR] {
                let c = arch_outline(zc);
                for k in 0..c.len() {
                    let (a, b) = (DVec2::from_array(c[k]), DVec2::from_array(c[(k + 1) % c.len()]));
                    let (p, e) = (DVec2::new(o.z, o.y), (b - a).normalize());
                    let on_edge = (p - a).perp_dot(e).abs() < 2e-3 && (-2e-3..=a.distance(b) + 2e-3).contains(&(p - a).dot(e));
                    if on_edge && o.y < 0.30 && o.x > ARCH_INNER_X - 2e-3 && (b.y - a.y).abs() > 0.02 {
                        pos[i].z = a.x + (b.x - a.x) * (pos[i].y - a.y) / (b.y - a.y);
                    }
                }
            }
        }
        let nor: Vec<DVec3> = pos.iter().map(|p| self.normal(*p)).collect();

        let tris = crate::thin::thin(&pos, &nor, tris, |p| self.f(p), |p| self.normal(p));

        let mut owner: HashMap<(usize, usize), Tag> = HashMap::new();
        for (t, tag) in &tris { for k in 0..3 { owner.insert((t[k], t[(k + 1) % 3]), *tag); } }

        let mut out: BTreeMap<Tag, MeshBuf> = BTreeMap::new();
        for (t, tag) in &tris {
            if *tag == Tag::Arch { continue; }
            let d = recess(*tag);
            out.entry(*tag).or_default().tri_both(t.map(|i| pos[i] - nor[i] * d), t.map(|i| nor[i]));
        }
        for (t, tag) in &tris {
            for k in 0..3 {
                let (i, j) = (t[k], t[(k + 1) % 3]);
                let (a, b) = (pos[i], pos[j]);
                if a.x == 0.0 && b.x == 0.0 { continue; }
                let other = owner.get(&(j, i)).copied().unwrap_or(*tag);
                let d = recess(*tag);
                if d > 0.0 && recess(other) != d {
                    let wall = out.entry(Tag::Trim).or_default();
                    let (a2, b2) = (a - nor[i] * d, b - nor[j] * d);
                    wall.flat_both([a, b, b2]);
                    wall.flat_both([a, b2, a2]);
                }
                if *tag == Tag::Arch && other != Tag::Arch {
                    let side = if a.z > 0.0 { AXLE_FRONT } else { AXLE_REAR };
                    let inner = |p: DVec3| DVec3::new(ARCH_INNER_X, p.y, p.z);
                    let liner = out.entry(Tag::Trim).or_default();
                    liner.flat_both([a, b, inner(b)]);
                    liner.flat_both([a, inner(b), inner(a)]);
                    liner.flat_both([inner(a), inner(b), DVec3::new(ARCH_INNER_X, ARCH_CENTRE_Y + 0.05, side)]);
                }
            }
        }
        out
    }
}

/// Edges used by only one triangle side, over all body pieces together. 0 means closed and consistently wound.
pub fn open_edges<'a>(bufs: impl Iterator<Item = &'a MeshBuf>) -> usize {
    let key = |p: [f32; 3]| p.map(|v| (v as f64 * 1e5).round() as i64);
    let mut count: HashMap<([i64; 3], [i64; 3]), i32> = HashMap::new();
    for b in bufs {
        for t in b.idx.chunks(3) {
            let k = [key(b.pos[t[0] as usize]), key(b.pos[t[1] as usize]), key(b.pos[t[2] as usize])];
            for e in 0..3 {
                let (p, q) = (k[e], k[(e + 1) % 3]);
                if p == q { continue; }
                if p < q { *count.entry((p, q)).or_default() += 1 } else { *count.entry((q, p)).or_default() -= 1 }
            }
        }
    }
    let bad: HashSet<_> = count.into_iter().filter(|(_, c)| *c != 0).collect();
    if std::env::var_os("COBALT_DEBUG").is_some() { for (e, c) in bad.iter().take(12) { eprintln!("open edge {e:?} {c}"); } }
    bad.len()
}
