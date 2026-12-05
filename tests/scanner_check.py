"""Check a running scanner with a locally sourced, labeled JPEG."""
import argparse
import json
import re
import urllib.error
import urllib.request
from pathlib import Path


def request(url, photo, side, corners=None):
    headers = {"Content-Type": "image/jpeg", "X-Board-Near-Side": side}
    if corners is not None:
        headers["X-Board-Corners"] = corners
    req = urllib.request.Request(url, data=photo, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=60) as response:
            return response.status, json.load(response)
    except urllib.error.HTTPError as error:
        return error.code, json.load(error)


def placement(squares):
    ranks = ["".join(piece or "." for piece in squares[i:i + 8]) for i in range(0, 64, 8)]
    return "/".join(re.sub(r"\.+", lambda match: str(len(match[0])), rank) for rank in ranks)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("photo", type=Path)
    parser.add_argument("expected_placement")
    parser.add_argument("--side", choices=["white", "black"], default="white")
    parser.add_argument("--corners")
    parser.add_argument("--url", default="http://127.0.0.1:8766/scan")
    args = parser.parse_args()
    photo = args.photo.read_bytes()

    status, result = request(args.url, photo, args.side, args.corners)
    assert status == 200, result
    assert len(result["squares"]) == 64
    assert all(re.fullmatch("[prnbqk]?", piece, re.IGNORECASE) for piece in result["squares"])
    assert all(isinstance(i, int) and 0 <= i < 64 for i in result["uncertain"])
    actual = placement(result["squares"])
    assert actual == args.expected_placement, (actual, args.expected_placement)
    assert request(args.url, b"not a JPEG", args.side)[0] == 400
    assert request(args.url, photo, args.side, "[[0,0]]")[0] == 400
    print(f"Recognized all 64 squares. Flagged {len(result['uncertain'])} for review.")


if __name__ == "__main__":
    main()
