# Tileable layered-rock textures: height -> normal map, colour detail map, roughness. All periodic, so they tile seamlessly.
import numpy as np
from PIL import Image
N = 1024; rng = np.random.default_rng(7)
fy, fx = np.meshgrid(np.fft.fftfreq(N) * N, np.fft.fftfreq(N) * N, indexing="ij")
def spectral(beta, ax=1.0, ay=1.0, lo=1.0, hi=None, seed=None):
    r = np.random.default_rng(seed); w = r.standard_normal((N, N))
    f = np.sqrt((fx * ax) ** 2 + (fy * ay) ** 2); f[0, 0] = 1
    filt = 1 / f ** beta; filt[f < lo] = 0
    if hi: filt *= np.exp(-(f / hi) ** 2)
    n = np.real(np.fft.ifft2(np.fft.fft2(w) * filt)); n -= n.mean(); return n / n.std()
v, u = np.meshgrid(np.arange(N) / N, np.arange(N) / N, indexing="ij")   # v down the rows (vertical on the face)
warp = spectral(2.2, lo=1, seed=1) * 0.35 + spectral(1.6, lo=4, seed=2) * 0.08
K = 7; s = v * K + warp
fr = s - np.floor(s); step = np.floor(s) + np.clip((fr - 0.62) / 0.38, 0, 1) ** 2 * (3 - 2 * np.clip((fr - 0.62) / 0.38, 0, 1))
ss = np.clip((fr - 0.62) / 0.38, 0, 1); ss = ss * ss * (3 - 2 * ss)
strata = (ss - fr) * 0.55 / K + (np.abs(np.sin(np.pi * fr)) ** 0.3) * 0.015                                      # one ledge per band: a sloping face, then a step out (periodic)
lay = np.sin(2 * np.pi * (v * K * 3 + warp * 2)) * 0.012 # fine bedding lines
cr = spectral(1.5, ax=2.6, ay=0.45, lo=2, seed=3); cracks = -(1 - np.abs(np.tanh(cr * 1.2))) ** 6   # vertical crevices
cr2 = spectral(1.3, ax=1, ay=1, lo=8, seed=4); cracks2 = -(1 - np.abs(np.tanh(cr2))) ** 10
fine = spectral(1.2, lo=16, seed=5) + 0.5 * spectral(0.9, lo=64, seed=6)
blocks = spectral(2.0, ax=1.6, ay=0.7, lo=3, seed=8)
H = strata * 1.0 + lay + cracks * 0.06 + cracks2 * 0.025 + fine * 0.004 + blocks * 0.02
def grad(a): return (np.roll(a, -1, 1) - np.roll(a, 1, 1)) * 0.5, (np.roll(a, -1, 0) - np.roll(a, 1, 0)) * 0.5
gx, gy = grad(H); k = 90.0
nx, ny, nz = -gx * k * N / 1024 * 6, gy * k * N / 1024 * 6, np.ones_like(H)   # three.js normal maps: +y up in the image
L = np.sqrt(nx * nx + ny * ny + nz * nz); nx, ny, nz = nx / L, ny / L, nz / L
Image.fromarray(np.dstack([(nx * 0.5 + 0.5) * 255, (ny * 0.5 + 0.5) * 255, (nz * 0.5 + 0.5) * 255]).astype(np.uint8)).save("/home/user/tex/rock-n.png")
# cavity: below the local average = darker
def blur(a, r):
    fr_ = np.exp(-(fx ** 2 + fy ** 2) / (2 * (N / (2 * np.pi * r)) ** 2)); return np.real(np.fft.ifft2(np.fft.fft2(a) * fr_))
cav = H - blur(H, 6); cav = np.clip(cav / (cav.std() * 2.5), -1, 1)
top = np.clip(-gy * 400, 0, 1)                         # ledge tops catch dust
macro = spectral(2.4, lo=1, seed=9)
base = 0.74 + 0.07 * macro + 0.3 * cav + 0.1 * top + 0.04 * fine
tint = spectral(2.0, lo=2, seed=10) * 0.012
col = np.dstack([base * (1.0 + tint), base * (0.985), base * (0.96 - tint * 0.5)])
Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8)).save("/home/user/tex/rock-c.png")
lit = np.clip(nx * -0.4 + ny * 0.6 + nz * 0.7, 0, 1) * base
Image.fromarray((np.clip(np.tile(lit, (2, 2)), 0, 1) * 255).astype(np.uint8)).resize((1024, 1024)).save("/home/user/tex/lit.png")
print("ok", H.min(), H.max())
