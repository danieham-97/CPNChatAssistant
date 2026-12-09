import base64
import io
import json
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError

import app as service
import index_cpn as idx
from catalog import parse_listing
from comparisons import photo_metadata, research_photo
from fastapi.testclient import TestClient
from PIL import Image

CPN = "https://cropprotectionnetwork.org/encyclopedia/gray-leaf-spot-of-corn"


def output(text, annotations=None):
    return {
        "status": "completed",
        "output": [
            {
                "type": "message",
                "content": [
                    {
                        "type": "output_text",
                        "text": text,
                        "annotations": annotations or [],
                    }
                ],
            }
        ],
    }


class FieldGuideTests(unittest.TestCase):
    def test_listing_beyond_visible_pagination(self):
        raw = b'<div id="app"><p>913 Results Found</p><a href="/encyclopedia/corn"><h3>Corn</h3></a><a href="/library?q=&amp;page=20">20</a></div>'
        rows, pages = parse_listing(raw)
        self.assertEqual(len(rows), 1)
        self.assertIn(46, pages)

    def test_document_refresh_replaces_passages_and_keeps_caption(self):
        raw = b'<main><h1>Corn scouting</h1><p>Veins bound rectangular lesions.</p><div><v-image source="/img/a.jpg"></v-image><div class="bard">Rectangular lesion on corn</div><div class="italic">Image: Example</div></div></main>'
        rec = idx.extract(raw, CPN)
        self.assertEqual(rec["photos"][0]["credit"], "Example")
        with (
            tempfile.TemporaryDirectory(dir=service.ROOT.parent) as d,
            patch.object(idx, "DB", Path(d) / "test.sqlite"),
        ):
            with sqlite3.connect(idx.DB) as con:
                idx.prepare(con)
                idx.save(con, CPN, rec)
                self.assertEqual(idx.search("lesions")[0]["url"], CPN)
                idx.save(con, CPN, dict(rec, body="Check the lower canopy."))
                self.assertEqual(idx.search("rectangular"), [])
                self.assertEqual(idx.search("canopy")[0]["title"], "Corn scouting")

    def test_trusted_citations_and_evidence_validation(self):
        note = "Check the shape of the lesion. [A]"
        annotation = {
            "type": "url_citation",
            "url": CPN,
            "title": "Gray leaf spot",
            "start_index": note.index("["),
            "end_index": len(note),
        }
        fake = dict(
            annotation, url="https://cropprotectionnetwork.org.example.net/article"
        )
        records = service.web_evidence(output(note, [annotation, fake]))
        self.assertEqual(len(records), 1)
        self.assertEqual(records[0]["url"], CPN)
        result = service.assemble(
            {
                "state": "answer",
                "paragraphs": [{"text": "Unsupported", "evidence_ids": ["S99"]}],
                "photo_id": "",
                "observation": "invisible",
            },
            {"S1": records[0]},
            {},
            False,
        )
        self.assertNotIn("Unsupported", str(result))
        self.assertEqual(result["observation"], "")
        self.assertEqual(
            service.canonical("https://cropprotectionnetwork.org@other.example/a"), None
        )

    def test_live_api_contract_with_image_and_citation(self):
        client = TestClient(service.app)
        buf = io.BytesIO()
        Image.new("RGB", (40, 20), "green").save(buf, format="PNG")
        image = "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()
        note = "Look for narrow lesions between veins. [A]"
        citation = {
            "type": "url_citation",
            "url": CPN,
            "title": "Gray Leaf Spot of Corn",
            "start_index": note.index("["),
            "end_index": len(note),
        }

        def responder(payload):
            pic = payload["input"][0]["content"][1]
            self.assertEqual(pic["type"], "input_image")
            self.assertTrue(pic["image_url"].startswith("data:image/jpeg;base64,"))
            if "tools" in payload:
                self.assertIn(
                    "cropprotectionnetwork.org",
                    payload["tools"][0]["filters"]["allowed_domains"],
                )
                return output(note, [citation])
            supplied = json.loads(payload["input"][0]["content"][0]["text"])
            self.assertEqual(supplied["region"], "Iowa")
            sid = next(x["id"] for x in supplied["evidence"] if x["url"] == CPN)
            return output(
                json.dumps(
                    dict(
                        state="answer",
                        observation="A green surface is visible.",
                        paragraphs=[
                            dict(
                                text="Check for narrow lesions between the veins.",
                                evidence_ids=[sid],
                            )
                        ],
                        photo_id="gray",
                        question="Do the spots have this shape?",
                    )
                )
            )

        with (
            patch.dict(
                "os.environ", {"OPENAI_API_KEY": "fixture", "CPN_SITE_FIGURES": "0"}
            ),
            patch.object(service, "provider", side_effect=responder) as mock,
        ):
            r = client.post(
                "/api/chat",
                json={
                    "message": "Compare with gray leaf spot",
                    "region": "Iowa",
                    "crop": "corn",
                    "photo": image,
                },
            )
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(mock.call_count, 2)
        self.assertEqual(r.json()["sources"][0]["url"], CPN)
        self.assertEqual(r.json()["photo"]["id"], "gray")

    def test_only_credited_scientific_photos_with_matching_subjects(self):
        record = {
            "title": "File:Example species on beans.jpg",
            "imageinfo": [
                {
                    "mime": "image/jpeg",
                    "thumburl": "https://upload.wikimedia.org/example.jpg",
                    "descriptionurl": "https://commons.wikimedia.org/wiki/File:Example.jpg",
                    "extmetadata": {
                        k: {"value": v}
                        for k, v in {
                            "Artist": "Example Extension Photographer",
                            "ImageDescription": "Example species on bean",
                            "Credit": '<a href="https://www.ipmimages.org/browse/detail.cfm?imgnum=123">Image 123</a>',
                            "LicenseShortName": "CC BY 3.0 us",
                            "LicenseUrl": "https://creativecommons.org/licenses/by/3.0/us/",
                        }.items()
                    },
                }
            ],
        }
        self.assertIsNotNone(photo_metadata(record, "Example species", "bean"))
        self.assertIsNone(photo_metadata(record, "Different species", "bean"))
        self.assertIsNone(photo_metadata(record, "Example species", "wheat"))
        record["imageinfo"][0]["extmetadata"]["Credit"] = {"value": "uncredited"}
        self.assertIsNone(photo_metadata(record, "Example species", "bean"))
        with patch("comparisons.lookup") as lookup:
            self.assertIsNone(
                research_photo("PHOTO_LOOKUP: Example species | bean", {})
            )
            lookup.assert_not_called()

    def test_staging_protects_chat_preview_and_widget(self):
        client = TestClient(service.app)
        with patch.dict("os.environ", {"STAGING_PASSWORD": "local-test-password"}):
            for path in ["/", "/api/status", "/widget.js"]:
                self.assertEqual(client.get(path).status_code, 401)
            self.assertEqual(
                client.post("/api/chat", json={"message": "Test"}).status_code, 401
            )
            self.assertEqual(client.get("/healthz").status_code, 200)
            self.assertEqual(
                client.get("/api/status", auth=("tester", "wrong")).status_code, 401
            )
            self.assertEqual(
                client.get(
                    "/api/status", auth=("tester", "local-test-password")
                ).status_code,
                200,
            )

    def test_rejected_key_keeps_field_guide_available_until_key_changes(self):
        client = TestClient(service.app)
        question = {"message": "How can I recognize gray leaf spot in corn?"}
        with (
            patch.dict(service.os.environ, {"OPENAI_API_KEY": "first-test-value"}),
            patch.object(service, "rejected_key_digest", None),
            patch.object(service, "urlopen", side_effect=HTTPError(
                "https://api.openai.com/v1/responses", 401, "Unauthorized", {}, None
            )) as upstream,
        ):
            self.assertTrue(client.get("/api/status").json()["live"])
            first = client.post("/api/chat", json=question)
            self.assertEqual(first.status_code, 503)
            self.assertEqual(first.json()["detail"], service.LIVE_AUTH_MESSAGE)
            self.assertFalse(client.get("/api/status").json()["live"])
            self.assertEqual(client.post("/api/chat", json=question).status_code, 503)
            upstream.assert_called_once()
            self.assertEqual(client.get("/").status_code, 200)
            service.os.environ["OPENAI_API_KEY"] = "replacement-test-value"
            self.assertTrue(client.get("/api/status").json()["live"])

    def test_live_provider_errors_explain_quota_and_rate_limits(self):
        for code, description in [
            ("credit_balance_exhausted", "out of credits"),
            ("insufficient_quota", "usage quota"),
            ("rate_limit_exceeded", "limiting requests"),
        ]:
            with self.subTest(code=code):
                body = json.dumps({"error": {"code": code, "message": "private input"}})
                error = HTTPError("", 429, "", {}, io.BytesIO(body.encode()))
                with (
                    patch.dict(service.os.environ, {"OPENAI_API_KEY": "test-key"}),
                    patch.object(service, "urlopen", side_effect=error),
                    self.assertLogs(service.logger, level="WARNING") as logs,
                ):
                    response = TestClient(service.app).post(
                        "/api/chat", json={"message": "How do I recognize gray leaf spot?"}
                    )
                self.assertEqual(response.status_code, 503)
                self.assertIn(description, response.json()["detail"])
                self.assertNotIn("private input", response.text + str(logs.output))

    def test_no_key_and_invalid_images(self):
        client = TestClient(service.app)
        with patch.dict("os.environ", {"OPENAI_API_KEY": ""}):
            self.assertFalse(client.get("/api/status").json()["live"])
            self.assertEqual(
                client.post("/api/chat", json={"message": "photo"}).status_code, 503
            )
        with (
            patch.dict("os.environ", {"OPENAI_API_KEY": "fixture"}),
            patch.object(service, "provider") as mock,
        ):
            r = client.post(
                "/api/chat",
                json={"message": "photo", "photo": "data:image/png;base64,YQ=="},
            )
            self.assertEqual(r.status_code, 422)
            mock.assert_not_called()
        self.assertEqual(client.get("/widget.js").status_code, 200)


if __name__ == "__main__":
    unittest.main()
