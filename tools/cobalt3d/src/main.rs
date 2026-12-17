//! Builds `out/cobalt.glb`. See README.md. All shape numbers are in shape.rs.

mod body;
mod cut;
mod glb;
mod parts;
mod shape;
mod thin;

use glb::{Glb, MeshBuf};
use shape::*;

fn main() {
    let mut out = concat!(env!("CARGO_MANIFEST_DIR"), "/out/cobalt.glb").to_string();
    let (mut metres, mut paint) = (false, None);
    let mut args = std::env::args().skip(1);
    while let Some(a) = args.next() {
        match a.as_str() {
            "--metres" => metres = true,
            "--paint" => {
                let v = args.next().unwrap_or_default();
                paint = Some(u32::from_str_radix(v.trim_start_matches('#'), 16).expect("--paint needs a colour such as #c9cdd2"));
            }
            "--out" => out = args.next().expect("--out needs a path"),
            _ => { eprintln!("usage: cobalt3d [--metres] [--paint #rrggbb] [--out file.glb]"); std::process::exit(2); }
        }
    }

    let body = body::Body::new();
    let mut tags = body.build();
    let open = body::open_edges(tags.values());
    let body_size = bounds(tags.values());
    let mut take = |t: Tag| tags.remove(&t).unwrap_or_default();

    let mut g = Glb::default();
    for (name, hex, metal, rough) in MATERIALS { g.material(name, if *name == "paint" { paint.unwrap_or(*hex) } else { *hex }, *metal, *rough); }

    let mut total = 0;
    let mut kids = Vec::new();
    let mut part = |g: &mut Glb, name: &str, prims: &[(&str, &MeshBuf)]| {
        let n: usize = prims.iter().map(|p| p.1.triangles()).sum();
        total += n;
        println!("  {name:<12} {n:>6} triangles");
        let m = g.mesh(name, prims);
        kids.push(g.node(name, Some(m), None, None, None, vec![]));
    };
    let (plate, plate_frame) = parts::plates(&body);
    let mut trim = take(Tag::Trim);
    trim.append(&parts::aerial());
    trim.append(&plate_frame);
    let mut paint_mesh = take(Tag::Paint);
    paint_mesh.append(&parts::handles(&body));
    part(&mut g, "body", &[("paint", &paint_mesh)]);
    part(&mut g, "trim", &[("trim", &trim), ("chrome", &take(Tag::Chrome))]);
    part(&mut g, "glass", &[("glass", &take(Tag::Glass))]);
    part(&mut g, "grille", &[("trim", &take(Tag::Grille))]);
    part(&mut g, "headlights", &[("headlight", &take(Tag::Headlight)), ("chrome", &take(Tag::Reflector)), ("lens", &take(Tag::Lens))]);
    part(&mut g, "taillights", &[("taillight", &take(Tag::Taillight)), ("lens", &take(Tag::TailClear))]);
    let (shell, foot) = parts::mirrors();
    part(&mut g, "mirrors", &[("paint", &shell), ("trim", &foot)]);
    part(&mut g, "plates", &[("plate", &plate)]);

    // Wheels: the viewer turns every node whose name starts with "wheel" about its X axis, so the wheel node
    // itself is unrotated and the half turn for the right-hand side sits on its children.
    let tyre = parts::tyre();
    let (bright, dark) = parts::rim();
    let tyre_mesh = g.mesh("tire", &[("rubber", &tyre)]);
    let rim_mesh = g.mesh("rim", &[("chrome", &bright), ("trim", &dark)]);
    for (end, z, track) in [("front", AXLE_FRONT, TRACK_FRONT), ("back", AXLE_REAR, TRACK_REAR)] {
        for (side, sx) in [("left", 1.0), ("right", -1.0)] {
            let half_turn = if sx < 0.0 { Some([0.0, 1.0, 0.0, 0.0]) } else { None };
            let t = g.node(&format!("tire-{end}-{side}"), Some(tyre_mesh), None, half_turn, None, vec![]);
            let r = g.node(&format!("rim-{end}-{side}"), Some(rim_mesh), None, half_turn, None, vec![]);
            let at = [(sx * track / 2.0) as f32, WHEEL_RADIUS as f32, z as f32];
            kids.push(g.node(&format!("wheel-{end}-{side}"), None, Some(at), None, None, vec![t, r]));
        }
    }
    let wheel = tyre.triangles() + bright.triangles() + dark.triangles();
    total += 4 * wheel;
    println!("  {:<12} {:>6} triangles", "4 wheels", 4 * wheel);

    let scale = if metres { None } else { Some((VIEWER_LENGTH / LENGTH) as f32) };
    let root = g.node("cobalt", None, None, None, scale, kids);
    let bytes = g.finish(root);
    if let Some(dir) = std::path::Path::new(&out).parent() { std::fs::create_dir_all(dir).expect("create output folder"); }
    std::fs::write(&out, &bytes).expect("write GLB");

    println!("{out}: {total} triangles, {:.1} KB", bytes.len() as f64 / 1000.0);
    println!("body {:.3} x {:.3} x {:.3} m (target {LENGTH} x {WIDTH} x {HEIGHT}), open edges: {open}", body_size[2], body_size[0], body_size[1]);
    assert_eq!(open, 0, "the body surface has holes");
    assert!(total < 15_000 && bytes.len() < 300_000, "over budget");
}

/// Length in x and z, and the highest point in y.
fn bounds<'a>(bufs: impl Iterator<Item = &'a MeshBuf>) -> [f32; 3] {
    let (mut lo, mut hi) = ([f32::MAX; 3], [f32::MIN; 3]);
    for b in bufs { for p in &b.pos { for k in 0..3 { lo[k] = lo[k].min(p[k]); hi[k] = hi[k].max(p[k]); } } }
    [hi[0] - lo[0], hi[1], hi[2] - lo[2]]
}
