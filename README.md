# CPN Field Guide

An embeddable crop-protection chat assistant for the Crop Protection Network. The project includes a browser preview, a live research and vision backend, and a CPN content indexer.

## Test the live assistant on GitHub

The **CPNChatAssistant** repository includes a GitHub Codespaces configuration that installs the dependencies, builds the interface and starts the Python server on port **8000**. Forwarded ports start private. Check the port’s visibility in the Ports panel. The staging site is separate from the production CPN website.

1. Open the [Codespaces setup for this repository](https://codespaces.new/danieham-97/CPNChatAssistant). Choose **main**.
2. Enter **OPENAI_API_KEY** in the recommended secrets field. If it is already saved, ensure this repository has access. You can also add it in [GitHub Codespaces secrets](https://github.com/settings/codespaces). Restart an existing codespace after changing its secret.
3. Create the codespace. Once setup finishes, open **Ports**, find **CPN Field Guide** on **8000**, and select **Open in Browser**. A **Staging site** label identifies this environment. **Live research** means a key is configured. A completed sourced response verifies the provider connection.
4. Try a question about a crop and region, then upload a known field photo and try **Looks different**. Stop the codespace after your session. Usage follows your Codespaces allowance and the OpenAI API project’s billing.

If the port does not appear, check the codespace terminal with `cat /tmp/cpn-field-guide.log`. To run the app manually use `python -m uvicorn app:app --host 0.0.0.0 --port 8000` and forward port 8000. GitHub Pages can display the standalone preview. The live assistant needs its Python server.

## Share a password-protected test site

The included Render Blueprint runs the same app for a group of testers.

1. Select **New → Blueprint** in [Render](https://dashboard.render.com/), authorize the **danieham-97/CPNChatAssistant** repository and select **main**. The Blueprint uses a free web service. Free services can take time to wake after idle periods.
2. Enter **OPENAI_API_KEY** in Render’s secret prompt and deploy. Use a project key with access to the Responses API, image inputs and web search.
3. Open the HTTPS service URL Render assigns. The username is **tester**. Find the generated **STAGING_PASSWORD** in the service environment settings and provide it privately to the testers. The preview, widget and API all require that sign-in. The public health check only returns service status.
4. Open the assistant URL directly for testing. The public website embed should use a separately configured production deployment.

## Try the field guide

Open **index.html** from the website ZIP in a desktop or mobile browser. From a fresh Git checkout, run `python build.py` first to generate the same HTML. Search the resource directory, open a photo guide, add a field photo, and tell the assistant whether the features look similar, different, or uncertain. This edition runs locally. Its four guided comparisons cover corn gray leaf spot, soybean aphid, wheat stripe rust, and tomato early blight. Other questions search the local directory by title. Local image checks can flag extreme exposure or a small image. Automated visual interpretation and free-form scientific answers require the live service below.

## Run the live assistant

Use Python 3.12 with SQLite FTS5 support. From the project directory, create and activate a virtual environment and install the tested dependencies.

```sh
python -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
```

In Windows PowerShell, activate the environment with `.venv\Scripts\Activate.ps1`. Set **OPENAI_API_KEY** in the server environment or your host’s secret manager. The browser and embed snippet never need that key. The OpenAI project needs Responses API access to a model supporting image inputs, structured outputs, and web search. The default model is **gpt-4.1**. Set **OPENAI_MODEL** to change it.

```sh
python -m uvicorn app:app --host 127.0.0.1 --port 8000
```

Open **http://127.0.0.1:8000/**. The status beneath the composer says **Live research** when a key is configured. Key availability is detected locally. The first completed question verifies provider access. Without a key the same URL provides the local field guide.

A live turn performs up to two provider calls. The first can inspect the photo and search approved sources for the current question. The second composes the answer using cited web notes, relevant indexed passages when available, and the credited comparison photos. Crop, region and recent turns accompany the question. An evidence identifier must resolve to a known source before a factual paragraph can be displayed. A visual match is a tentative scouting lead. Cross-region pesticide rates and confirmed diagnoses from photos are outside the assistant’s scope.

## Put it on the CPN website

Serve the app at the root of a dedicated HTTPS origin behind a reverse proxy. Allow requests of up to 4.5 MB and a response timeout of at least 200 seconds. The following hostname is an example and must be replaced with the chosen deployment hostname. Add this line to the CPN page template to display the **Ask Field Guide** button.

```html
<script defer src="https://YOUR-ASSISTANT-HOST/widget.js"></script>
```

The button opens an accessible chat panel and loads the application only when opened. An inline iframe pointing to the same host also works. Allow the chosen host in the CPN page’s script and frame policies. Configure the assistant’s `frame-ancestors` policy to allow the actual CPN site origins. Use the root of a dedicated origin because the client calls `/api/status` and `/api/chat`.

The package includes a working local application. Publication on the live CPN site requires access to its hosting and page template.

## CPN coverage and refresh

The bundled snapshot covers **880 distinct CPN-hosted resource links from 46 public library listing pages**, plus **12 selected CPN site and tool links**. It contains titles, types, publication dates when available, and links. The source pages came from the CPN library as available during this build. Multiple listings can lead to the same URL. Directory search ranks titles and uses the crop name, topic, and type. The directory itself contains no copied publication bodies.

For deeper full-text retrieval, run the following on the host. The first command refreshes the listing snapshot. The second refreshes the HTML interface. The third builds a private SQLite full-text index from reachable CPN pages and text-readable PDFs.

```sh
python catalog.py
python build.py
python index_cpn.py
```

Restart the app after refreshing the directory so the in-memory title search reloads the snapshot. Serve **data/cpn.sqlite** from private application storage. The web app exposes only its HTML, widget script and API routes.

The indexer follows published links from the library, encyclopedia, publications, tools, site navigation, and resources found along the way. It respects robots instructions, paces requests, stores page update times, replaces passages per page in a transaction and reuses recent successful fetches after interruption. For a bounded first run use `python index_cpn.py --max-pages 20`. The default refresh window is seven days. Rerun on the operator’s preferred schedule. The closing report gives fetch, skip, failure and remaining counts. Unreachable content is retried on later runs.

Coverage depends on what is publicly rendered and accessible. Text embedded solely in images, interactive map records, calculator outputs, paywalled materials, and audio/video without published transcripts need a publisher feed or an additional integration. A link to a map is never evidence of a current local outbreak. The private full-text database is generated at installation and is optional for live web research.

## Scientific sources and photos

Edit **data/sources.json** to maintain approved institutional domains. CPN is preferred for its own content. The included list also covers university IPM and extension programs, USDA, Canadian and other national agencies, CABI, FAO, IRRI and international crop research centers. Locality-specific advice needs evidence applicable to the grower’s crop and jurisdiction. The live assistant can ask for missing details or report insufficient evidence.

Each entry in **data/guides.json** contains the crop, comparison question, scouting note, scientific source, photographer, license, and original file page. Place an approved JPEG of the same ID in **static/photos** and rebuild to add a reference. Bundled photo credits and license links appear next to each comparison and in **Sources & photo use**. The landscape is credited to Tim McCabe, USDA NRCS. All five images are resized. Reference views preserve the complete image.

For a CPN-controlled deployment with display rights for its own figures, set **CPN_SITE_FIGURES=1**. Credited and captioned photographic figures on indexed or selected live-cited CPN pages can then appear as comparison candidates. The application uses original CPN-hosted image URLs and links to the source page. Alongside the bundled photographs, live research can search for additional scientific collection images through Wikimedia Commons. It requires a cited host crop and Latin binomial, a matching subject and crop record, a link back to an institutional image collection such as Bugwood, a photographer credit and compatible reuse metadata. Unmatched or incompletely credited records are skipped. The browser displays the full frame, the license and the original collection link. When the evidence does not support an available image, the assistant can cite an illustrated resource or ask for another field photo.

- [CPN resource library](https://cropprotectionnetwork.org/library)
- [CPN image library and educational use information](https://cropprotectionnetwork.org/visuals)
- [CABI PlantwisePlus resources](https://www.cabi.org/plantwiseplus/resources/)
- [OpenAI web search and domain filtering](https://developers.openai.com/api/docs/guides/tools-web-search)
- [OpenAI image inputs](https://developers.openai.com/api/docs/guides/images-vision)

## Photos, sessions and operating limits

Selected images are resized and re-encoded in the browser. The server validates file content and dimensions and re-encodes the image before it sends the question to OpenAI. Conversation history and field photos stay in page memory on the client. In live mode, the latest photo is included on follow-ups until removed or a new chat is started. The server sets `store:false` on Responses requests and has no conversation or upload database. Provider processing and retention follow the operator’s API agreement. Use the site’s own disclosure and retention settings for hosting, monitoring and proxy logs.

Defaults are four concurrent live turns and 30 requests per IP per hour in one application process. Change **MAX_CONCURRENT_CHATS** and **REQUESTS_PER_HOUR** to suit expected traffic. For a public or multi-worker deployment, enforce shared limits and a spending budget at the gateway and provider. Configure trusted proxy addresses to match the actual deployment.

## Verification

```sh
python -m unittest -v test_fieldguide
```

The suite exercises directory pagination, private index refresh and retrieval, photo validation, citation filtering, evidence matching, and the request/response path using a simulated provider. The build was also checked in a browser at desktop and phone widths, including offline use, uploads and comparison follow-ups. Eight real CPN pages were fetched in an indexer smoke test. A separate live image lookup returned a licensed Colorado potato beetle photograph credited to Clemson University and the USDA Cooperative Extension Slide Series through Bugwood. A live OpenAI provider response and production CPN installation require separate verification.

Before publishing, exercise the configured provider with a known leaf photo and one out-of-region question. Check that the answer identifies the relevant visual features, cites a source that supports them, asks for disambiguating information when appropriate, and handles a “looks different” response. Ask a CPN specialist to evaluate identification and management quality on representative field cases.


## CPN formatting and accessibility

The masthead uses CPN’s published primary logo. The interface follows the website’s Avenir Next font stack with platform sans-serif fallbacks. CPN green (#00572F) carries headings and primary actions. Gold (#E4A923) appears on a dark surface or as an accent. Grass green (#6A9F42) is used on card rules. The live assistant uses short, evidence-linked paragraphs with topical headings for longer field questions.

The interface targets WCAG 2.2 AA. It includes a skip link, visible form labels and focus rings, named native dialogs, a chat log for assistive technology, a shortcut to the latest reply, text descriptions alongside diagnostic images, and single-column reflow. The embed returns keyboard focus to its launcher on close. External source links carry a new-tab description. The four guided comparisons can be completed using text and keyboard controls.

During development, axe-core 4.10.3 reported zero violations in ten tested Chromium states, including the assistant, directory, dialogs, photo replies, narrow layouts and forced colors. Keyboard navigation and text-spacing reflow at 320 CSS pixels were also checked. These tests cover the shipped components. End-to-end screen-reader testing on the final host remains part of the deployment review.

- [CPN official logos and visuals](https://cropprotectionnetwork.org/visuals)
- [CPN website stylesheet](https://cropprotectionnetwork.org/css/app.css)
- [Web Content Accessibility Guidelines 2.2](https://www.w3.org/TR/WCAG22/)
- [GitHub Codespaces port forwarding](https://docs.github.com/en/codespaces/developing-in-a-codespace/forwarding-ports-in-your-codespace)
- [Render FastAPI deployment](https://render.com/docs/deploy-fastapi)
