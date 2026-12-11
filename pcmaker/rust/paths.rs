use super::V;

pub type Ring = (V, V);

#[derive(Clone, Copy)]
enum Segment {
    Line(V, V),
    Bend(V, V, V),
    Cubic(V, V, V, V),
}

impl Segment {
    fn at(self, t: f64) -> V {
        match self {
            Self::Line(a, b) => {
                if t == 1.0 {
                    b
                } else {
                    a.lerp(b, t)
                }
            }
            Self::Bend(a, b, c) => {
                let u = 1.0 - t;
                a * (u * u) + b * (2.0 * u * t) + c * (t * t)
            }
            Self::Cubic(a, b, c, d) => a + b * t + c * (t * t) + d * (t * t * t),
        }
    }

    fn ring(self, t: f64) -> Ring {
        let tangent = match self {
            Self::Line(a, b) => (b - a).unit(),
            _ => derivative(|u| self.at(u), t),
        };
        (self.at(t), tangent)
    }
}

fn derivative(f: impl Fn(f64) -> V, t: f64) -> V {
    (f((t + 0.0001).min(1.0)) - f((t - 0.0001).max(0.0))).unit()
}

fn rounded(points: &[V], radius: f64) -> Vec<Segment> {
    let mut parts = Vec::with_capacity(points.len() * 2);
    let mut prev = points[0];
    for abc in points.windows(3) {
        let (a, b, c) = (abc[0], abc[1], abc[2]);
        let left = (a - b).length();
        let right = (b - c).length();
        let cut = radius.min(left * 0.4).min(right * 0.4);
        let start = if left > 0.0 { b.lerp(a, cut / left) } else { b };
        let end = if right > 0.0 {
            b.lerp(c, cut / right)
        } else {
            b
        };
        if (prev - start).length() > 1e-6 {
            parts.push(Segment::Line(prev, start));
        }
        if (start - end).length() > 1e-6 {
            parts.push(Segment::Bend(start, b, end));
        }
        prev = end;
    }
    let end = points[points.len() - 1];
    if (prev - end).length() > 1e-6 {
        parts.push(Segment::Line(prev, end));
    }
    parts
}

pub fn cable(points: &[V], radius: f64, rings: &mut Vec<Ring>) {
    let parts = rounded(points, radius);
    if parts.is_empty() {
        return;
    }
    rings.push(parts[0].ring(0.0));
    for part in parts {
        let steps = if matches!(part, Segment::Line(..)) {
            1
        } else {
            let angle = part.ring(0.0).1.angle(part.ring(1.0).1);
            ((angle * if radius > 0.15 { 5.0 } else { 3.0 }).ceil() as usize).max(1)
        };
        for i in 1..=steps {
            rings.push(part.ring(i as f64 / steps as f64));
        }
    }
}

// Use the same chord table and tangent step as the Three.js path used for picking.
const SAMPLES: usize = 200;
struct Arc([f64; SAMPLES + 1]);
impl Arc {
    fn new(f: impl Fn(f64) -> V) -> Self {
        let mut lengths = [0.0; SAMPLES + 1];
        let mut last = f(0.0);
        for i in 1..=SAMPLES {
            let p = f(i as f64 / SAMPLES as f64);
            lengths[i] = lengths[i - 1] + (p - last).length();
            last = p;
        }
        Self(lengths)
    }
    fn length(&self) -> f64 {
        self.0[SAMPLES]
    }
    fn parameter(&self, u: f64) -> f64 {
        let d = self.length() * u;
        let i = self.0.partition_point(|&x| x < d).min(SAMPLES);
        if i == 0 || self.0[i] == d {
            return i as f64 / SAMPLES as f64;
        }
        let fraction = (d - self.0[i - 1]) / (self.0[i] - self.0[i - 1]);
        ((i - 1) as f64 + fraction) / SAMPLES as f64
    }
}

fn uniform(path: impl Fn(f64) -> V, steps: usize, rings: &mut Vec<Ring>) {
    let arc = Arc::new(&path);
    for i in 0..=steps {
        let t = arc.parameter(i as f64 / steps as f64);
        rings.push((path(t), derivative(&path, t)));
    }
}

pub fn preview(points: &[V], radius: f64, steps: usize, rings: &mut Vec<Ring>) -> V {
    let mut total = 0.0;
    let parts: Vec<_> = rounded(points, radius)
        .into_iter()
        .map(|curve| {
            let arc = Arc::new(|t| curve.at(t));
            total += arc.length();
            (curve, arc, total)
        })
        .collect();
    let path = |u: f64| {
        let d = u * total;
        let i = parts.partition_point(|p| p.2 < d);
        if let Some((curve, arc, end)) = parts.get(i) {
            let t = 1.0 - (end - d) / arc.length();
            curve.at(if matches!(curve, Segment::Line(..)) {
                t
            } else {
                arc.parameter(t)
            })
        } else {
            points[points.len() - 1]
        }
    };
    if total > 0.0 {
        uniform(path, steps, rings);
    }
    path(0.94)
}

pub fn spline(points: &[V], steps: usize, rings: &mut Vec<Ring>) {
    let mut parts = Vec::with_capacity(points.len() - 1);
    for i in 0..points.len() - 1 {
        let (b, c) = (points[i], points[i + 1]);
        let a = if i > 0 { points[i - 1] } else { (b - c) + b };
        let d = points.get(i + 2).copied().unwrap_or((c - b) + c);
        let mut l = (b - a).length().sqrt();
        let mut m = (c - b).length().sqrt();
        let mut r = (d - c).length().sqrt();
        if m < 1e-4 {
            m = 1.0;
        }
        if l < 1e-4 {
            l = m;
        }
        if r < 1e-4 {
            r = m;
        }
        let s = ((b - a) / l - (c - a) / (l + m) + (c - b) / m) * m;
        let t = ((c - b) / m - (d - b) / (m + r) + (d - c) / r) * m;
        parts.push(Segment::Cubic(
            b,
            s,
            b * (-3.0) + c * 3.0 - s * 2.0 - t,
            b * 2.0 - c * 2.0 + s + t,
        ));
    }
    uniform(
        |t| {
            let x = t * parts.len() as f64;
            let i = (x as usize).min(parts.len() - 1);
            parts[i].at(x - i as f64)
        },
        steps,
        rings,
    );
}
