//! Cutting outlines into the body surface. A region is a convex prism: a 2D outline pushed along a view direction.
//! Cutting (instead of floating panels over the body) keeps the surface closed and free of z-fighting.

use crate::shape::Tag;
use glam::{DVec2, DVec3};
use std::collections::HashMap;

#[derive(Clone, Copy)]
pub enum View {
    /// Outline in (z, y), seen from the left side.
    Side,
    /// Same, only outside |x| = value.
    SideOuter(f64),
    /// Outline in (x, y), seen from the front / rear.
    Front, Rear,
    /// Outline in (x, z), only above y = value.
    TopAbove(f64),
    /// Looking straight at a sloping pane in the centre plane: slope direction (z, y) and distance limit.
    Pane([f64; 2], f64),
    /// Seen from this many degrees off the nose towards the left side.
    Azimuth(f64),
}

/// Half-space: dot(n, p) >= d is inside.
#[derive(Clone, Copy)]
pub struct Plane { pub n: DVec3, pub d: f64 }

pub struct Region { pub tag: Tag, pub over: &'static [Tag], pub planes: Vec<Plane> }

impl View {
    fn axes(self) -> (DVec3, DVec3) {
        match self {
            View::Side | View::SideOuter(_) => (DVec3::Z, DVec3::Y),
            View::TopAbove(_) => (DVec3::X, DVec3::Z),
            View::Azimuth(a) => { let a = a.to_radians(); (DVec3::new(a.cos(), 0.0, -a.sin()), DVec3::Y) }
            View::Pane(s, _) => (DVec3::X, DVec3::new(0.0, s[1], s[0]).normalize()),
            _ => (DVec3::X, DVec3::Y),
        }
    }
    fn limits(self) -> Vec<Plane> {
        let p = |n, d| Plane { n, d };
        match self {
            View::Side => vec![p(DVec3::X, 0.0)],
            View::SideOuter(x) => vec![p(DVec3::X, x)],
            View::Front => vec![p(DVec3::Z, 1.5)],
            View::Rear => vec![p(-DVec3::Z, 1.5)],
            View::TopAbove(y) => vec![p(DVec3::Y, y)],
            View::Pane(s, d) => vec![p(DVec3::new(0.0, s[0].abs(), -s[1] * s[0].signum()).normalize(), d)],
            View::Azimuth(a) => { let a = a.to_radians(); vec![p(DVec3::new(a.sin(), 0.0, a.cos()), 1.2)] }
        }
    }
}

impl Region {
    pub fn polygon(tag: Tag, over: &'static [Tag], view: View, pts: &[[f64; 2]]) -> Region {
        let mut q: Vec<DVec2> = pts.iter().map(|p| DVec2::new(p[0], p[1])).collect();
        let area: f64 = (0..q.len()).map(|i| q[i].perp_dot(q[(i + 1) % q.len()])).sum();
        if area < 0.0 { q.reverse(); }
        let (u, v) = view.axes();
        let mut planes = Vec::new();
        for i in 0..q.len() {
            let (a, b, c) = (q[i], q[(i + 1) % q.len()], q[(i + 2) % q.len()]);
            assert!((b - a).perp_dot(c - b) > -1e-4, "{tag:?} outline is not convex near {b}");
            let e = (b - a).normalize();
            let n = DVec2::new(-e.y, e.x);
            planes.push(Plane { n: u * n.x + v * n.y, d: n.dot(a) });
        }
        // Limits last: most polygons are already rejected by the outline.
        planes.extend(view.limits());
        Region { tag, over, planes }
    }

    /// Outline given as 3D points, projected along the view; `grow` enlarges it about its centre.
    pub fn polygon3(tag: Tag, over: &'static [Tag], view: View, pts: &[[f64; 3]], grow: f64) -> Region {
        let (u, v) = view.axes();
        let q: Vec<DVec2> = pts.iter().map(|p| { let p = DVec3::from_array(*p); DVec2::new(p.dot(u), p.dot(v)) }).collect();
        let c = q.iter().sum::<DVec2>() / q.len() as f64;
        let q: Vec<[f64; 2]> = q.iter().map(|p| (c + (*p - c) * grow).to_array()).collect();
        Region::polygon(tag, over, view, &q)
    }

