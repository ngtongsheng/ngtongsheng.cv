"""Fits lamp light and moon shadow into 8-bit images, and reads and writes those images.

stored = sRGB(light / (light + range)); light = range * s / (1 - s) with s = linear(stored). Nothing clips, and the
steps stay finest around `range`, where the eye looks.
"""

import os

import bpy
import numpy as np


def encode(light, reach):
    share = light / (light + reach)
    return np.where(share <= 0.0031308, share * 12.92, 1.055 * np.maximum(share, 1e-9) ** (1 / 2.4) - 0.055)


def decode(stored, reach):
    share = np.where(stored <= 0.04045, stored / 12.92, ((stored + 0.055) / 1.055) ** 2.4)
    share = np.minimum(share, 254.5 / 255)
    return reach * share / (1 - share)


def to_bytes(stored):
    return np.round(np.clip(stored, 0, 1) * 255).astype(np.uint8)


def save_image(path, stored, quality):
    """`stored` is (height, width, 3) in 0..1, first row at the bottom. Values are written as they are."""
    height, width = stored.shape[:2]
    image = bpy.data.images.new("out", width, height, is_data=True)
    pixels = np.ones((height, width, 4), np.float32)
    pixels[..., :3] = stored
    image.pixels.foreach_set(pixels.ravel())
    image.file_format = {".avif": "AVIF", ".webp": "WEBP", ".png": "PNG"}[os.path.splitext(path)[1]]
    image.save(filepath=path, quality=quality)
    bpy.data.images.remove(image)


def load_image(path):
    image = bpy.data.images.load(path)
    image.colorspace_settings.name = "Non-Color"
    width, height = image.size
    pixels = np.empty(width * height * 4, np.float32)
    image.pixels.foreach_get(pixels)
    bpy.data.images.remove(image)
    return pixels.reshape(height, width, 4)[..., :3]
