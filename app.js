import { Wllama, LoggerWithoutDebug } from './vendor/wllama.js';
import { marked } from './vendor/marked.js';
import DOMPurify from './vendor/purify.js';
import { trim } from './trim.js';
import { isTimely, lookup } from './lookup.js';

const MODEL = 'https://huggingface.co/unsloth/Qwen3.5-2B-GGUF/resolve/main/Qwen3.5-2B-Q4_K_M.gguf';
const CONTEXT = 8192, MAX_ANSWER = 2048;
const system = () => ({ role: 'system', content: `You are a helpful coding assistant. Answer directly, put code in fenced Markdown blocks with the language name, and say so when you are unsure. Today is ${new Date().toDateString()}.` });

const $ = id => document.getElementById(id);
const wllama = new Wllama({ default: new URL('vendor/wllama.wasm', location).href }, { allowOffline: true, logger: LoggerWithoutDebug, suppressNativeLog: true });
const newChat = () => ({ id: crypto.randomUUID(), updated: 0, messages: [] });
let chat = newChat();
const READY = 'Ready, works offline';
let running = null; // AbortController while an answer is being written

// Each chat has its own key, so two open tabs don't overwrite each other's chats.
const KEY = 'offline-coder:';
function savedChats() {
  return Object.keys(localStorage).filter(k => k.startsWith(KEY)).map(k => JSON.parse(localStorage[k])).sort((a, b) => b.updated - a.updated);
}
function save() {
  chat.updated = Date.now();
  try { localStorage.setItem(KEY + chat.id, JSON.stringify(chat)); }
  catch { addError('This chat could not be saved because browser storage is full. Delete an old chat to make room.'); }
  renderSidebar();
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}
function renderSidebar() {
  $('chats').replaceChildren(...savedChats().map(c => {
    const li = el('li', c.id === chat.id ? 'active' : '', '');
    const title = c.messages[0].content.slice(0, 60);
    const open = el('button', 'open', title);
    open.onclick = () => show(c);
    const del = el('button', 'delete', 'Delete');
    del.setAttribute('aria-label', `Delete chat: ${title}`);
    del.onclick = () => {
      if (!confirm('Delete this chat? This cannot be undone.')) return;
      localStorage.removeItem(KEY + c.id);
      c.id === chat.id ? show(newChat()) : renderSidebar();
    };
    li.append(open, del);
    return li;
  }));
}
function show(c) {
  chat = c;
  $('log').replaceChildren();
  chat.messages.forEach(addMessage);
  renderSidebar();
  toggleMenu(false);
  $('log').scrollTop = $('log').scrollHeight;
  $('input').focus();
}
function addMessage({ role, content }) {
  const node = el('div', role, role === 'user' ? content : '');
  if (role === 'assistant') renderMarkdown(node, content);
  $('log').append(node);
  return node;
}
function addError(text) {
  const node = el('div', 'assistant error', text);
  node.setAttribute('role', 'alert');
  $('log').append(node);
  node.scrollIntoView();
}
function renderMarkdown(node, text) {
  // Images are blocked so an answer can't make the browser contact another site.
  node.innerHTML = DOMPurify.sanitize(marked.parse(text), { FORBID_TAGS: ['img', 'style', 'form', 'input', 'video', 'audio', 'svg'], FORBID_ATTR: ['style', 'id'] });
  for (const a of node.querySelectorAll('a')) { a.target = '_blank'; a.rel = 'noopener'; }
  for (const pre of node.querySelectorAll('pre')) {
    const box = el('div', 'code', '');
    pre.replaceWith(box);
    box.append(pre, el('button', 'copy', 'Copy'));
    if (pre.querySelector('.language-python, .language-py')) box.append(el('button', 'run', 'Run'));
  }
  for (const styled of node.querySelectorAll('pre [class]')) styled.removeAttribute('class');
}
function runPython(button) {
  const box = button.parentElement;
  if (button.stop) return button.stop();
  box.querySelector('.output')?.remove();
  const output = el('pre', 'output', 'Starting Python…');
  output.setAttribute('role', 'status');
  box.append(output);
  let started = false;
  const write = text => {
    output.textContent = started ? output.textContent + text : text;
    started = true;
  };
  const worker = new Worker('py.js', { type: 'module' });
  const finish = () => {
    worker.terminate();
    button.stop = null;
    button.textContent = 'Run';
  };
  button.textContent = 'Stop';
  button.stop = () => { write('Stopped.\n'); finish(); };
  worker.onmessage = ({ data }) => {
    if (data.text) write(data.text);
    if (data.done) finish();
  };
  worker.onerror = () => { write('Python could not start. Reload the page and try again.\n'); finish(); };
  worker.postMessage(box.querySelector('code').textContent);
}
function toggleMenu(open) {
  $('sidebar').classList.toggle('show', open);
  $('menu').setAttribute('aria-expanded', open);
}

