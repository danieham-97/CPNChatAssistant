# CPN Field Guide test site

GitHub Pages publishes this branch from its root. The static site uses relative paths and requires no build step, server secrets or paid inference API. The Python application continues to live on the main branch.

Attach a photo and ask **What is this?**, or send the photo by itself. With AI enabled, identification starts on send. Otherwise, **Identify this photo** starts just the photo comparison. It downloads about 25 MB of DINOv2 model weights plus the browser runtime on first use. Inference runs locally.

The diagnostic guide covers 263 crop-and-condition entries across 32 host crops and plants, including 97 pest entries. A conversation can start from a photo, symptoms or a common or scientific name. The case retains the reported crop, plant part, symptoms, growth stage, field pattern, timing and counts. Starting a new chat clears these details. The chat offers identification clues, competing possibilities, scouting checks, management context and local Extension contacts.

Photo ID uses 1,073 labeled image references, including healthy plants and other comparison controls. The profiles in `data/diagnostic-atlas.json` link to their original sources. The files in `data/photo-atlas/` hold quantized DINOv2 features with the source image or illustrated PDF for each reference. Sources include CPN's encyclopedia, UF/IFAS Featured Creatures, PlantVillage and the original illustrated guides. The image index is downloaded only for photo identification. The **Browse photo ID coverage** button in the sources dialog lists supported entries.

The photo matcher checks visual similarity, competing references, support from a second example, the stated host and controls. It can return a single possible match, a small differential, a group-level observation or an inconclusive result. Source-based text suggestions are labeled separately when a photograph is inconclusive. When full AI is enabled, an inconclusive reply also offers a separate, optional photo description. The user can compare its observations with the actual plant. Clinical diagnostic accuracy has not been established.

Select **Enable AI** to load the DistilBERT question-answering model. It selects an answer from a saved guide or a passage returned by live search and links the source. Requesting a photo description with AI enabled uses SmolVLM. The separate model weights are approximately 66 MB for text and 179 MB for descriptions. The browser caches files when possible.

**Search live sources** works independently of AI. It searches Wisconsin IPM, Purdue Pest & Crop, and Ontario Field Crop News using the crop, visible symptoms, plant parts or named topic. A follow-up can use the crop from the previous question. The search sends recognized terms to the publishers. The interface shows publication dates, publisher links and search outages. The Resources tab also matches symptoms in the saved guides and selected CPN encyclopedia entries.

When an answer or a field-specific recommendation is unavailable, the chat offers a U.S. Cooperative Extension contact. A user can enter a state and town or county in chat or in the lookup form. The browser uses the selected state's data file. Towns that span counties prompt a county choice. If the contact cannot be matched, the chat links to the state directory.

Office names, telephone numbers and websites come from the [National Pesticide Information Center's Extension directory](https://npic.orst.edu/pest/countyext.html). Town-to-county mappings use the [2020 U.S. Census place codes](https://www2.census.gov/geo/docs/reference/codes2020/national_place2020.txt). Both were retrieved on December 9, 2026. To refresh the bundled files, run `python tools/extension_directory.py` from this branch.

For a local preview, serve this directory with `python -m http.server 8000` and open the local address. Model imports run in a module worker. The site requires HTTPS or localhost and WebAssembly for AI, with network access to jsDelivr and Hugging Face for the first download.

Model and runtime versions are pinned in ai-worker.js and photo-id-worker.js. Photo attribution is displayed in the guide.
