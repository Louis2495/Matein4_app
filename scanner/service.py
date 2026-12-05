"""Matein4's photo-to-board service. No photos are retained."""
import io
import json
import logging
import threading

import chess
import numpy as np
import torch
import cv2
from PIL import Image, ImageOps, UnidentifiedImageError
from recap import CfgNode, URI

from chesscog.core import DEVICE, device
from chesscog.core.exceptions import ChessboardNotLocatedException
from chesscog.corner_detection import find_corners, resize_image
from chesscog.recognition.recognition import ChessRecognizer
from chesscog.occupancy_classifier import create_dataset as occupancy_crops
from chesscog.piece_classifier import create_dataset as piece_crops

MAX_BYTES = 5_000_000
MAX_PIXELS = 4_000_000
REVIEW_THRESHOLD = 0.95
ORDER = [chess.square(file, rank) for rank in range(7, -1, -1) for file in range(8)]


class Recognizer(ChessRecognizer):
    @classmethod
    def _load_classifier(cls, folder):
        # These are the fixed upstream release files verified by prepare-models.sh.
        # Uploaded photos never determine the model path or supply a checkpoint.
        config = CfgNode.load_yaml_with_base(next(folder.glob("*.yaml")))
        model = torch.load(next(folder.glob("*.pt")), map_location=DEVICE, weights_only=False)
        return config, device(model).eval()

    def locate(self, image, normalized_corners):
        image, _ = resize_image(self._corner_detection_cfg, image)
        if normalized_corners is None:
            corners = find_corners(self._corner_detection_cfg, image)
        else:
            height, width = image.shape[:2]
            corners = normalized_corners * np.array([width, height], dtype=np.float32)
        return image, corners

    @torch.inference_mode()
    def scan(self, image, near_white, corners):
        occupancy_view = self.warp(image, corners, occupancy_crops.SQUARE_SIZE, occupancy_crops)
        occupancy_images = [
            self._occupancy_transforms(Image.fromarray(occupancy_crops.crop_square(occupancy_view, square, near_white)))
            for square in chess.SQUARES
        ]
        occupancy = self._occupancy_model(device(torch.stack(occupancy_images))).softmax(-1).cpu().numpy()
        confidence = occupancy.max(axis=-1)
        occupied = np.flatnonzero(occupancy.argmax(axis=-1) == self._occupancy_cfg.DATASET.CLASSES.index("occupied"))
        pieces = [""] * 64
        if occupied.size:
            piece_view = self.warp(image, corners, piece_crops.MARGIN, piece_crops)
            piece_images = [
                self._pieces_transforms(Image.fromarray(piece_crops.crop_square(piece_view, square, near_white)))
                for square in occupied
            ]
            predictions = self._pieces_model(device(torch.stack(piece_images))).softmax(-1).cpu().numpy()
            confidence[occupied] *= predictions.max(axis=-1)
            for square, code in zip(occupied, predictions.argmax(axis=-1)):
                pieces[square] = self._piece_classes[code].symbol()
        return {
            "squares": [pieces[square] for square in ORDER],
            "uncertain": [index for index, square in enumerate(ORDER) if confidence[square] < REVIEW_THRESHOLD],
        }

    @staticmethod
    def warp(image, corners, margin, crops):
        # Preserve the selected near edge even when it is diagonal in the image.
        far = margin + crops.BOARD_SIZE
        target = np.array([[margin, margin], [far, margin], [far, far], [margin, far]], dtype=np.float32)
        transform = cv2.getPerspectiveTransform(corners.astype(np.float32), target)
        return cv2.warpPerspective(image, transform, (crops.IMG_SIZE, crops.IMG_SIZE))


def parse_corners(raw):
    if raw is None:
        return None
    if len(raw) > 256:
        raise ValueError("Corner data is too long")
    points = np.asarray(json.loads(raw), dtype=np.float32)
    if points.shape != (4, 2) or not np.isfinite(points).all() or (points < 0).any() or (points > 1).any():
        raise ValueError("Invalid corner coordinates")
    vertices = points.reshape(-1, 1, 2)
    if not cv2.isContourConvex(vertices) or cv2.contourArea(vertices, oriented=True) < 0.015:
        raise ValueError("Corners must form a clockwise quadrilateral")
    return points


def quality(result):
    squares = result["squares"]
    flags = abs(squares.count("K") - 1) + abs(squares.count("k") - 1)
    flags += sum(piece.lower() == "p" for piece in squares[:8] + squares[-8:])
    return flags, len(result["uncertain"])


def create_app(scan):
    inference_lock = threading.Lock()

    def app(environ, start_response):
        def respond(status, payload):
            body = json.dumps(payload).encode()
            start_response(status, [
                ("Content-Type", "application/json"),
                ("Content-Length", str(len(body))),
                ("Cache-Control", "no-store"),
            ])
            return [body]

        route = (environ.get("REQUEST_METHOD"), environ.get("PATH_INFO"))
        if route == ("GET", "/health"):
            return respond("200 OK", {"ready": True})
        if route != ("POST", "/scan"):
            return respond("404 Not Found", {"error": "Unknown scanner route."})
        near = environ.get("HTTP_X_BOARD_NEAR_SIDE")
        if environ.get("CONTENT_TYPE") != "image/jpeg" or near not in {"white", "black"}:
            return respond("400 Bad Request", {"error": "Choose a JPEG photo and the side closest to the camera."})
        try:
            corners = parse_corners(environ.get("HTTP_X_BOARD_CORNERS"))
        except (ValueError, TypeError, OverflowError):
            return respond("400 Bad Request", {"error": "Mark all four board corners in the shown order."})
        try:
            size = int(environ.get("CONTENT_LENGTH") or 0)
        except ValueError:
            size = 0
        if not 0 < size <= MAX_BYTES:
            return respond("413 Payload Too Large", {"error": "Choose a smaller photo."})
        try:
            with Image.open(io.BytesIO(environ["wsgi.input"].read(size)), formats=["JPEG"]) as photo:
                if photo.width * photo.height > MAX_PIXELS:
                    return respond("413 Payload Too Large", {"error": "Choose a smaller photo."})
                image = np.asarray(ImageOps.exif_transpose(photo).convert("RGB"))
        except (OSError, ValueError, UnidentifiedImageError, Image.DecompressionBombError):
            return respond("400 Bad Request", {"error": "The photo could not be read."})
        try:
            with inference_lock:
                result = scan(image, near == "white", corners)
        except (ChessboardNotLocatedException, cv2.error, ValueError, IndexError):
            return respond("422 Unprocessable Entity", {"error": "The board could not be located. Retake the photo with all four corners visible."})
        except Exception:
            logging.exception("Chessboard recognition failed")
            return respond("503 Service Unavailable", {"error": "Photo recognition is temporarily unavailable."})
        return respond("200 OK", result)

    return app


def application():
    torch.set_num_threads(2)
    primary = Recognizer()
    backup_path = URI("models://transfer")
    backup = Recognizer(backup_path) if backup_path.is_dir() else None

    def scan(image, near_white, corners):
        prepared, located = primary.locate(image, corners)
        first = primary.scan(prepared, near_white, located)
        flags, uncertain = quality(first)
        if backup is None or (flags == 0 and uncertain <= 12):
            return first
        second = backup.scan(prepared, near_white, located)
        winner = min((first, second), key=quality)
        disagreements = {
            index for index, pieces in enumerate(zip(first["squares"], second["squares"])) if pieces[0] != pieces[1]
        }
        return {"squares": winner["squares"], "uncertain": sorted(set(winner["uncertain"]) | disagreements)}

    return create_app(scan)