    pub fn disc(tag: Tag, over: &'static [Tag], view: View, centre: [f64; 3], r: f64, n: usize) -> Region {
        let (u, v) = view.axes();
        let c = DVec3::from_array(centre);
        let q: Vec<[f64; 2]> = (0..n).map(|i| {
            let a = i as f64 / n as f64 * std::f64::consts::TAU;
            [c.dot(u) + r * a.cos(), c.dot(v) + r * a.sin()]
        }).collect();
        Region::polygon(tag, over, view, &q)
    }

    /// A thin line, half-width w, as a chain of mitred quads.
    pub fn line(tag: Tag, over: &'static [Tag], view: View, w: f64, pts: &[[f64; 2]]) -> Vec<Region> {
        let q: Vec<DVec2> = pts.iter().map(|p| DVec2::from_array(*p)).collect();
        let side = |i: usize| {
            let dir = |a: usize, b: usize| (q[b] - q[a]).normalize().perp();
            let n0 = if i > 0 { dir(i - 1, i) } else { dir(0, 1) };
            let n1 = if i + 1 < q.len() { dir(i, i + 1) } else { n0 };
            let m = (n0 + n1).normalize();
            m * (w / m.dot(n0).max(0.4))
        };
        (0..q.len() - 1).map(|i| {
            let (a, b, sa, sb) = (q[i], q[i + 1], side(i), side(i + 1));
            Region::polygon(tag, over, view, &[(a - sa).to_array(), (b - sb).to_array(), (b + sb).to_array(), (a + sa).to_array()])
        }).collect()
    }
}

pub struct Poly { pub v: Vec<usize>, pub tag: Tag }

/// Vertices closer than this to a cutting plane count as lying on it (avoids slivers).
const SNAP: f64 = 1.0e-3;
const WELD: f64 = 1.0e-6;

#[derive(Default)]
pub struct Surface { pub pos: Vec<DVec3>, pub polys: Vec<Poly>, grid: HashMap<[i64; 3], Vec<usize>> }

impl Surface {
    pub fn vertex(&mut self, p: DVec3) -> usize {
        let c = (p / (WELD * 4.0)).round().as_i64vec3().to_array();
        for dx in -1..=1 { for dy in -1..=1 { for dz in -1..=1 {
            if let Some(l) = self.grid.get(&[c[0] + dx, c[1] + dy, c[2] + dz]) {
                for &i in l { if self.pos[i].distance(p) < WELD { return i; } }
            }
        } } }
        self.pos.push(p);
        self.grid.entry(c).or_default().push(self.pos.len() - 1);
        self.pos.len() - 1
    }

    pub fn cut(&mut self, r: &Region) {
        let mut out = Vec::with_capacity(self.polys.len());
        for poly in std::mem::take(&mut self.polys) {
            if !r.over.contains(&poly.tag) { out.push(poly); continue; }
            let dist = |s: &Self, i: usize, p: &Plane| { let d = p.n.dot(s.pos[i]) - p.d; if d.abs() < SNAP { 0.0 } else { d } };
            if r.planes.iter().any(|p| poly.v.iter().all(|&i| dist(self, i, p) <= 0.0)) { out.push(poly); continue; }
            let mut inside = poly.v.clone();
            let mut rest = Vec::new();
            for p in &r.planes {
                let (mut a, mut b) = (Vec::new(), Vec::new());
                for k in 0..inside.len() {
                    let (i, j) = (inside[k], inside[(k + 1) % inside.len()]);
                    let (di, dj) = (dist(self, i, p), dist(self, j, p));
                    if di >= 0.0 { a.push(i); }
                    if di <= 0.0 { b.push(i); }
                    if di * dj < 0.0 {
                        // Same arithmetic from both sides of a shared edge.
                        let (lo, hi) = if i < j { (i, j) } else { (j, i) };
                        let (dl, dh) = (dist(self, lo, p), dist(self, hi, p));
                        let m = self.pos[lo].lerp(self.pos[hi], dl / (dl - dh));
                        let m = self.vertex(m);
                        a.push(m); b.push(m);
                    }
                }
                for l in [&mut a, &mut b] { l.dedup(); if l.len() > 1 && l[0] == l[l.len() - 1] { l.pop(); } }
                if b.len() >= 3 && b.iter().any(|&i| dist(self, i, p) < 0.0) { rest.push(b); }
                inside = if a.len() >= 3 && a.iter().any(|&i| dist(self, i, p) > 0.0) { a } else { Vec::new() };
                if inside.is_empty() { break; }
            }
            if inside.is_empty() { out.push(poly); continue; } // only grazed: leave it whole
            out.extend(rest.into_iter().map(|v| Poly { v, tag: poly.tag }));
            out.push(Poly { v: inside, tag: r.tag });
        }
        self.polys = out;
    }