function setRunning(controller) {
  running = controller;
  $('send').textContent = running ? 'Stop' : 'Send';
  $('sidebar').inert = !!running; // switching chats mid-answer would save it to the wrong one
}

async function ask(text) {
  setRunning(new AbortController());
  const log = $('log');
  const question = { role: 'user', content: text };
  try {
    let prompt = question, footer = '';
    const mode = $('lookup').value;
    if (navigator.onLine && (mode === 'always' || (mode === 'auto' && isTimely(text)))) {
      $('status').textContent = 'Searching Wikipedia…';
      try {
        const found = await lookup(text, running.signal);
        if (found.text) {
          prompt = { role: 'user', content: `Reference text from Wikipedia, fetched today:\n${found.text}\n\nAnswer in plain sentences, not a code block, using the reference text where it is relevant. Question: ${text}` };
          footer = '\n\nLooked up on Wikipedia: ' + found.titles.map(t => `[${t}](https://en.wikipedia.org/wiki/${encodeURIComponent(t.replaceAll(' ', '_'))})`).join(', ');
        } else footer = '\n\n*Wikipedia had nothing on this, so the answer may be out of date.*';
      } catch (err) {
        if (running.signal.aborted) return;
        console.error(err);
        footer = '\n\n*Wikipedia could not be reached, so the answer may be out of date.*';
      } finally {
        $('status').textContent = READY;
      }
    }
    // The model is too small to warn about this reliably, so the page does it.
    if (!footer && isTimely(text)) footer = `\n\n*Not looked up, so this may be wrong or out of date. ${navigator.onLine ? 'Set Wikipedia lookup to Automatic' : 'Connect to the internet'} and ask again.*`;
    const history = await trim([...chat.messages, prompt], CONTEXT - MAX_ANSWER - 100, async s => (await wllama.tokenize(s)).length);
    if (!history.length) return addError('That message is too long for the model. Shorten it and send it again.');
    $('input').value = '';
    chat.messages.push(question);
    save();
    addMessage(question);

    const node = addMessage({ role: 'assistant', content: 'Thinking…' });
    node.classList.add('writing');
    log.scrollTop = log.scrollHeight;
    let answer = '', cutOff = false, frame = 0;
    const draw = () => {
      frame = 0;
      const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
      renderMarkdown(node, answer);
      if (atBottom) log.scrollTop = log.scrollHeight;
    };
    try {
      const stream = await wllama.createChatCompletion({ messages: [system(), ...history], chat_template_kwargs: { enable_thinking: false }, max_tokens: MAX_ANSWER, temperature: 0.2, top_p: 0.9, stream: true, abortSignal: running.signal });
      for await (const { choices: [choice] } of stream) {
        answer += choice?.delta?.content ?? '';
        cutOff ||= choice?.finish_reason === 'length';
        frame ||= requestAnimationFrame(draw);
      }
    } finally {
      cancelAnimationFrame(frame);
      if (cutOff) answer += '\n\n*The answer reached its length limit. Send "continue" for the rest.*';
      if (answer) {
        answer += footer;
        draw();
        node.classList.remove('writing');
        chat.messages.push({ role: 'assistant', content: answer });
        save();
      } else node.remove();
    }
  } catch (err) {
    if (err.name !== 'AbortError') {
      console.error(err);
      addError(`The model stopped with an error: ${err.message}. Reload the page and try again.`);
    }
  } finally {
    setRunning(null);
  }
}

