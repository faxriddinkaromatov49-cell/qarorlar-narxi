//! Mesh buffers and the GLB 2.0 writer.

use glam::DVec3;
use gltf_json as json;
use json::validation::{Checked::Valid, USize64};
use std::collections::{BTreeMap, HashMap};

#[derive(Default, Clone)]
pub struct MeshBuf { pub pos: Vec<[f32; 3]>, pub nor: Vec<[f32; 3]>, pub idx: Vec<u32>, seen: HashMap<[i32; 6], u32> }

impl MeshBuf {
    fn vertex(&mut self, p: DVec3, n: DVec3) -> u32 {
        let q = |v: f64, s: f64| (v * s).round() as i32;
        let k = [q(p.x, 1e5), q(p.y, 1e5), q(p.z, 1e5), q(n.x, 200.), q(n.y, 200.), q(n.z, 200.)];
        if let Some(i) = self.seen.get(&k) { return *i; }
        let i = self.pos.len() as u32;
        self.pos.push(p.as_vec3().to_array());
        self.nor.push(n.as_vec3().normalize().to_array());
        self.seen.insert(k, i);
        i
    }
    /// Counter-clockwise seen from outside.
    pub fn tri(&mut self, p: [DVec3; 3], n: [DVec3; 3]) {
        if (p[1] - p[0]).cross(p[2] - p[0]).length() < 1e-12 { return; }
        let i = [0, 1, 2].map(|k| self.vertex(p[k], n[k]));
        let at = i.map(|k| self.pos[k as usize]);
        if at[0] != at[1] && at[1] != at[2] && at[2] != at[0] { self.idx.extend(i); }
    }
    pub fn flat(&mut self, p: [DVec3; 3]) {
        let n = (p[1] - p[0]).cross(p[2] - p[0]);
        if n.length() > 1e-12 { self.tri(p, [n.normalize(); 3]); }
    }
    /// The triangle and its mirror image in x.
    pub fn tri_both(&mut self, p: [DVec3; 3], n: [DVec3; 3]) {
        let m = |v: DVec3| DVec3::new(-v.x, v.y, v.z);
        self.tri(p, n);
        self.tri([m(p[0]), m(p[2]), m(p[1])], [m(n[0]), m(n[2]), m(n[1])]);
    }
    pub fn flat_both(&mut self, p: [DVec3; 3]) {
        let n = (p[1] - p[0]).cross(p[2] - p[0]);
        if n.length() > 1e-12 { self.tri_both(p, [n.normalize(); 3]); }
    }
    pub fn append(&mut self, o: &MeshBuf) {
        let base = self.pos.len() as u32;
        self.pos.extend(&o.pos);
        self.nor.extend(&o.nor);
        self.idx.extend(o.idx.iter().map(|i| i + base));
    }
    pub fn triangles(&self) -> usize { self.idx.len() / 3 }
}

#[derive(Default)]
pub struct Glb { root: json::Root, bin: Vec<u8>, materials: BTreeMap<String, json::Index<json::Material>> }

pub type Node = json::Index<json::Node>;
pub type Mesh = json::Index<json::Mesh>;

fn linear(hex: u32, shift: u32) -> f32 {
    let c = ((hex >> shift) & 255) as f32 / 255.0;
    if c <= 0.04045 { c / 12.92 } else { ((c + 0.055) / 1.055).powf(2.4) }
}

impl Glb {
    pub fn material(&mut self, name: &str, hex: u32, metal: f32, rough: f32) {
        let m = self.root.push(json::Material {
            name: Some(name.into()),
            pbr_metallic_roughness: json::material::PbrMetallicRoughness {
                base_color_factor: json::material::PbrBaseColorFactor([linear(hex, 16), linear(hex, 8), linear(hex, 0), 1.0]),
                metallic_factor: json::material::StrengthFactor(metal),
                roughness_factor: json::material::StrengthFactor(rough),
                ..Default::default()
            },
            ..Default::default()
        });
        self.materials.insert(name.into(), m);
    }

    fn view(&mut self, bytes: Vec<u8>, target: json::buffer::Target) -> json::Index<json::buffer::View> {
        let offset = self.bin.len();
        let len = bytes.len();
        self.bin.extend(bytes);
        while self.bin.len() % 4 != 0 { self.bin.push(0); }
        self.root.push(json::buffer::View {
            buffer: json::Index::new(0), byte_length: USize64::from(len), byte_offset: Some(USize64::from(offset)),
            byte_stride: None, name: None, target: Some(Valid(target)), extensions: None, extras: Default::default(),
        })
    }

