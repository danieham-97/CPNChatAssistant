# CPN Field Guide test site

GitHub Pages publishes this branch from its root. The static site uses relative paths and requires no build step, server secrets or paid inference API. The Python application continues to live on the main branch.

Select **Enable AI** to load the DistilBERT question-answering model. It selects an answer from a saved guide or a passage returned by live search and links the source. On the first AI photo question, SmolVLM downloads separately and describes visible features. Model weights are approximately 66 MB for text and 179 MB for photos, plus runtime and tokenizer files. The browser caches files when possible. Download time, memory limits and browser storage policy affect availability.

**Search live sources** works independently of AI. It searches the public WordPress endpoints of Wisconsin IPM, Purdue Pest & Crop, and Ontario Field Crop News. Requests contain a public topic derived from the guide or catalog. The interface shows publication dates, publisher links and search outages. The wider-web link opens a separate search in a new tab. Only the saved guide and directory are bundled with the site.

For a local preview, serve this directory with `python -m http.server 8000` and open the local address. Model imports run in a module worker. The site requires HTTPS or localhost and WebAssembly for AI, with network access to jsDelivr and Hugging Face for the first download.

Model and runtime versions are pinned in ai-worker.js. Photo attribution is displayed in the guide.
