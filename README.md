# NoteSense

Open a note, find the passage you need, and turn it into revision practice. The website and Android app share the same React interface.

## Try the study workflow

Choose **Open on-device workspace**. Open the sample observatory guide, or upload a document of your own.

1. Search for **amber calibration lamp** and open the page-two citation.
2. Choose **Edit transcript**, change *seventeen* to *twenty*, and save. Search again or ask about the calibration lamp. Open the citation to see the updated text.
3. Open **Practice**, select the note's topic, and start a quiz. Submit a wrong answer, then open **Due flashcards** to review the sentence that explains it.
4. On Android, open a PDF in Files, choose **Share → NoteSense**, confirm the title, and save. A pending import survives opening the workspace.

<img src="docs/source-reader.png" alt="Mobile note reader showing a scan and its editable transcript" width="300">

## Workspaces

| Capability | On this device · GitHub Pages and APK | Connected study server |
|---|---|---|
| Storage | IndexedDB in this browser profile or app installation. Clearing site or app data removes the workspace. | Private account and MongoDB-backed history across clients |
| Ingestion | Typed text, TXT, PDF, DOCX, PNG and JPEG. Scanned pages use bundled English Tesseract OCR. | Original upload and resumable processing queue, Tesseract and optional TrOCR handwriting recognition |
| Search and questions | Word matching over individual passages, with links to the original page | MiniLM embeddings, subject-scoped semantic grouping, ranked passages and revision-aware citations |
| Answers | Shows the closest matching passage from the note | Shows retrieved evidence by default. Setting a Mistral key enables generated answers using the retrieved evidence. |
| Revision | Topic cloze quizzes, answer explanations and a spaced-repetition queue | Same workflow with account-scoped grading and persistent schedules |

Each workspace has its own notes. Device mode uses the bundled OCR worker and language data. Server mode sends retrieved excerpts and the question to Mistral only when its optional key is configured. Extraction and retrieval can make mistakes, especially for handwriting, diagrams, tables and unrelated queries. The reader shows the source so the student can check it.

## Run the web client

Use Node.js 24 and npm.

```sh
cd client
npm ci
npm run dev
```

Open the Vite address and select the on-device workspace. To preview the static project build, run `npm run build -- --base=/NoteSense/`, then `npm run preview` and open `/NoteSense/`.

## GitHub Pages

In repository **Settings → Pages**, select **GitHub Actions** as the source. The **Publish website** workflow builds on pushes to `main` or manual dispatch. It tests the generated site under the project path before publishing. The deployment summary supplies the public URL. Device mode needs no API account or hosted database.

To connect the client to a separately hosted API, set the repository variable `VITE_API_BASE_URL` to its HTTPS URL including `/api` and rebuild. A build without that variable accepts a server URL on the sign-in screen.

## Android

The native project is in `client/android`. Install JDK 21, Android SDK platform 35, and the Android build tools. To build locally:

```sh
cd client
npm ci
npm run build
npx cap sync android
cd android
./gradlew assembleDebug
```

The debug APK is written to `app/build/outputs/apk/debug/app-debug.apk`. The Android workflow builds a downloadable debug artifact and runs an emulator launch/intent test. For a tagged release such as `v1.0.0`, configure the `android-release` environment with `ANDROID_KEYSTORE_BASE64`, `ANDROID_STORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD`. The workflow signs the release, verifies it, and publishes the APK with its SHA-256 checksum. Keep the release keystore for future updates.

## Connected backend

Express authenticates users, enforces ownership and stores source files, transcripts, revision numbers and derived vectors in MongoDB. A leased background job claims each upload and publishes its new index atomically. FastAPI parses documents, embeds passages and generates revision material. Search scans the current student's ready notes. This exact search implementation is intended for personal note collections.

Use Docker Compose for a local stack:

```sh
cp .env.example .env
# Set different, randomly generated JWT_SECRET and INTERNAL_API_KEY values in .env.
docker compose up --build -d
curl --fail http://localhost:5000/api/health
```

Run the Vite development client, choose **Connect to a study server**, and create an account. The local default is `http://localhost:5000/api`. MongoDB and model caches use named volumes. First use of the semantic or handwriting models requires a download. Set `HANDWRITING_OCR=0` to use Tesseract alone. `LLM_API_KEY` is optional.

For a public backend, provision a Docker host and point a DNS name at it. Put the backend configuration in `~/notesense/.env` on that host, including `API_DOMAIN` and `ALLOWED_ORIGINS` for the Pages origin and Android's `https://localhost` origin. The optional **Deploy backend** workflow reads `DEPLOY_SSH_TARGET`, `DEPLOY_SSH_KEY`, and `DEPLOY_KNOWN_HOSTS` from the `production` environment. Caddy terminates HTTPS. This deployment is independent of the Pages website.

## Verification

- `node --test tests/baseline.test.cjs` checks scheduling. `npm run lint --prefix client` checks client code.
- `tests/study_flow.py` starts both application services against an isolated MongoDB identified by `MONGO_URI`. Install the server dependencies and Python requirements first. It checks PDF ingestion, duplicate upload handling, ownership, citation accuracy, transcript reindexing, quiz retries and persistence across an Express restart. CI uses `EMBEDDING_MODEL=lexical` for a lightweight run. Omit this override to run with MiniLM.
- `tests/pages_smoke.py` runs Chromium against the built Pages site, including PDF extraction and actual image OCR. The Pages workflow contains its complete invocation.
- The native smoke test checks launch and share intent registration. Device-specific file providers and handwriting quality warrant separate testing on the target phone.

Uploads are limited to 5 MiB and PDFs to 50 pages. DOCX text is presented as a single transcript. Source revision numbers distinguish historical citations from current text.