async function loadModel() {
  $('download').hidden = true;
  $('status').textContent = 'Loading model…';
  // Measured on Intel UHD 630 (gen-9): the GPU was about 3x slower than the CPU.
  const gpu = await navigator.gpu?.requestAdapter().catch(() => null);
  const options = {
    ...(gpu?.info?.architecture === 'gen-9' && { n_gpu_layers: 0 }),
    n_ctx: CONTEXT,
    n_parallel: 1,
    progressCallback: ({ loaded, total }) => {
      if ($('setup').hidden) return;
      $('progress').hidden = false;
      $('progress').value = loaded / total;
      $('status').textContent = loaded < total ? `Downloading ${Math.floor(loaded / total * 100)}%` : 'Loading model…';
    },
  };
  try {
    await wllama.loadModelFromUrl(MODEL, options);
    $('setup').hidden = true;
    $('status').textContent = READY;
    $('send').disabled = false;
    // Frees the space used by a model from an earlier version of this site.
    wllama.cacheManager.deleteMany(e => e.metadata.originalURL !== MODEL).catch(console.error);
  } catch (err) {
    console.error(err);
    $('status').textContent = 'Model not loaded';
    $('setup').hidden = false;
    $('download').hidden = false;
    $('download').textContent = 'Try again';
    addError(`The model could not be loaded: ${err.message}. Check your connection, free disk space and free memory, then try again.`);
  }
}

$('form').onsubmit = e => {
  e.preventDefault();
  if (running) return running.abort();
  const text = $('input').value.trim();
  if (text && !$('send').disabled) ask(text);
};
$('input').onkeydown = e => {
  if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
  e.preventDefault();
  if (!running) $('form').requestSubmit();
};
$('log').onclick = async e => {
  if (e.target.matches('.run')) return runPython(e.target);
  if (!e.target.matches('.copy')) return;
  await navigator.clipboard.writeText(e.target.parentElement.querySelector('code').textContent);
  e.target.textContent = 'Copied';
  setTimeout(() => { e.target.textContent = 'Copy'; }, 1500);
};
$('new').onclick = () => show(newChat());
$('menu').onclick = () => toggleMenu(!$('sidebar').classList.contains('show'));
$('download').onclick = () => {
  navigator.storage.persist?.(); // asks the browser not to evict the model
  loadModel();
};

$('lookup').value = localStorage.lookupMode ?? 'auto';
$('lookup').onchange = () => { localStorage.lookupMode = $('lookup').value; };
const showConnection = () => {
  $('lookup').disabled = !navigator.onLine;
  $('offline').hidden = navigator.onLine;
};
addEventListener('online', showConnection);
addEventListener('offline', showConnection);
showConnection();

async function start() {
  renderSidebar();
  if (navigator.serviceWorker) {
    await navigator.serviceWorker.register('sw.js');
    await navigator.serviceWorker.ready;
    // The first visit needs one reload for the worker's headers to apply.
    if (!crossOriginIsolated && !sessionStorage.reloaded) {
      sessionStorage.reloaded = '1';
      return location.reload();
    }
  }
  const cached = (await wllama.modelManager.getModels()).some(m => m.url === MODEL);
  if (cached) loadModel();
  else $('setup').hidden = false;
}
start().catch(err => {
  console.error(err);
  $('setup').hidden = false;
  addError(`Offline mode could not be set up: ${err.message}.`);
});
