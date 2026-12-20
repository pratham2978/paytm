"""Photo-quality assessment using OpenCV blur, brightness, contrast, and resolution (Phase 10 — Part 4)."""

from __future__ import annotations

from dataclasses import dataclass
import cv2
import numpy as np


@dataclass
class PhotoQuality:
    blur_score: float
    brightness: float
    contrast: float
    width: int
    height: int
    is_blurry: bool
    is_too_dark: bool
    is_overexposed: bool
    is_low_resolution: bool
    quality: str
    reasons: list[str]


def assess_photo_quality(
    image: np.ndarray,
    *,
    blur_min: float = 80.0,
    brightness_min: float = 45.0,
    brightness_max: float = 225.0,
    min_width: int = 640,
    min_height: int = 480,
) -> PhotoQuality:
    if image is None or image.size == 0:
        raise ValueError("Invalid image")

    height, width = image.shape[:2]
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY) if len(image.shape) == 3 else image

    blur_score = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    brightness = float(np.mean(gray))
    contrast = float(np.std(gray))

    is_blurry = blur_score < blur_min
    is_too_dark = brightness < brightness_min
    is_overexposed = brightness > brightness_max
    is_low_resolution = width < min_width or height < min_height

    reasons: list[str] = []
    if is_blurry:
        reasons.append("Image is blurry; please hold the camera steady and retake.")
    if is_too_dark:
        reasons.append("Image is too dark; please retake in better lighting.")
    if is_overexposed:
        reasons.append("Image is overexposed; please reduce glare and retake.")
    if is_low_resolution:
        reasons.append(f"Image resolution ({width}x{height}) is below recommended {min_width}x{min_height}.")

    if len(reasons) >= 2 or is_too_dark or (is_blurry and is_low_resolution):
        quality = "POOR"
    elif reasons:
        quality = "FAIR"
    else:
        quality = "GOOD"

    return PhotoQuality(
        blur_score=round(blur_score, 2),
        brightness=round(brightness, 2),
        contrast=round(contrast, 2),
        width=width,
        height=height,
        is_blurry=is_blurry,
        is_too_dark=is_too_dark,
        is_overexposed=is_overexposed,
        is_low_resolution=is_low_resolution,
        quality=quality,
        reasons=reasons,
    )