    /// Put vertices that lie on a neighbour's edge into that edge, then split everything into triangles.
    pub fn triangulate(&self) -> Vec<([usize; 3], Tag)> {
        let cell = 0.1;
        let key = |p: DVec3| (p / cell).floor().as_i64vec3();
        let mut grid: HashMap<[i64; 3], Vec<usize>> = HashMap::new();
        for (i, p) in self.pos.iter().enumerate() { grid.entry(key(*p).to_array()).or_default().push(i); }
        let mut tris = Vec::new();
        for poly in &self.polys {
            let mut v = Vec::new();
            for k in 0..poly.v.len() {
                let (i, j) = (poly.v[k], poly.v[(k + 1) % poly.v.len()]);
                v.push(i);
                let (a, b) = (self.pos[i], self.pos[j]);
                let (d, len) = ((b - a).normalize(), a.distance(b));
                let (lo, hi) = (key(a.min(b) - 1e-4), key(a.max(b) + 1e-4));
                let mut on = Vec::new();
                for x in lo.x..=hi.x { for y in lo.y..=hi.y { for z in lo.z..=hi.z {
                    for &q in grid.get(&[x, y, z]).map(|l| l.as_slice()).unwrap_or(&[]) {
                        let t = (self.pos[q] - a).dot(d);
                        if q != i && q != j && t > 0.0 && t < len && (a + d * t).distance(self.pos[q]) < 2.0 * WELD { on.push((t, q)); }
                    }
                } } }
                on.sort_by(|a, b| a.0.total_cmp(&b.0));
                v.extend(on.into_iter().map(|o| o.1));
            }
            tris.extend(self.best_triangles(&v).into_iter().map(|t| (t, poly.tag)));
        }
        tris
    }

    /// Split a convex polygon so that the thinnest triangle is as fat as possible.
    fn best_triangles(&self, v: &[usize]) -> Vec<[usize; 3]> {
        let n = v.len();
        let quality = |a: usize, b: usize, c: usize| {
            let (a, b, c) = (self.pos[v[a]], self.pos[v[b]], self.pos[v[c]]);
            let l = a.distance_squared(b).max(b.distance_squared(c)).max(c.distance_squared(a));
            (b - a).cross(c - a).length() / l
        };
        let mut best = vec![vec![(f64::INFINITY, 0usize); n]; n];
        for span in 2..n { for i in 0..n - span {
            let j = i + span;
            let mut b = (-1.0, 0);
            for k in i + 1..j {
                let q = quality(i, k, j).min(best[i][k].0).min(best[k][j].0);
                if q > b.0 { b = (q, k); }
            }
            best[i][j] = b;
        } }
        let (mut out, mut stack) = (Vec::new(), vec![(0, n - 1)]);
        while let Some((i, j)) = stack.pop() {
            if j - i < 2 { continue; }
            let k = best[i][j].1;
            out.push([v[i], v[k], v[j]]);
            stack.push((i, k)); stack.push((k, j));
        }
        out
    }
}
