# CPN Field Guide test site

GitHub Pages publishes this branch from its root. The static site uses relative paths and requires no build step, server secrets or paid inference API. The Python application continues to live on the main branch.

Select **Enable AI** to load the DistilBERT question-answering model. It selects an answer from a saved guide or a passage returned by live search and links the source. On the first AI photo question, SmolVLM downloads separately and describes visible features. Model weights are approximately 66 MB for text and 179 MB for photos, plus runtime and tokenizer files. The browser caches files when possible. Download time, memory limits and browser storage policy affect availability.

**Search live sources** works independently of AI. It searches Wisconsin IPM, Purdue Pest & Crop, and Ontario Field Crop News using the crop, visible symptoms, plant parts or named topic. A follow-up can use the crop from the previous question. The search sends recognized terms to the publishers. The interface shows publication dates, publisher links and search outages. The Resources tab also matches symptoms in the saved guides and selected CPN encyclopedia entries.

When an answer or a field-specific recommendation is unavailable, the chat offers a U.S. Cooperative Extension contact. A user can enter a state and town or county in chat or in the lookup form. The browser uses the selected state's data file. Towns that span counties prompt a county choice. If the contact cannot be matched, the chat links to the state directory.

Office names, telephone numbers and websites come from the [National Pesticide Information Center's Extension directory](https://npic.orst.edu/pest/countyext.html). Town-to-county mappings use the [2020 U.S. Census place codes](https://www2.census.gov/geo/docs/reference/codes2020/national_place2020.txt). Both were retrieved on December 9, 2026. To refresh the bundled files, run `python tools/extension_directory.py` from this branch.

For a local preview, serve this directory with `python -m http.server 8000` and open the local address. Model imports run in a module worker. The site requires HTTPS or localhost and WebAssembly for AI, with network access to jsDelivr and Hugging Face for the first download.

Model and runtime versions are pinned in ai-worker.js. Photo attribution is displayed in the guide.
