# Offline Coder

A ChatGPT-style coding assistant that runs entirely in the browser. There is no server, account or API key.

## Put it online for free (GitHub Pages)

1. Create a new **public** repository on GitHub.
2. Choose **uploading an existing file**, drag in everything in this folder (including `vendor`), and commit.
3. Open **Settings > Pages**, set the source to **Deploy from a branch**, pick `main` and `/ (root)`, and save.
4. After a minute or two the site is at `https://<username>.github.io/<repository>/`.

Open it once with internet and press **Download the model** (1.3 GB). After that it works offline on that device and browser.

## Run it on your own computer

    python3 -m http.server 8000

Then open http://localhost:8000. Opening `index.html` directly from disk does not work.

## How it works

- `app.js`: the chat page. The model address is the `MODEL` constant at the top.
- `sw.js`: keeps the page available offline and adds the headers that multi-core speed needs.
- `trim.js`: drops the oldest messages when a chat outgrows the model's memory. Test: `node trim.test.mjs`.
- `lookup.js`: sends questions about current facts to Wikipedia (automatically by default; the page has an Always and an Off setting) and picks the relevant sentences. Test: `node lookup.test.mjs`.
- `py.js`: runs Python answers in the browser. Only the standard library is included, so no NumPy or pandas, and `input()` does not work.
- `vendor/`: wllama 4.1.0 (runs the model), marked 18.4.5 , DOMPurify 3.5.3 (display answers safely) and Pyodide 314.0.8 (runs Python).

Model: Qwen3.5 2B, downloaded from Hugging Face. Chats are stored only in the browser, so clearing site data deletes both the chats and the model.

## Why this design

- **Local Ollama page:** better answers, but only on a computer with Ollama installed.
- **Free AI API:** much better answers, but needs internet.
- **Model in the browser (chosen):** free to host and works offline, at the cost of a small model.