    fn accessor(&mut self, view: json::Index<json::buffer::View>, count: usize, ct: json::accessor::ComponentType, ty: json::accessor::Type, bounds: Option<([f32; 3], [f32; 3])>) -> json::Index<json::Accessor> {
        self.root.push(json::Accessor {
            buffer_view: Some(view), byte_offset: None, count: USize64::from(count),
            component_type: Valid(json::accessor::GenericComponentType(ct)), type_: Valid(ty),
            min: bounds.map(|b| json::Value::from(b.0.to_vec())), max: bounds.map(|b| json::Value::from(b.1.to_vec())),
            name: None, normalized: false, sparse: None, extensions: None, extras: Default::default(),
        })
    }

    pub fn mesh(&mut self, name: &str, prims: &[(&str, &MeshBuf)]) -> Mesh {
        use json::accessor::{ComponentType as C, Type};
        let primitives = prims.iter().filter(|p| !p.1.idx.is_empty()).map(|(mat, b)| {
            let floats = |v: &Vec<[f32; 3]>| v.iter().flatten().flat_map(|f| f.to_le_bytes()).collect::<Vec<u8>>();
            let (mut lo, mut hi) = ([f32::MAX; 3], [f32::MIN; 3]);
            for p in &b.pos { for k in 0..3 { lo[k] = lo[k].min(p[k]); hi[k] = hi[k].max(p[k]); } }
            let pv = self.view(floats(&b.pos), json::buffer::Target::ArrayBuffer);
            let nv = self.view(floats(&b.nor), json::buffer::Target::ArrayBuffer);
            assert!(b.pos.len() < 65535, "mesh too large for 16-bit indices");
            let iv = self.view(b.idx.iter().flat_map(|i| (*i as u16).to_le_bytes()).collect(), json::buffer::Target::ElementArrayBuffer);
            let pos = self.accessor(pv, b.pos.len(), C::F32, Type::Vec3, Some((lo, hi)));
            let nor = self.accessor(nv, b.nor.len(), C::F32, Type::Vec3, None);
            let idx = self.accessor(iv, b.idx.len(), C::U16, Type::Scalar, None);
            json::mesh::Primitive {
                attributes: BTreeMap::from([(Valid(json::mesh::Semantic::Positions), pos), (Valid(json::mesh::Semantic::Normals), nor)]),
                indices: Some(idx), material: Some(self.materials[*mat]), mode: Valid(json::mesh::Mode::Triangles),
                targets: None, extensions: None, extras: Default::default(),
            }
        }).collect();
        self.root.push(json::Mesh { name: Some(name.into()), primitives, weights: None, extensions: None, extras: Default::default() })
    }

    pub fn node(&mut self, name: &str, mesh: Option<Mesh>, translation: Option<[f32; 3]>, rotation: Option<[f32; 4]>, scale: Option<f32>, children: Vec<Node>) -> Node {
        self.root.push(json::Node {
            name: Some(name.into()), mesh, translation, rotation: rotation.map(json::scene::UnitQuaternion), scale: scale.map(|s| [s; 3]),
            children: if children.is_empty() { None } else { Some(children) }, ..Default::default()
        })
    }

    pub fn finish(mut self, top: Node) -> Vec<u8> {
        self.root.asset.generator = Some("cobalt3d".into());
        self.root.push(json::Buffer { byte_length: USize64::from(self.bin.len()), name: None, uri: None, extensions: None, extras: Default::default() });
        let scene = self.root.push(json::Scene { name: Some("cobalt".into()), nodes: vec![top], extensions: None, extras: Default::default() });
        self.root.scene = Some(scene);
        let mut js = self.root.to_vec().expect("glTF JSON");
        while js.len() % 4 != 0 { js.push(b' '); }
        let mut out = Vec::new();
        out.extend(b"glTF");
        for v in [2u32, (28 + js.len() + self.bin.len()) as u32, js.len() as u32] { out.extend(v.to_le_bytes()); }
        out.extend(b"JSON");
        out.extend(js);
        out.extend((self.bin.len() as u32).to_le_bytes());
        out.extend(b"BIN\0");
        out.extend(self.bin);
        out
    }
}
