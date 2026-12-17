//! Removes triangles the shape does not need: a vertex is merged into a neighbour when the surface moves less than
//! TOLERANCE, outlines stay where they are, and no triangle flips. Shading comes from the exact surface normal,
//! so a coarser mesh still looks smooth.

use crate::shape::Tag;
use glam::DVec3;
use std::collections::{BTreeSet, HashMap};

const TOLERANCE: f64 = 0.0016;
/// Cosine of the largest allowed error of the interpolated surface normal (about 3 degrees).
const SHADING: f64 = 0.9985;
const OUTLINE_TOLERANCE: f64 = 0.0016;

pub fn thin(pos: &[DVec3], nor: &[DVec3], tris: Vec<([usize; 3], Tag)>, f: impl Fn(DVec3) -> f64, normal: impl Fn(DVec3) -> DVec3) -> Vec<([usize; 3], Tag)> {
    let mut tris: Vec<Option<([usize; 3], Tag)>> = tris.into_iter().map(Some).collect();
    let mut at: Vec<BTreeSet<usize>> = vec![BTreeSet::new(); pos.len()];
    for (i, t) in tris.iter().enumerate() { for v in t.unwrap().0 { at[v].insert(i); } }
    let quality = |t: [usize; 3]| {
        let [a, b, c] = t.map(|i| pos[i]);
        let l = a.distance_squared(b).max(b.distance_squared(c)).max(c.distance_squared(a));
        (b - a).cross(c - a).length() / l
    };
    let face = |t: [usize; 3]| (pos[t[1]] - pos[t[0]]).cross(pos[t[2]] - pos[t[0]]).normalize_or_zero();
    loop {
        let mut changed = 0;
        for v in 0..pos.len() {
            if at[v].is_empty() { continue; }
            // Neighbours, and the tags on either side of each edge.
            let mut sides: HashMap<usize, Vec<Tag>> = HashMap::new();
            for &i in &at[v] { let (t, tag) = tris[i].unwrap(); for u in t { if u != v { sides.entry(u).or_default().push(tag); } } }
            let outline: Vec<usize> = sides.iter().filter(|(_, s)| s.len() != 2 || s[0] != s[1]).map(|(u, _)| *u).collect();
            let mut near: Vec<usize> = match outline.len() {
                0 => sides.keys().copied().collect(),
                2 => {
                    let (a, b) = (pos[outline[0]], pos[outline[1]]);
                    let d = (b - a).normalize_or_zero();
                    let off = (pos[v] - a - d * (pos[v] - a).dot(d)).length();
                    if off > OUTLINE_TOLERANCE || (pos[v] - a).dot(b - pos[v]) < 0.0 { continue; }
                    outline
                }
                _ => continue,
            };
            near.sort_by(|a, b| pos[v].distance(pos[*a]).total_cmp(&pos[v].distance(pos[*b])).then(a.cmp(b)));
            let old_q = at[v].iter().map(|&i| quality(tris[i].unwrap().0)).fold(1.0, f64::min);
            let target = near.into_iter().find(|&u| {
                let nu: BTreeSet<usize> = at[u].iter().flat_map(|&i| tris[i].unwrap().0).filter(|w| *w != u && *w != v).collect();
                let shared = sides.keys().filter(|w| nu.contains(w)).count();
                if shared != sides[&u].len() { return false; }
                at[v].iter().all(|&i| {
                    let t = tris[i].unwrap().0;
                    if t.contains(&u) { return true; }
                    let n = t.map(|w| if w == v { u } else { w });
                    let (fo, fn_) = (face(t), face(n));
                    let [a, b, c] = n.map(|w| pos[w]);
                    quality(n) > (0.6 * old_q).min(0.06)
                        && (fo.dot(fn_) > 0.9 || quality(t) < 0.01)
                        && n.iter().all(|w| fn_.dot(nor[*w]) > 0.8)
                        && nor[n[0]].dot(nor[n[1]]).min(nor[n[1]].dot(nor[n[2]])).min(nor[n[2]].dot(nor[n[0]])) > 0.93
                        && [(a + b + c) / 3.0, (a + b) / 2.0, (b + c) / 2.0, (c + a) / 2.0].iter().all(|p| f(*p).abs() < TOLERANCE)
                        && [[1, 1, 1], [1, 1, 0], [0, 1, 1], [1, 0, 1]].iter().all(|w| {
                            let k = w.iter().sum::<i32>() as f64;
                            let mix = |v: &[DVec3]| (0..3).map(|i| v[n[i]] * w[i] as f64).sum::<DVec3>() / k;
                            mix(nor).normalize().dot(normal(mix(pos))) > SHADING
                        })
                })
            });
            if let Some(u) = target {
                for i in std::mem::take(&mut at[v]) {
                    let (t, tag) = tris[i].unwrap();
                    if t.contains(&u) { for w in t { at[w].remove(&i); } tris[i] = None; }
                    else { tris[i] = Some((t.map(|w| if w == v { u } else { w }), tag)); at[u].insert(i); }
                }
                changed += 1;
            }
        }
        if changed == 0 { break; }
    }
    tris.into_iter().flatten().collect()
}
