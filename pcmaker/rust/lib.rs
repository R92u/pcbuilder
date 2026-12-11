#![deny(unsafe_op_in_unsafe_fn)]
mod paths;
use std::cell::RefCell;
use std::ops::{Add, Div, Mul, Sub};

#[derive(Clone, Copy, Default)]
struct V(f64, f64, f64);
impl Add for V {
    type Output = V;
    fn add(self, b: V) -> V {
        V(self.0 + b.0, self.1 + b.1, self.2 + b.2)
    }
}
impl Sub for V {
    type Output = V;
    fn sub(self, b: V) -> V {
        V(self.0 - b.0, self.1 - b.1, self.2 - b.2)
    }
}
impl Mul<f64> for V {
    type Output = V;
    fn mul(self, b: f64) -> V {
        V(self.0 * b, self.1 * b, self.2 * b)
    }
}
impl Div<f64> for V {
    type Output = V;
    fn div(self, b: f64) -> V {
        V(self.0 / b, self.1 / b, self.2 / b)
    }
}
impl V {
    fn read(a: &[f64]) -> V {
        V(a[0], a[1], a[2])
    }
    fn push(self, out: &mut Vec<f32>) {
        out.extend_from_slice(&[self.0 as f32, self.1 as f32, self.2 as f32]);
    }
    fn cross(self, b: V) -> V {
        V(
            self.1 * b.2 - self.2 * b.1,
            self.2 * b.0 - self.0 * b.2,
            self.0 * b.1 - self.1 * b.0,
        )
    }
    fn dot(self, b: V) -> f64 {
        self.0 * b.0 + self.1 * b.1 + self.2 * b.2
    }
    fn angle(self, b: V) -> f64 {
        let denom = (self.dot(self) * b.dot(b)).sqrt();
        if denom == 0.0 {
            return std::f64::consts::FRAC_PI_2;
        }
        (self.dot(b) / denom).clamp(-1.0, 1.0).acos()
    }
    fn length(self) -> f64 {
        self.dot(self).sqrt()
    }
    fn unit(self) -> V {
        let len = self.length();
        if len == 0.0 {
            self
        } else {
            self * (1.0 / len)
        }
    }
    fn lerp(self, b: V, t: f64) -> V {
        self + (b - self) * t
    }
    fn initial_normal(self) -> V {
        let (x, y, z) = (self.0.abs(), self.1.abs(), self.2.abs());
        let axis = if z <= x && z <= y {
            V(0., 0., 1.)
        } else if y <= x {
            V(0., 1., 0.)
        } else {
            V(1., 0., 0.)
        };
        self.cross(self.cross(axis).unit())
    }
    fn transform(self, m: &[f64], stride: usize) -> V {
        V::read(m) * self.0 + V::read(&m[stride..]) * self.1 + V::read(&m[2 * stride..]) * self.2
    }
}

#[derive(Default)]
struct Mesh {
    position: Vec<f32>,
    normal: Vec<f32>,
    uv: Vec<f32>,
    color: Vec<f32>,
    index: Vec<u32>,
}
impl Mesh {
    fn clear(&mut self) {
        self.position.clear();
        self.normal.clear();
        self.uv.clear();
        self.color.clear();
        self.index.clear();
    }
    fn extrude(
        &mut self,
        rings: &[paths::Ring],
        radius: f64,
        circle: &[(f64, f64)],
        color: Option<V>,
    ) {
        let mut previous = rings[0].1;
        let mut n = previous.initial_normal();
        let stride = circle.len() as u32;
        for (i, &(p, t)) in rings.iter().enumerate() {
            let axis = previous.cross(t);
            if axis.length() > f64::EPSILON {
                let k = axis.unit();
                let (s, c) = previous.dot(t).clamp(-1., 1.).acos().sin_cos();
                n = n * c + k.cross(n) * s + k * (k.dot(n) * (1.0 - c));
            }
            previous = t;
            let b = t.cross(n);
            let base = (self.position.len() / 3) as u32;
            for (j, &(x, y)) in circle.iter().enumerate() {
                let normal = (n * x + b * y).unit();
                (p + normal * radius).push(&mut self.position);
                normal.push(&mut self.normal);
                self.uv.push((i as f64 / (rings.len() - 1) as f64) as f32);
                self.uv.push((j as f64 / (circle.len() - 1) as f64) as f32);
                if let Some(rgb) = color {
                    rgb.push(&mut self.color);
                }
                if i > 0 && j > 0 {
                    let b = base + j as u32 - 1;
                    let a = b - stride;
                    self.index
                        .extend_from_slice(&[a, b, a + 1, b, b + 1, a + 1]);
                }
            }
        }
    }
}

// One synchronous job per instance. JS copies the result before the next job.
#[derive(Default)]
struct Job {
    transforms: Vec<f32>,
    input: Vec<f64>,
    mesh: Mesh,
    guide: [f64; 3],
    rings: Vec<paths::Ring>,
}
thread_local! { static JOB: RefCell<Job> = RefCell::default(); }

