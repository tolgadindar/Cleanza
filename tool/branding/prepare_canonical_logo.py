from collections import deque
from pathlib import Path
import sys

import numpy as np
from PIL import Image, ImageFilter


def connected_white_background(rgb: np.ndarray) -> np.ndarray:
    height, width, _ = rgb.shape
    bright = rgb.min(axis=2) >= 236
    neutral = (rgb.max(axis=2) - rgb.min(axis=2)) <= 14
    candidate = bright & neutral
    background = np.zeros((height, width), dtype=bool)
    queue: deque[tuple[int, int]] = deque()

    for x in range(width):
        if candidate[0, x]:
            queue.append((0, x))
        if candidate[height - 1, x]:
            queue.append((height - 1, x))
    for y in range(height):
        if candidate[y, 0]:
            queue.append((y, 0))
        if candidate[y, width - 1]:
            queue.append((y, width - 1))

    while queue:
        y, x = queue.popleft()
        if background[y, x] or not candidate[y, x]:
            continue
        background[y, x] = True
        if y > 0:
            queue.append((y - 1, x))
        if y + 1 < height:
            queue.append((y + 1, x))
        if x > 0:
            queue.append((y, x - 1))
        if x + 1 < width:
            queue.append((y, x + 1))
    return background


def save_square_logo(source_path: Path, destination: Path) -> Image.Image:
    source = Image.open(source_path).convert("RGB")
    rgb = np.asarray(source)
    background = connected_white_background(rgb)
    foreground = ~background
    # Contract the cutout by two source pixels. This removes the baked white
    # matte and isolated edge crumbs; high-quality UI downscaling restores a
    # smooth antialiased silhouette without a light halo on dark surfaces.
    alpha_image = Image.fromarray(
        np.where(foreground, 255, 0).astype(np.uint8),
        "L",
    ).filter(ImageFilter.MinFilter(5))
    alpha = np.asarray(alpha_image)
    foreground = alpha > 0
    rgba = np.dstack((rgb, alpha))
    ys, xs = np.where(foreground)
    left, right = int(xs.min()), int(xs.max()) + 1
    top, bottom = int(ys.min()), int(ys.max()) + 1
    cropped = Image.fromarray(rgba, "RGBA").crop((left, top, right, bottom))

    padding = max(24, round(max(cropped.size) * 0.06))
    side = max(cropped.size) + padding * 2
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    canvas.alpha_composite(
        cropped,
        ((side - cropped.width) // 2, (side - cropped.height) // 2),
    )
    destination.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(destination, optimize=True)
    return canvas


def save_launcher_variant(logo: Image.Image, destination: Path, size: int) -> None:
    background = Image.new("RGB", (size, size), "#2f3e2e")
    mark = logo.copy()
    mark.thumbnail((round(size * 0.84), round(size * 0.84)), Image.Resampling.LANCZOS)
    background.paste(
        mark,
        ((size - mark.width) // 2, (size - mark.height) // 2),
        mark,
    )
    destination.parent.mkdir(parents=True, exist_ok=True)
    background.save(destination, optimize=True)


def main() -> None:
    if len(sys.argv) not in (2, 3):
        raise SystemExit(
            "Usage: prepare_canonical_logo.py <source.png> [--canonical-only]"
        )
    canonical_only = len(sys.argv) == 3 and sys.argv[2] == "--canonical-only"
    root = Path(__file__).resolve().parents[2]
    canonical = root / "assets/images/cleanza-logo.png"
    logo = save_square_logo(Path(sys.argv[1]), canonical)

    if canonical_only:
        print(
            f"canonical={canonical} size={logo.width}x{logo.height} "
            f"corner_alpha={logo.getpixel((0, 0))[3]}"
        )
        return

    for path in (
        root / "web-landing/public/cleanza-logo.png",
        root / "web-admin/public/cleanza-logo.png",
    ):
        path.parent.mkdir(parents=True, exist_ok=True)
        logo.save(path, optimize=True)

    launcher_targets = {
        root / "web/cleanza-favicon.png": 192,
        root / "web/icons/Cleanza-192.png": 192,
        root / "web/icons/Cleanza-512.png": 512,
        root / "web/icons/Cleanza-maskable-192.png": 192,
        root / "web/icons/Cleanza-maskable-512.png": 512,
        root / "web-landing/public/icon-192.png": 192,
        root / "web-landing/public/icon-512.png": 512,
        root / "web-landing/public/apple-touch-icon.png": 180,
        root / "assets/images/cleanza_launcher_android.png": 1024,
        root / "assets/images/cleanza_launcher_ios.png": 1024,
    }
    for destination, size in launcher_targets.items():
        save_launcher_variant(logo, destination, size)

    favicon = logo.copy()
    favicon.thumbnail((256, 256), Image.Resampling.LANCZOS)
    favicon.save(root / "web-landing/public/favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])

    preview = Image.new("RGB", (1200, 600), "white")
    preview.paste((47, 62, 46), (600, 0, 1200, 600))
    preview_mark = logo.copy()
    preview_mark.thumbnail((500, 500), Image.Resampling.LANCZOS)
    preview.paste(preview_mark, (50, 50), preview_mark)
    preview.paste(preview_mark, (650, 50), preview_mark)
    preview_path = root / "tmp/imagegen/cleanza-logo-qa.png"
    preview_path.parent.mkdir(parents=True, exist_ok=True)
    preview.save(preview_path, optimize=True)

    print(
        f"canonical={canonical} size={logo.width}x{logo.height} "
        f"corner_alpha={logo.getpixel((0, 0))[3]}"
    )


if __name__ == "__main__":
    main()
