// Runs one Python program, then is thrown away. In a worker, an endless loop can't freeze the page.
import { loadPyodide } from './vendor/pyodide/pyodide.mjs';

const MAX_OUTPUT = 20000;
let written = 0;
function print(text) {
  written += text.length + 1;
  postMessage({ text: text + '\n' });
  if (written > MAX_OUTPUT) {
    postMessage({ text: 'Stopped: too much output.\n', done: true });
    close();
    throw new Error('too much output');
  }
}

onmessage = async ({ data: code }) => {
  try {
    const python = await loadPyodide({ stdout: print, stderr: print });
    await python.runPythonAsync(code);
    postMessage({ text: written ? '' : 'Finished with no output. Add print(...) to see a result.\n', done: true });
  } catch (err) {
    // Hide Pyodide's own frames, so the traceback shows only the program's lines.
    const trace = err.message.replace(/  File "\/lib\/python.*\n(?:    .*\n)*/g, '');
    const hint = trace.includes('[Errno 29]') ? 'input() does not work here. Put the values in the code instead.\n' : '';
    postMessage({ text: trace + hint, done: true });
  }
};
