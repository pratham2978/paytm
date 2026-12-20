"""Heuristic OpenCV contour-based number-plate candidate detector (Phase 10 — Part 3).

Note: Heuristic contour detector, NOT a trained object detection model.
If no candidate is found, callers should OCR the full image rather than assuming
a plate is absent.
"""

from __future__ import annotations

from dataclasses import dataclass
import cv2
import numpy as np


@dataclass
class PlateCandidate:
    image: np.ndarray
    x: int
    y: int
    width: int
    height: int
    area: int
    aspect_ratio: float


def detect_plate_candidates(
    image: np.ndarray,
    min_area: int = 500,
    max_candidates: int = 10,
) -> list[PlateCandidate]:
    if image is None or image.size == 0:
        raise ValueError("Invalid image")

    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY) if len(image.shape) == 3 else image
    filtered = cv2.bilateralFilter(gray, 11, 17, 17)
    edges = cv2.Canny(filtered, 30, 200)
    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (5, 3))
    edges = cv2.morphologyEx(edges, cv2.MORPH_CLOSE, kernel)

    contours, _ = cv2.findContours(edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    candidates: list[PlateCandidate] = []

    for contour in contours:
        x, y, w, h = cv2.boundingRect(contour)
        area = w * h
        if area < min_area or h == 0:
            continue
        aspect_ratio = w / float(h)
        if 1.8 <= aspect_ratio <= 6.0:
            crop = image[y : y + h, x : x + w]
            candidates.append(
                PlateCandidate(
                    image=crop,
                    x=x,
                    y=y,
                    width=w,
                    height=h,
                    area=area,
                    aspect_ratio=round(aspect_ratio, 2),
                )
            )

    candidates.sort(key=lambda c: c.area, reverse=True)
    return candidates[:max_candidates]