#[no_mangle]
pub extern "C" fn reserve(size: usize) -> *mut f64 {
    JOB.with_borrow_mut(|j| {
        if size > 1_048_576 {
            return std::ptr::null_mut();
        }
        j.input.resize(size, 0.0);
        j.input.as_mut_ptr()
    })
}

#[no_mangle]
pub extern "C" fn tubes(
    mode: u32,
    strands: usize,
    count: usize,
    radius: f64,
    sides: usize,
    fillet: f64,
    steps: usize,
) -> bool {
    JOB.with_borrow_mut(|job| {
        let Job {
            input,
            mesh,
            guide,
            rings,
            ..
        } = job;
        mesh.clear();
        if !(2..=256).contains(&count)
            || !(1..=64).contains(&strands)
            || !(3..=64).contains(&sides)
            || steps > 512
            || input.len() != 6 + 3 * strands * count
        {
            return false;
        }
        let circle: Vec<_> = (0..=sides)
            .map(|i| {
                let (s, c) = (i as f64 / sides as f64 * std::f64::consts::TAU).sin_cos();
                (-c, s)
            })
            .collect();
        let mut points = Vec::with_capacity(count);
        for (i, xyz) in input[6..].chunks_exact(count * 3).enumerate() {
            points.clear();
            points.extend(xyz.chunks_exact(3).map(V::read));
            rings.clear();
            match mode {
                0 | 1 => paths::cable(&points, fillet, rings),
                2 if steps > 0 => paths::spline(&points, steps, rings),
                3 if steps > 0 => {
                    let v = paths::preview(&points, fillet, steps, rings);
                    *guide = [v.0, v.1, v.2];
                }
                _ => return false,
            }
            if rings.len() < 2 || mesh.position.len() / 3 + rings.len() * (sides + 1) > 262144 {
                return false;
            }
            let tint = if mode == 1 {
                Some(V::read(if i % 4 == 0 { input } else { &input[3..] }))
            } else {
                None
            };
            mesh.extrude(rings, radius, &circle, tint);
        }
        true
    })
}

// Record: vertex/index counts, object matrix, normal matrix, RGB, P, N, UV, optional indices.
#[no_mangle]
pub extern "C" fn batch() -> bool {
    JOB.with_borrow_mut(|job| {
        let mesh = &mut job.mesh;
        mesh.clear();
        let mut data = job.input.as_slice();
        while !data.is_empty() {
            if data.len() < 30 {
                return false;
            }
            let n = data[0] as usize;
            let indices = data[1] as usize;
            if n > 65535 || indices > 393210 || data.len() < 30 + 8 * n + indices {
                return false;
            }
            let base = (mesh.position.len() / 3) as u32;
            let m = &data[2..18];
            let normal = &data[18..27];
            let tint = V::read(&data[27..]);
            let (pos, rest) = data[30..].split_at(n * 3);
            let (norm, rest) = rest.split_at(n * 3);
            let (uv, rest) = rest.split_at(n * 2);
            for (p, d) in pos.chunks_exact(3).zip(norm.chunks_exact(3)) {
                (V::read(p).transform(m, 4) + V::read(&m[12..])).push(&mut mesh.position);
                V::read(d)
                    .transform(normal, 3)
                    .unit()
                    .push(&mut mesh.normal);
                tint.push(&mut mesh.color);
            }
            mesh.uv.extend(uv.iter().map(|&x| x as f32));
            if indices == 0 {
                mesh.index.extend(base..base + n as u32);
            } else {
                for &v in &rest[..indices] {
                    if v as usize >= n {
                        return false;
                    }
                    mesh.index.push(base + v as u32);
                }
            }
            data = &rest[indices..];
        }
        !mesh.index.is_empty()
    })
}

#[no_mangle]
pub extern "C" fn output(field: u32) -> usize {
    JOB.with_borrow(|j| match field {
        0 => j.mesh.position.as_ptr() as usize,
        1 => j.mesh.normal.as_ptr() as usize,
        2 => j.mesh.uv.as_ptr() as usize,
        3 => j.mesh.color.as_ptr() as usize,
        4 => j.mesh.index.as_ptr() as usize,
        5 => j.mesh.position.len() / 3,
        6 => j.mesh.index.len(),
        7 => j.guide.as_ptr() as usize,
        _ => 0,
    })
}

// A group of identical unit boxes shares its parent's component-space transform.
// Emit column-major matrices directly into an InstancedMesh attribute.
#[no_mangle]
pub extern "C" fn blocks() -> usize {
    JOB.with_borrow_mut(|job| {
        let data = &job.input;
        if data.len() < 16 || (data.len() - 16) % 9 != 0 {
            return 0;
        }
        let matrices = &mut job.transforms;
        matrices.clear();
        let m = &data[..16];
        for b in data[16..].chunks_exact(9) {
            for axis in 0..3 {
                (V::read(&m[axis * 4..]) * b[axis]).push(matrices);
                matrices.push(0.);
            }
            (V::read(&b[3..]).transform(m, 4) + V::read(&m[12..])).push(matrices);
            matrices.push(1.);
        }
        for b in data[16..].chunks_exact(9) {
            V::read(&b[6..]).push(matrices);
        }
        matrices.as_ptr() as usize
    })
}
